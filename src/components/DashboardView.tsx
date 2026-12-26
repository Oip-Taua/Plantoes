import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { MONTH_NAMES_PT, formatDateBR, isShiftCompleted, todayISODate } from '../lib/dateUtils';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import type { DailyTimeOffSlot, Officer, Shift, TimeOff, WorkRules } from '../types/domain';

interface DashboardViewProps {
  isAdmin: boolean;
  readOnly?: boolean;
  officers: Officer[];
  myOfficer: Officer | null;
  shifts: Shift[];
  timeOffs: TimeOff[];
  dailySlots: Record<string, DailyTimeOffSlot>;
  workRules: WorkRules;
  onOpenOfficerHistory: (officerId: string) => void;
  onNavigateTab: (tab: 'shifts' | 'timeoffs' | 'calendar' | 'officers') => void;
}

export function DashboardView({
  isAdmin,
  readOnly = false,
  officers,
  myOfficer,
  shifts,
  timeOffs,
  dailySlots,
  workRules,
  onOpenOfficerHistory,
  onNavigateTab,
}: DashboardViewProps) {
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(Math.max(2026, now.getFullYear()));
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'inactive'>('active');

  const monthPrefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const todayISO = todayISODate();

  const completedCreditsByOfficer = useMemo(() => {
    const referenceNow = new Date();
    const map: Record<string, number> = {};
    for (const s of shifts) {
      if (!isShiftCompleted(s, referenceNow)) continue;
      map[s.officerId] = (map[s.officerId] ?? 0) + s.credits;
    }
    return map;
  }, [shifts]);

  const metrics = useMemo(() => {
    const activeOfficers = officers.filter((o) => o.status === 'active');
    const monthShifts = shifts.filter((s) => s.date.startsWith(monthPrefix));
    const realizedShiftsMonth = monthShifts.filter((s) => s.date <= todayISO).length;
    const pendingShiftsTotal = shifts.filter((s) => s.date > todayISO).length;
    const count12h = monthShifts.filter((s) => s.modality === '12h').length;
    const count24h = monthShifts.filter((s) => s.modality === '24h').length;

    const totalEarned = officers.reduce((acc, o) => acc + o.creditsEarned, 0);
    const totalUsed = officers.reduce((acc, o) => acc + o.creditsUsed, 0);
    const totalAvailable = officers.reduce(
      (acc, o) => acc + ((completedCreditsByOfficer[o.id] ?? 0) - o.creditsUsed),
      0
    );

    return {
      totalOfficers: officers.length,
      activeOfficersCount: activeOfficers.length,
      monthShiftsTotal: monthShifts.length,
      realizedShiftsMonth,
      pendingShiftsTotal,
      count12h,
      count24h,
      totalEarned,
      totalUsed,
      totalAvailable,
    };
  }, [officers, shifts, monthPrefix, todayISO, completedCreditsByOfficer]);

  const shiftCountsByOfficerMonth = useMemo(() => {
    const map: Record<string, { s12: number; s24: number }> = {};
    for (const s of shifts) {
      if (!s.date.startsWith(monthPrefix)) continue;
      if (!map[s.officerId]) map[s.officerId] = { s12: 0, s24: 0 };
      if (s.modality === '12h') map[s.officerId].s12 += 1;
      else map[s.officerId].s24 += 1;
    }
    return map;
  }, [shifts, monthPrefix]);

  const filteredOfficers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return officers.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.fullName.toLowerCase().includes(q) ||
        o.badgeId.toLowerCase().includes(q) ||
        o.roleTitle.toLowerCase().includes(q)
      );
    });
  }, [officers, searchTerm, statusFilter]);

  const todaySlot = dailySlots[todayISO];
  const todayTimeOffCount = todaySlot?.count ?? 0;
  const maxPerDay = workRules.maxTimeOffPerDay ?? 2;
  const todayOccupancyPct = Math.min(100, Math.round((todayTimeOffCount / Math.max(1, maxPerDay)) * 100));
  const pct12h =
    metrics.monthShiftsTotal > 0
      ? Math.round((metrics.count12h / metrics.monthShiftsTotal) * 100)
      : 0;
  const pct24h =
    metrics.monthShiftsTotal > 0
      ? Math.round((metrics.count24h / metrics.monthShiftsTotal) * 100)
      : 0;

  // Regular User Personal View
  if (!isAdmin && !readOnly) {
    const myShiftsMonth = shifts.filter((s) => s.date.startsWith(monthPrefix));
    const myUpcomingTimeOffs = timeOffs.filter((t) => t.startDate >= todayISO);
    const myCompletedEarned = myOfficer ? (completedCreditsByOfficer[myOfficer.id] ?? 0) : 0;
    const myCompletedBalance = myCompletedEarned - (myOfficer?.creditsUsed ?? 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Meu Painel de Compensações
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {myOfficer
                ? `${myOfficer.fullName}${myOfficer.badgeId ? ` · Mat. ${myOfficer.badgeId}` : ''}${myOfficer.roleTitle ? ` · ${myOfficer.roleTitle}` : ''}`
                : 'Acompanhamento individual de plantões e saldo de folgas'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('timeoffs')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] text-white text-sm font-semibold rounded-xl hover:bg-[#D97706] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
            >
              <CalendarPlus className="w-4 h-4" />
              Programar folga futura
            </button>
          </div>
        </div>

        {/* 4 Core Balance Indicators (3 crisp white + 1 dark navy highlight) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="h-1 bg-[#16A34A]" />
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  Folgas adquiridas
                </p>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#16A34A] tabular-nums mt-3">
                {myOfficer?.creditsEarned ?? 0}{' '}
                <span className="text-sm font-medium text-slate-500">dias</span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5">Acumulado em plantões</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="h-1 bg-[#7C3AED]" />
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  Folgas utilizadas
                </p>
                <div className="w-9 h-9 rounded-xl bg-violet-50 text-[#7C3AED] border border-violet-200 flex items-center justify-center">
                  <CalendarCheck2 className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#7C3AED] tabular-nums mt-3">
                {myOfficer?.creditsUsed ?? 0}{' '}
                <span className="text-sm font-medium text-slate-500">dias</span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5">Compensações registradas</p>
            </div>
          </div>

          {/* Highlighted Dark Box: Saldo Disponível */}
          <div className="bg-[#0F1B30] border border-slate-800 rounded-2xl overflow-hidden shadow-md">
            <div
              className={`h-1 ${
                myCompletedBalance < 0 ? 'bg-[#DC2626]' : 'bg-[#22C55E]'
              }`}
            />
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                  Saldo disponível
                </p>
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    myCompletedBalance < 0
                      ? 'bg-red-500/15 text-red-400 border-red-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <p
                className={`text-3xl font-bold tabular-nums mt-3 ${
                  myCompletedBalance < 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {myCompletedBalance}{' '}
                <span className="text-sm font-medium text-slate-400">dias</span>
              </p>
              <p className="text-xs text-slate-400 mt-1.5">Somente de serviços já concluídos</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div
              className={`h-1 ${
                todayTimeOffCount >= maxPerDay ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
              }`}
            />
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  Folgas hoje na unidade
                </p>
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    todayTimeOffCount >= maxPerDay
                      ? 'bg-red-50 text-[#DC2626] border-red-200'
                      : 'bg-blue-50 text-[#2563EB] border-blue-200'
                  }`}
                >
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums mt-3">
                {todayTimeOffCount}/{maxPerDay}
              </p>
              <div className="mt-2.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    todayTimeOffCount >= maxPerDay ? 'bg-[#DC2626]' : 'bg-[#16A34A]'
                  }`}
                  style={{ width: `${todayOccupancyPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 bg-[#142B4A] text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Meus plantões ({MONTH_NAMES_PT[selectedMonth]} {selectedYear})
              </h2>
              {myOfficer && (
                <button
                  type="button"
                  onClick={() => onOpenOfficerHistory(myOfficer.id)}
                  className="text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  Histórico completo <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {myShiftsMonth.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhum plantão registrado para você neste mês.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myShiftsMonth.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="px-5 py-3.5 flex items-center justify-between text-sm odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/60 transition-colors"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 tabular-nums">
                        {formatDateBR(s.date)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            s.modality === '12h'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                          }`}
                        >
                          {s.modality === '12h' ? 'Noturno 12h' : 'Plantão 24h'}
                        </span>
                        <span>
                          {s.startTime} às {s.endTime}
                        </span>
                      </p>
                    </div>
                    <span className="font-bold text-xs text-[#16A34A] tabular-nums">
                      +{s.credits} dias
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 bg-[#142B4A] text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold">Minhas folgas programadas</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              >
                Abrir calendário <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {myUpcomingTimeOffs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Você não possui folgas futuras programadas.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myUpcomingTimeOffs.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="px-5 py-3.5 flex items-center justify-between text-sm odd:bg-white even:bg-slate-50/70 hover:bg-amber-50/60 transition-colors"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 tabular-nums">
                        {formatDateBR(t.startDate)} · {t.daysCount}{' '}
                        {t.daysCount === 1 ? 'dia' : 'dias'}
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                        {t.originSummary || t.reason || 'Compensação de plantão'}
                      </p>
                    </div>
                    <span className="font-bold text-xs text-[#D97706] tabular-nums">
                      -{t.daysCount} d
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Admin & Viewer Full Team Dashboard
  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Painel Geral da Equipe
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Visão consolidada de plantões, créditos acumulados e saldos disponíveis dos oficiais investigadores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs">
            <label htmlFor="dash-month" className="text-xs font-semibold text-slate-500">
              Competência:
            </label>
            <select
              id="dash-month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES_PT.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <span className="text-slate-300">/</span>
            <select
              aria-label="Ano de competência"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="text-xs font-bold text-[#2563EB] bg-transparent focus:outline-none tabular-nums cursor-pointer"
            >
              {[2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab('shifts')}
                className="px-4 py-2.5 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
              >
                Registrar plantão
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('timeoffs')}
                className="px-4 py-2.5 bg-[#F59E0B] text-white text-sm font-semibold rounded-xl hover:bg-[#D97706] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
              >
                Lançar folga
              </button>
            </>
          )}
        </div>
      </div>

      {/* 6 Color-Coded KPI Cards (Crisp Light Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Total de Oficiais Investigadores */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:border-slate-300 transition-colors">
          <div className="h-1 bg-[#142B4A]" />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Oficiais Investigadores
              </p>
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#142B4A] border border-slate-200 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-3">
              {metrics.totalOfficers}
            </p>
            <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
              <span className="font-semibold text-[#16A34A]">{metrics.activeOfficersCount} ativos</span>{' '}
              em escala operacional
            </p>
          </div>
        </div>

        {/* 2. Plantões Realizados — Azul Royal */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:border-slate-300 transition-colors">
          <div className="h-1 bg-[#2563EB]" />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Plantões Realizados ({MONTH_NAMES_PT[selectedMonth].slice(0, 3)})
              </p>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#2563EB] tabular-nums mt-3">
              {metrics.realizedShiftsMonth}
            </p>
            <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
              Total no mês: <strong className="text-slate-900">{metrics.monthShiftsTotal}</strong> ({metrics.count12h} de 12h · {metrics.count24h} de 24h)
            </p>
          </div>
        </div>

        {/* 3. Folgas Adquiridas — Verde Esmeralda */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:border-slate-300 transition-colors">
          <div className="h-1 bg-[#16A34A]" />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Folgas Adquiridas
              </p>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#16A34A] tabular-nums mt-3">
              {metrics.totalEarned}{' '}
              <span className="text-sm font-semibold text-slate-500">dias</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Créditos gerados pelos plantões cumpridos
            </p>
          </div>
        </div>

        {/* 4. Folgas Utilizadas — Roxo */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:border-slate-300 transition-colors">
          <div className="h-1 bg-[#7C3AED]" />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Folgas Utilizadas
              </p>
              <div className="w-10 h-10 rounded-xl bg-violet-50 text-[#7C3AED] border border-violet-200 flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#7C3AED] tabular-nums mt-3">
              {metrics.totalUsed}{' '}
              <span className="text-sm font-semibold text-slate-500">dias</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Compensações já gozadas ou lançadas
            </p>
          </div>
        </div>

        {/* 5. Saldo Disponível — Dark Highlight Box */}
        <div className="bg-[#0F1B30] border border-slate-800 rounded-2xl overflow-hidden shadow-md">
          <div
            className={`h-1 ${metrics.totalAvailable < 0 ? 'bg-[#DC2626]' : 'bg-[#22C55E]'}`}
          />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Saldo Disponível
              </p>
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  metrics.totalAvailable < 0
                    ? 'bg-red-500/15 text-red-400 border-red-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                }`}
              >
                <Wallet className="w-5 h-5" />
              </div>
            </div>
            <p
              className={`text-3xl font-extrabold tabular-nums mt-3 ${
                metrics.totalAvailable < 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {metrics.totalAvailable}{' '}
              <span className="text-sm font-semibold text-slate-400">dias</span>
            </p>
            <p className="text-xs text-slate-400 mt-1.5">
              Somente de serviços já concluídos
            </p>
          </div>
        </div>

        {/* 6. Plantões Pendentes / Programados — Laranja */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:border-slate-300 transition-colors">
          <div className="h-1 bg-[#F59E0B]" />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Plantões Pendentes
              </p>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#D97706] border border-amber-200 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#D97706] tabular-nums mt-3">
              {metrics.pendingShiftsTotal}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Escalas futuras programadas a cumprir
            </p>
          </div>
        </div>
      </div>

      {/* Operational Breakdown Row (Dark Contrast Boxes for Executive Focus) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#111C2E] border border-slate-800 rounded-2xl p-5 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center">
                <Moon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-100">Plantões Noturnos 12h</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  +{workRules.shift12hCredits} dias de crédito cada
                </p>
              </div>
            </div>
            <span className="text-xl font-bold text-blue-400 tabular-nums">
              {metrics.count12h}
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
              <span>Participação no mês</span>
              <span className="font-bold text-blue-400">{pct12h}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#3B82F6] rounded-full transition-all"
                style={{ width: `${pct12h}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#111C2E] border border-slate-800 rounded-2xl p-5 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#CA8A04] text-white flex items-center justify-center">
                <Sun className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-100">Plantões Escala 24h</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  +{workRules.shift24hCredits} dias de crédito cada
                </p>
              </div>
            </div>
            <span className="text-xl font-bold text-yellow-400 tabular-nums">
              {metrics.count24h}
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
              <span>Participação no mês</span>
              <span className="font-bold text-yellow-400">{pct24h}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#EAB308] rounded-full transition-all"
                style={{ width: `${pct24h}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#111C2E] border border-slate-800 rounded-2xl p-5 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl text-white flex items-center justify-center ${
                  todayTimeOffCount >= maxPerDay
                    ? 'bg-[#DC2626]'
                    : todayTimeOffCount > 0
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#16A34A]'
                }`}
              >
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-100">Folgas Programadas Hoje</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Limite diário de {maxPerDay} oficiais
                </p>
              </div>
            </div>
            <span
              className={`text-xl font-bold tabular-nums ${
                todayTimeOffCount >= maxPerDay
                  ? 'text-red-400'
                  : todayTimeOffCount > 0
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {todayTimeOffCount}/{maxPerDay}
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
              <span>Ocupação de vagas hoje</span>
              <span
                className={`font-bold ${
                  todayTimeOffCount >= maxPerDay ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {todayOccupancyPct}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  todayTimeOffCount >= maxPerDay
                    ? 'bg-[#EF4444]'
                    : todayTimeOffCount > 0
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#22C55E]'
                }`}
                style={{ width: `${todayOccupancyPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Individual Team Balance Matrix (Light Card + Dark Navy Table Header) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Quadro Individual de Saldos da Equipe
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Fórmula: Saldo disponível = Créditos de serviços concluídos − Folgas utilizadas. Clique em um oficial investigador para abrir o extrato completo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar policial..."
                className="pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB] w-56 transition-colors"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
              {(['active', 'all', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#142B4A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {st === 'active' ? 'Ativos' : st === 'all' ? 'Todos' : 'Inativos'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {officers.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-[#2563EB]/60 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              Nenhum policial cadastrado ainda
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Cadastre os oficiais investigadores da equipe para começar a registrar plantões de 12h e 24h e contabilizar as folgas automaticamente.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onNavigateTab('officers')}
                className="mt-4 px-4 py-2 bg-[#2563EB] text-white text-xs font-semibold rounded-xl hover:bg-[#1D4ED8] transition-all cursor-pointer"
              >
                Cadastrar primeiro oficial investigador
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Responsive Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredOfficers.map((officer) => {
                const counts = shiftCountsByOfficerMonth[officer.id] || { s12: 0, s24: 0 };
                const completedBalance =
                  (completedCreditsByOfficer[officer.id] ?? 0) - officer.creditsUsed;
                return (
                  <div key={`mob_${officer.id}`} className="p-4 space-y-3 odd:bg-white even:bg-slate-50/70">
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenOfficerHistory(officer.id)}
                        className="flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div
                          className={`w-9 h-9 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(officer.fullName)}`}
                        >
                          {getOfficerInitials(officer.fullName)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{officer.fullName}</p>
                          <p className="text-xs text-slate-500">
                            {officer.badgeId ? `Mat. ${officer.badgeId}` : 'Sem matrícula'}
                          </p>
                        </div>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                          officer.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {officer.status === 'active' ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <div>
                        <p className="text-[10px] text-slate-500">12h</p>
                        <p className="font-bold text-[#2563EB] tabular-nums">{counts.s12}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">24h</p>
                        <p className="font-bold text-[#CA8A04] tabular-nums">{counts.s24}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">Adq./Us.</p>
                        <p className="font-semibold text-slate-700 tabular-nums">
                          {officer.creditsEarned}/{officer.creditsUsed}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">Saldo</p>
                        <p
                          className={`font-bold tabular-nums ${
                            completedBalance > 0
                              ? 'text-[#16A34A]'
                              : completedBalance < 0
                                ? 'text-[#DC2626]'
                                : 'text-slate-500'
                          }`}
                        >
                          {completedBalance} d
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenOfficerHistory(officer.id)}
                      className="w-full py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      Ver histórico <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {filteredOfficers.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-500">
                  Nenhum oficial investigador encontrado para o filtro aplicado.
                </div>
              )}
            </div>

            {/* Desktop Table with Dark Navy Header & Crisp Striped Rows */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                    <th className="py-3.5 px-6">Oficial Investigador</th>
                    <th className="py-3.5 px-4">Situação</th>
                    <th className="py-3.5 px-4 text-right">12h (mês)</th>
                    <th className="py-3.5 px-4 text-right">24h (mês)</th>
                    <th className="py-3.5 px-4 text-right">Adquiridas</th>
                    <th className="py-3.5 px-4 text-right">Utilizadas</th>
                    <th className="py-3.5 px-4 text-right">Saldo disponível</th>
                    <th className="py-3.5 px-6 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredOfficers.map((officer) => {
                    const counts = shiftCountsByOfficerMonth[officer.id] || { s12: 0, s24: 0 };
                    const completedBalance =
                      (completedCreditsByOfficer[officer.id] ?? 0) - officer.creditsUsed;
                    return (
                      <tr
                        key={officer.id}
                        className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                      >
                        <td className="py-3.5 px-6">
                          <button
                            type="button"
                            onClick={() => onOpenOfficerHistory(officer.id)}
                            className="flex items-center gap-3 text-left group cursor-pointer"
                          >
                            <div
                              className={`w-9 h-9 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(officer.fullName)}`}
                            >
                              {getOfficerInitials(officer.fullName)}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                                {officer.fullName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {[officer.badgeId ? `Mat. ${officer.badgeId}` : null, officer.roleTitle || null]
                                  .filter(Boolean)
                                  .join(' · ') || 'Sem identificação funcional'}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold border ${
                              officer.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {officer.status === 'active' ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold tabular-nums bg-blue-50 text-blue-700 border border-blue-200">
                            {counts.s12}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold tabular-nums bg-yellow-50 text-yellow-800 border border-yellow-300">
                            {counts.s24}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-semibold tabular-nums text-[#16A34A]">
                          +{officer.creditsEarned} d
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-semibold tabular-nums text-[#7C3AED]">
                          -{officer.creditsUsed} d
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold tabular-nums border ${
                              completedBalance > 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : completedBalance < 0
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {completedBalance} d
                          </span>
                          {completedBalance < 0 && (
                            <span className="block text-[10px] font-semibold text-[#DC2626] mt-0.5">
                              Saldo negativo
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenOfficerHistory(officer.id)}
                            className="text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shadow-2xs"
                          >
                            Ver histórico <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredOfficers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                        Nenhum oficial investigador encontrado para o filtro aplicado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
