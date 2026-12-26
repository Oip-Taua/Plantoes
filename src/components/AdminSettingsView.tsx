import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock3,
  Moon,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  CalendarCheck2,
  History,
  UserCog,
} from 'lucide-react';
import { WEEKDAY_LABELS_SHORT } from '../lib/dateUtils';
import {
  updateUserAccess,
  updateWorkRules,
} from '../services/firestoreService';
import type {
  AuditLog,
  Officer,
  UserProfile,
  UserRole,
  WorkRules,
} from '../types/domain';

interface AdminSettingsViewProps {
  workRules: WorkRules;
  users: UserProfile[];
  officers: Officer[];
  auditLogs: AuditLog[];
  actor: { uid: string; name: string };
}

export function AdminSettingsView({
  workRules,
  users,
  officers,
  auditLogs,
  actor,
}: AdminSettingsViewProps) {
  const [subTab, setSubTab] = useState<'rules' | 'access' | 'audit'>('rules');

  // Rules Form State
  const [ordinaryStart, setOrdinaryStart] = useState(workRules.ordinaryStart);
  const [ordinaryEnd, setOrdinaryEnd] = useState(workRules.ordinaryEnd);
  const [ordinaryWeekdays, setOrdinaryWeekdays] = useState<number[]>(workRules.ordinaryWeekdays);
  const [shift12hStart, setShift12hStart] = useState(workRules.shift12hStart);
  const [shift12hEnd, setShift12hEnd] = useState(workRules.shift12hEnd);
  const [shift12hCredits, setShift12hCredits] = useState(workRules.shift12hCredits);
  const [shift24hStart, setShift24hStart] = useState(workRules.shift24hStart);
  const [shift24hEnd, setShift24hEnd] = useState(workRules.shift24hEnd);
  const [shift24hCredits, setShift24hCredits] = useState(workRules.shift24hCredits);
  const [maxTimeOffPerDay, setMaxTimeOffPerDay] = useState(workRules.maxTimeOffPerDay);

  const [savingRules, setSavingRules] = useState(false);
  const [rulesSuccess, setRulesSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Audit Filter
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    setOrdinaryStart(workRules.ordinaryStart);
    setOrdinaryEnd(workRules.ordinaryEnd);
    setOrdinaryWeekdays(workRules.ordinaryWeekdays);
    setShift12hStart(workRules.shift12hStart);
    setShift12hEnd(workRules.shift12hEnd);
    setShift12hCredits(workRules.shift12hCredits);
    setShift24hStart(workRules.shift24hStart);
    setShift24hEnd(workRules.shift24hEnd);
    setShift24hCredits(workRules.shift24hCredits);
    setMaxTimeOffPerDay(workRules.maxTimeOffPerDay);
  }, [workRules]);

  function toggleWeekday(dayIdx: number) {
    setOrdinaryWeekdays((prev) => {
      if (prev.includes(dayIdx)) {
        if (prev.length === 1) return prev; // Keep at least 1 weekday
        return prev.filter((d) => d !== dayIdx);
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  }

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    setRulesSuccess(false);
    setErrorMsg(null);
    try {
      await updateWorkRules(
        {
          ordinaryStart,
          ordinaryEnd,
          ordinaryWeekdays,
          shift12hStart,
          shift12hEnd,
          shift12hCredits,
          shift24hStart,
          shift24hEnd,
          shift24hCredits,
          maxTimeOffPerDay,
        },
        actor
      );
      setRulesSuccess(true);
      setTimeout(() => setRulesSuccess(false), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar regras.');
    } finally {
      setSavingRules(false);
    }
  }

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.summary.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Administração e Segurança
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure regras da jornada, permissões de usuários e consulte o registro de auditoria.
          </p>
        </div>

        {/* Dark standout sub-tab switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0F1B30] border border-slate-800 rounded-xl self-start shadow-sm">
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'rules'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            Regras da Jornada
          </button>
          <button
            type="button"
            onClick={() => setSubTab('access')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'access'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            Usuários e Acessos
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'audit'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Auditoria
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {subTab === 'rules' && (
        <form
          onSubmit={(e) => void handleSaveRules(e)}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-xs"
        >
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                <Clock3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Expediente Ordinário</h2>
                <p className="text-xs text-slate-500">
                  Jornada regular de trabalho exibida no calendário da equipe.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Início</label>
                <input
                  type="time"
                  required
                  value={ordinaryStart}
                  onChange={(e) => setOrdinaryStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Término</label>
                <input
                  type="time"
                  required
                  value={ordinaryEnd}
                  onChange={(e) => setOrdinaryEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Dias úteis configuráveis
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_LABELS_SHORT.map((lbl, idx) => {
                    const active = ordinaryWeekdays.includes(idx);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleWeekday(idx)}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#142B4A] text-white border-[#142B4A] shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 flex items-center justify-center">
                  <Moon className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  Plantão Noturno — 12 horas
                </h2>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Início</label>
                  <input
                    type="time"
                    required
                    value={shift12hStart}
                    onChange={(e) => setShift12hStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Término</label>
                  <input
                    type="time"
                    required
                    value={shift12hEnd}
                    onChange={(e) => setShift12hEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Crédito (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={shift12hCredits}
                    onChange={(e) => setShift12hCredits(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-yellow-50 text-[#CA8A04] border border-yellow-300 flex items-center justify-center">
                  <Sun className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-slate-900">Plantão de 24 horas</h2>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Início</label>
                  <input
                    type="time"
                    required
                    value={shift24hStart}
                    onChange={(e) => setShift24hStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#CA8A04]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Término</label>
                  <input
                    type="time"
                    required
                    value={shift24hEnd}
                    onChange={(e) => setShift24hEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#CA8A04]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Crédito (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={shift24hCredits}
                    onChange={(e) => setShift24hCredits(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#CA8A04]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 max-w-md">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <label className="block text-sm font-bold text-slate-900">
                Limite de policiais em folga compensatória por dia
              </label>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Controla o limite máximo simultâneo de folgas no calendário diário (padrão: 2 pessoas/dia).
            </p>
            <input
              type="number"
              min={1}
              max={20}
              required
              value={maxTimeOffPerDay}
              onChange={(e) => setMaxTimeOffPerDay(Math.max(1, Number(e.target.value) || 2))}
              className="w-32 px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#16A34A]"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#16A34A] font-semibold">
              {rulesSuccess && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
                  <Check className="w-4 h-4" />
                  Regras atualizadas com sucesso no banco de dados.
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={savingRules}
              className="px-5 py-2.5 bg-[#16A34A] text-white text-sm font-semibold rounded-xl hover:bg-[#15803D] active:scale-[0.99] disabled:opacity-60 cursor-pointer shadow-sm transition-all"
            >
              {savingRules ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'access' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Usuários Autenticados ({users.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Gerencie níveis de acesso (Administrador / Usuário) e associe cada conta ao seu respectivo cadastro policial.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                    <th className="py-3.5 px-6">Usuário</th>
                    <th className="py-3.5 px-4">Perfil de Acesso</th>
                    <th className="py-3.5 px-4">Oficial Investigador Vinculado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr
                      key={u.uid}
                      className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-6 font-semibold text-slate-900">{u.displayName}</td>
                      <td className="py-3.5 px-4">
                        <select
                          value={u.role}
                          disabled={u.uid === actor.uid}
                          onChange={(e) =>
                            void updateUserAccess(
                              u,
                              e.target.value as UserRole,
                              u.officerId,
                              actor
                            )
                          }
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-900 rounded-xl disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                        >
                          <option value="admin">Administrador</option>
                          <option value="user">Usuário</option>
                          <option value="pending">Pendente (Bloqueado)</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={u.officerId}
                          onChange={(e) =>
                            void updateUserAccess(u, u.role === 'pending' ? 'user' : u.role, e.target.value, actor)
                          }
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                        >
                          <option value="">Sem vínculo policial</option>
                          {officers.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.fullName}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Histórico Imutável de Auditoria
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Últimas 200 alterações registradas no sistema
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filtrar auditoria..."
                className="pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB] w-64"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#142B4A] text-white font-semibold uppercase tracking-wide">
                  <th className="py-3 px-6">Data/Hora</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Ação</th>
                  <th className="py-3 px-4">Resumo</th>
                  <th className="py-3 px-6">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                  >
                    <td className="py-3 px-6 text-slate-500 whitespace-nowrap tabular-nums">
                      {log.createdAt
                        ? log.createdAt.toDate().toLocaleString('pt-BR')
                        : 'Agora'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{log.actorName}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-md font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{log.summary}</td>
                    <td className="py-3 px-6 text-slate-500 max-w-md">{log.details}</td>
                  </tr>
                ))}
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-400">
                      Nenhum registro de auditoria encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
