import { useMemo } from 'react';
import { ArrowLeft, ArrowDownRight, ArrowUpRight, Award, CalendarCheck2, Link2, Wallet } from 'lucide-react';
import { computeCreditTraceability, formatDateBR } from '../lib/dateUtils';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import type { Officer, Shift, TimeOff } from '../types/domain';

interface OfficerHistoryViewProps {
  isAdmin: boolean;
  canSelectAnyOfficer?: boolean;
  officers: Officer[];
  selectedOfficerId: string;
  onSelectOfficer: (officerId: string) => void;
  shifts: Shift[];
  timeOffs: TimeOff[];
  onBack?: () => void;
}

interface StatementItem {
  id: string;
  date: string;
  kind: 'credit' | 'debit';
  title: string;
  subtitle: string;
  delta: number;
  runningBalance: number;
}

export function OfficerHistoryView({
  isAdmin,
  canSelectAnyOfficer = false,
  officers,
  selectedOfficerId,
  onSelectOfficer,
  shifts,
  timeOffs,
  onBack,
}: OfficerHistoryViewProps) {
  const officer = useMemo(
    () => officers.find((o) => o.id === selectedOfficerId) || officers[0] || null,
    [officers, selectedOfficerId]
  );

  const officerShifts = useMemo(
    () =>
      officer
        ? shifts
            .filter((s) => s.officerId === officer.id)
            .sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [officer, shifts]
  );

  const officerTimeOffs = useMemo(
    () =>
      officer
        ? timeOffs
            .filter((t) => t.officerId === officer.id)
            .sort((a, b) => a.startDate.localeCompare(b.startDate))
        : [],
    [officer, timeOffs]
  );

  const { shiftUsageMap, timeOffOriginMap } = useMemo(
    () => computeCreditTraceability(officerShifts, officerTimeOffs),
    [officerShifts, officerTimeOffs]
  );

  const chronologicalStatement = useMemo(() => {
    const raw: Omit<StatementItem, 'runningBalance'>[] = [
      ...officerShifts.map((s) => ({
        id: `sh_${s.id}`,
        date: s.date,
        kind: 'credit' as const,
        title: s.modality === '12h' ? 'Plantão Noturno (12h)' : 'Plantão de 24 horas',
        subtitle: `${s.startTime} às ${s.endTime}${s.notes ? ` · ${s.notes}` : ''}`,
        delta: s.credits,
      })),
      ...officerTimeOffs.map((t) => ({
        id: `to_${t.id}`,
        date: t.startDate,
        kind: 'debit' as const,
        title: `Folga utilizada (${t.daysCount} ${t.daysCount === 1 ? 'dia' : 'dias'})`,
        subtitle: t.reason || t.originSummary || 'Compensação de plantão',
        delta: -t.daysCount,
      })),
    ];

    raw.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return a.kind === 'credit' ? -1 : 1;
    });

    let running = 0;
    const withBalance: StatementItem[] = raw.map((item) => {
      running += item.delta;
      return { ...item, runningBalance: running };
    });

    return withBalance.reverse();
  }, [officerShifts, officerTimeOffs]);

  if (!officer) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 shadow-xs">
        Nenhum oficial investigador selecionado ou vinculado à sua conta.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Officer Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {onBack && (isAdmin || canSelectAnyOfficer) && (
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 bg-[#2563EB] rounded-xl text-white hover:bg-[#1D4ED8] cursor-pointer transition-colors shadow-xs"
              aria-label="Voltar ao painel"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div
            className={`w-12 h-12 rounded-xl text-sm font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(officer.fullName)}`}
          >
            {getOfficerInitials(officer.fullName)}
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {officer.fullName}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {[
                officer.badgeId ? `Matrícula ${officer.badgeId}` : null,
                officer.roleTitle || null,
                officer.status === 'active' ? 'Ativo' : 'Inativo',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        {(isAdmin || canSelectAnyOfficer) && officers.length > 1 && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Consultar oficial investigador
            </label>
            <select
              value={officer.id}
              onChange={(e) => onSelectOfficer(e.target.value)}
              className="px-3.5 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
            >
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName} ({o.balance}d)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Three Separated Balance Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#16A34A]" />
          <div className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                1. Folgas adquiridas
              </p>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#16A34A] tabular-nums mt-3">
              {officer.creditsEarned} <span className="text-sm font-medium text-slate-500">dias</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
              {officerShifts.length} plantão(ões) registrado(s)
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#7C3AED]" />
          <div className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                2. Folgas utilizadas
              </p>
              <div className="w-9 h-9 rounded-xl bg-violet-50 text-[#7C3AED] border border-violet-200 flex items-center justify-center">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#7C3AED] tabular-nums mt-3">
              {officer.creditsUsed} <span className="text-sm font-medium text-slate-500">dias</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
              {officerTimeOffs.length} lançamento(s) de folga
            </p>
          </div>
        </div>

        {/* Dark standout available balance card */}
        <div className="bg-[#0F1B30] border border-slate-800 rounded-2xl overflow-hidden shadow-md shadow-slate-900/15">
          <div className={`h-1 ${officer.balance < 0 ? 'bg-[#DC2626]' : 'bg-[#16A34A]'}`} />
          <div className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                3. Saldo atual disponível
              </p>
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                  officer.balance < 0
                    ? 'bg-red-500/15 text-red-400 border-red-500/25'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                }`}
              >
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <p
              className={`text-3xl font-extrabold tabular-nums mt-3 ${
                officer.balance > 0
                  ? 'text-emerald-400'
                  : officer.balance < 0
                    ? 'text-red-400'
                    : 'text-white'
              }`}
            >
              {officer.balance} <span className="text-sm font-medium text-slate-400">dias</span>
            </p>
            <p className="text-xs text-slate-400 mt-1.5">Adquiridas menos utilizadas</p>
          </div>
        </div>
      </div>

      {/* Chronological Ledger + Traceability */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chronological Statement */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 bg-[#142B4A] text-white">
            <h2 className="text-sm font-bold">
              Extrato Cronológico de Movimentações
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Entradas de créditos e descontos de folgas com evolução do saldo
            </p>
          </div>
          {chronologicalStatement.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Sem movimentações registradas até o momento.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {chronologicalStatement.map((item) => (
                <div
                  key={item.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 p-2 rounded-xl border ${
                        item.kind === 'credit'
                          ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {item.kind === 'credit' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {formatDateBR(item.date)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        item.delta > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
                      }`}
                    >
                      {item.delta > 0 ? `+${item.delta}d` : `${item.delta}d`}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Saldo: {item.runningBalance}d
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Traceability Map */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 bg-[#142B4A] text-white">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Link2 className="w-4 h-4 text-blue-300" />
              Rastreabilidade de Créditos por Plantão
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Controle de quanto crédito cada plantão gerou e em quais folgas foi utilizado
            </p>
          </div>
          {officerShifts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum plantão registrado para rastrear.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {[...officerShifts].reverse().map((s) => {
                const usage = shiftUsageMap[s.id];
                return (
                  <div
                    key={s.id}
                    className="px-6 py-3.5 space-y-1.5 odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-900 tabular-nums flex items-center gap-2">
                        <span>{formatDateBR(s.date)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            s.modality === '12h'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                          }`}
                        >
                          {s.modality === '12h' ? 'Plantão 12h' : 'Plantão 24h'}
                        </span>
                      </span>
                      <span className="text-xs tabular-nums text-slate-600">
                        Gerou {s.credits}d · Restam{' '}
                        <strong
                          className={
                            (usage?.remainingCredits ?? s.credits) > 0
                              ? 'text-[#16A34A]'
                              : 'text-slate-500'
                          }
                        >
                          {usage?.remainingCredits ?? s.credits}d
                        </strong>
                      </span>
                    </div>
                    {usage && usage.allocations.length > 0 ? (
                      <div className="text-xs text-amber-800 space-y-0.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200">
                        {usage.allocations.map((al, idx) => (
                          <p key={`${al.timeOffId}_${idx}`}>
                            Consumido em folga de{' '}
                            <span className="tabular-nums font-semibold text-amber-900">
                              {formatDateBR(al.startDate)}
                            </span>{' '}
                            ({al.daysAllocated}d){al.reason ? ` — ${al.reason}` : ''}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-[#16A34A]">
                        Crédito integralmente disponível
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Shifts & Time-Off Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Histórico Completo de Plantões</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#142B4A] text-white font-semibold uppercase tracking-wide">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Modalidade</th>
                  <th className="py-3 px-4">Horário</th>
                  <th className="py-3 px-4 text-right">Crédito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...officerShifts].reverse().map((s) => (
                  <tr key={s.id} className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors">
                    <td className="py-3 px-4 tabular-nums font-bold text-slate-900">
                      {formatDateBR(s.date)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-semibold border ${
                          s.modality === '12h'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                        }`}
                      >
                        {s.modality === '12h' ? 'Noturno 12h' : 'Plantão 24h'}
                      </span>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      {s.startTime}–{s.endTime}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#16A34A] tabular-nums">
                      +{s.credits}d
                    </td>
                  </tr>
                ))}
                {officerShifts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      Nenhum plantão registrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Histórico de Folgas Utilizadas</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#142B4A] text-white font-semibold uppercase tracking-wide">
                  <th className="py-3 px-4">Início</th>
                  <th className="py-3 px-4 text-right">Dias</th>
                  <th className="py-3 px-4">Origem dos créditos</th>
                  <th className="py-3 px-4">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...officerTimeOffs].reverse().map((t) => {
                  const dynOrigin = timeOffOriginMap[t.id];
                  const originText =
                    dynOrigin && dynOrigin.origins.length > 0
                      ? dynOrigin.origins
                          .map(
                            (o) =>
                              `${o.modality} (${formatDateBR(o.shiftDate)}): ${o.daysUsedFromShift}d`
                          )
                          .join(' + ')
                      : t.originSummary || '—';

                  return (
                    <tr key={t.id} className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors">
                      <td className="py-3 px-4 tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatDateBR(t.startDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#D97706] tabular-nums">
                        -{t.daysCount}d
                      </td>
                      <td className="py-3 px-4 text-slate-600">{originText}</td>
                      <td className="py-3 px-4 text-slate-500">{t.reason || '—'}</td>
                    </tr>
                  );
                })}
                {officerTimeOffs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      Nenhuma folga utilizada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
