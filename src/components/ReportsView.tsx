import { useMemo, useState } from 'react';
import { Award, CalendarCheck2, FileSpreadsheet, FileText, Moon, Sun, Wallet } from 'lucide-react';
import { formatDateBR, MONTH_NAMES_PT } from '../lib/dateUtils';
import { exportReportExcel, exportReportPDF, type OfficerReportRow } from '../lib/exportReports';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import type { Officer, Shift, ShiftModality, TimeOff } from '../types/domain';

interface ReportsViewProps {
  officers: Officer[];
  shifts: Shift[];
  timeOffs: TimeOff[];
}

export function ReportsView({ officers, shifts, timeOffs }: ReportsViewProps) {
  const now = new Date();
  const [filterOfficerId, setFilterOfficerId] = useState<string>('all');
  const [filterMonth, setFilterMonth] = useState<string>(String(now.getMonth() + 1).padStart(2, '0'));
  const [filterYear, setFilterYear] = useState<string>(String(Math.max(2026, now.getFullYear())));
  const [filterModality, setFilterModality] = useState<'all' | ShiftModality>('all');

  const yearsAvailable = useMemo(() => {
    const set = new Set<string>(['2026', '2027', '2028']);
    for (const s of shifts) {
      const y = s.date.slice(0, 4);
      if (y !== '2025') set.add(y);
    }
    for (const t of timeOffs) {
      const y = t.startDate.slice(0, 4);
      if (y !== '2025') set.add(y);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [shifts, timeOffs]);

  const matchesDateFilter = (isoDate: string) => {
    if (filterYear !== 'all' && !isoDate.startsWith(filterYear)) return false;
    if (filterMonth !== 'all' && isoDate.slice(5, 7) !== filterMonth) return false;
    return true;
  };

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (filterOfficerId !== 'all' && s.officerId !== filterOfficerId) return false;
      if (filterModality !== 'all' && s.modality !== filterModality) return false;
      return matchesDateFilter(s.date);
    });
  }, [shifts, filterOfficerId, filterModality, filterMonth, filterYear]);

  const filteredTimeOffs = useMemo(() => {
    return timeOffs.filter((t) => {
      if (filterOfficerId !== 'all' && t.officerId !== filterOfficerId) return false;
      return matchesDateFilter(t.startDate);
    });
  }, [timeOffs, filterOfficerId, filterMonth, filterYear]);

  const officerRows: OfficerReportRow[] = useMemo(() => {
    const targetOfficers =
      filterOfficerId === 'all'
        ? officers
        : officers.filter((o) => o.id === filterOfficerId);

    return targetOfficers.map((o) => {
      const oShifts = filteredShifts.filter((s) => s.officerId === o.id);
      const oTimeOffs = filteredTimeOffs.filter((t) => t.officerId === o.id);

      return {
        officerName: o.fullName,
        badgeId: o.badgeId,
        roleTitle: o.roleTitle,
        status: o.status === 'active' ? 'Ativo' : 'Inativo',
        shifts12h: oShifts.filter((s) => s.modality === '12h').length,
        shifts24h: oShifts.filter((s) => s.modality === '24h').length,
        creditsEarnedPeriod: oShifts.reduce((acc, s) => acc + s.credits, 0),
        creditsUsedPeriod: oTimeOffs.reduce((acc, t) => acc + t.daysCount, 0),
        currentBalanceTotal: o.balance,
      };
    });
  }, [officers, filterOfficerId, filteredShifts, filteredTimeOffs]);

  const totals = useMemo(() => {
    return officerRows.reduce(
      (acc, r) => ({
        s12: acc.s12 + r.shifts12h,
        s24: acc.s24 + r.shifts24h,
        earned: acc.earned + r.creditsEarnedPeriod,
        used: acc.used + r.creditsUsedPeriod,
        balance: acc.balance + r.currentBalanceTotal,
      }),
      { s12: 0, s24: 0, earned: 0, used: 0, balance: 0 }
    );
  }, [officerRows]);

  const filterLabels = useMemo(() => {
    const officerLabel =
      filterOfficerId === 'all'
        ? 'Todos os oficiais investigadores'
        : officers.find((o) => o.id === filterOfficerId)?.fullName || 'Selecionado';
    const monthLabel =
      filterMonth === 'all' ? 'Todos os meses' : MONTH_NAMES_PT[Number(filterMonth) - 1];
    const yearLabel = filterYear === 'all' ? 'Todos os anos' : filterYear;
    const modalityLabel =
      filterModality === 'all'
        ? 'Todas (12h e 24h)'
        : filterModality === '12h'
          ? 'Plantão Noturno 12h'
          : 'Plantão 24h';

    return { officerLabel, monthLabel, yearLabel, modalityLabel };
  }, [filterOfficerId, filterMonth, filterYear, filterModality, officers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Relatórios Individuais e Coletivos
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gere demonstrativos filtrados por policial, competência e modalidade com exportação em PDF e Excel.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => exportReportPDF(officerRows, filteredShifts, filteredTimeOffs, filterLabels)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
          >
            <FileText className="w-4 h-4" />
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={() =>
              exportReportExcel(officerRows, filteredShifts, filteredTimeOffs, officers)
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#16A34A] text-white text-sm font-semibold rounded-xl hover:bg-[#15803D] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shadow-xs">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Policial</label>
          <select
            value={filterOfficerId}
            onChange={(e) => setFilterOfficerId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
          >
            <option value="all">Toda a equipe (Coletivo)</option>
            {officers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.fullName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Mês</label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
          >
            <option value="all">Todos os meses</option>
            {MONTH_NAMES_PT.map((m, idx) => (
              <option key={m} value={String(idx + 1).padStart(2, '0')}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Ano</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB] tabular-nums"
          >
            <option value="all">Todos os anos</option>
            {yearsAvailable.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Modalidade de plantão</label>
          <select
            value={filterModality}
            onChange={(e) => setFilterModality(e.target.value as 'all' | ShiftModality)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
          >
            <option value="all">Todas (12h e 24h)</option>
            <option value="12h">Plantão Noturno 12h</option>
            <option value="24h">Plantão 24 horas</option>
          </select>
        </div>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#2563EB]" />
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Plantões 12h</p>
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#2563EB] border border-blue-200 flex items-center justify-center">
                <Moon className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#2563EB] tabular-nums mt-2">{totals.s12}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#EAB308]" />
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Plantões 24h</p>
              <div className="w-7 h-7 rounded-lg bg-yellow-50 text-[#CA8A04] border border-yellow-300 flex items-center justify-center">
                <Sun className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#A16207] tabular-nums mt-2">{totals.s24}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#16A34A]" />
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Adquiridas (período)</p>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center">
                <Award className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#16A34A] tabular-nums mt-2">
              {totals.earned} d
            </p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#7C3AED]" />
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Utilizadas (período)</p>
              <div className="w-7 h-7 rounded-lg bg-violet-50 text-[#7C3AED] border border-violet-200 flex items-center justify-center">
                <CalendarCheck2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#7C3AED] tabular-nums mt-2">
              {totals.used} d
            </p>
          </div>
        </div>
        {/* Dark standout balance highlight card */}
        <div className="bg-[#0F1B30] border border-slate-800 rounded-2xl overflow-hidden shadow-md shadow-slate-900/15 col-span-2 lg:col-span-1">
          <div className={`h-1 ${totals.balance < 0 ? 'bg-[#DC2626]' : 'bg-[#16A34A]'}`} />
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-300">Saldo disponível</p>
              <div
                className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                  totals.balance < 0
                    ? 'bg-red-500/15 text-red-400 border-red-500/25'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
              </div>
            </div>
            <p
              className={`text-2xl font-extrabold tabular-nums mt-2 ${
                totals.balance < 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {totals.balance} d
            </p>
          </div>
        </div>
      </div>

      {/* Consolidated Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">
            Demonstrativo Consolidado ({filterLabels.monthLabel} / {filterLabels.yearLabel})
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {officerRows.map((r, idx) => (
            <div key={`mob_${idx}`} className="p-4 space-y-2.5 odd:bg-white even:bg-slate-50/70">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(r.officerName)}`}
                  >
                    {getOfficerInitials(r.officerName)}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{r.officerName}</p>
                    <p className="text-[11px] text-slate-500">{r.badgeId || 'Sem matrícula'}</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold tabular-nums border ${
                    r.currentBalanceTotal < 0
                      ? 'bg-red-50 text-[#DC2626] border-red-200'
                      : 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                  }`}
                >
                  {r.currentBalanceTotal} d
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs bg-slate-50 border border-slate-200 rounded-xl p-2">
                <div>
                  <p className="text-[10px] text-slate-500">12h</p>
                  <p className="font-bold text-[#2563EB] tabular-nums">{r.shifts12h}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">24h</p>
                  <p className="font-bold text-[#A16207] tabular-nums">{r.shifts24h}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Adq.</p>
                  <p className="font-bold text-[#16A34A] tabular-nums">+{r.creditsEarnedPeriod}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Util.</p>
                  <p className="font-bold text-[#7C3AED] tabular-nums">-{r.creditsUsedPeriod}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                <th className="py-3.5 px-6">Oficial Investigador</th>
                <th className="py-3.5 px-4">Matrícula</th>
                <th className="py-3.5 px-4 text-right">12h</th>
                <th className="py-3.5 px-4 text-right">24h</th>
                <th className="py-3.5 px-4 text-right">Adquiridas (período)</th>
                <th className="py-3.5 px-4 text-right">Utilizadas (período)</th>
                <th className="py-3.5 px-6 text-right">Saldo disponível atual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officerRows.map((r, idx) => (
                <tr
                  key={idx}
                  className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                >
                  <td className="py-3.5 px-6">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(r.officerName)}`}
                      >
                        {getOfficerInitials(r.officerName)}
                      </div>
                      <span className="font-semibold text-slate-900">{r.officerName}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                    {r.badgeId || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 tabular-nums">
                      {r.shifts12h}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-yellow-50 text-yellow-800 border border-yellow-300 tabular-nums">
                      {r.shifts24h}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs font-bold text-[#16A34A] tabular-nums">
                    +{r.creditsEarnedPeriod} d
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs font-bold text-[#7C3AED] tabular-nums">
                    -{r.creditsUsedPeriod} d
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold tabular-nums border ${
                        r.currentBalanceTotal > 0
                          ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                          : r.currentBalanceTotal < 0
                            ? 'bg-red-50 text-[#DC2626] border-red-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {r.currentBalanceTotal} d
                    </span>
                  </td>
                </tr>
              ))}
              {officerRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-400">
                    Nenhum dado encontrado para os filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filtered Detail Preview */}
      {filteredShifts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Plantões incluídos no relatório ({filteredShifts.length})
            </h3>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#142B4A] text-white font-semibold uppercase tracking-wide sticky top-0">
                  <th className="py-2.5 px-4">Data</th>
                  <th className="py-2.5 px-4">Policial</th>
                  <th className="py-2.5 px-4">Modalidade</th>
                  <th className="py-2.5 px-4">Horário</th>
                  <th className="py-2.5 px-4 text-right">Crédito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShifts.map((s) => (
                  <tr key={s.id} className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors">
                    <td className="py-2.5 px-4 tabular-nums font-semibold text-slate-900">
                      {formatDateBR(s.date)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{s.officerName}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-semibold border ${
                          s.modality === '12h'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                        }`}
                      >
                        {s.modality}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-slate-600">
                      {s.startTime}–{s.endTime}
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-[#16A34A] tabular-nums">
                      +{s.credits} d
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
