import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, History, X, Users, UserCheck, Wallet } from 'lucide-react';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import { createOfficer, deleteOfficer, updateOfficer } from '../services/firestoreService';
import type { Officer, OfficerStatus } from '../types/domain';

interface OfficersViewProps {
  officers: Officer[];
  actor: { uid: string; name: string };
  onOpenOfficerHistory: (officerId: string) => void;
}

export function OfficersView({
  officers,
  actor,
  onOpenOfficerHistory,
}: OfficersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OfficerStatus>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Officer | null>(null);
  const [fullName, setFullName] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [status, setStatus] = useState<OfficerStatus>('active');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Officer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return officers.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.fullName.toLowerCase().includes(q) ||
        o.badgeId.toLowerCase().includes(q) ||
        o.roleTitle.toLowerCase().includes(q)
      );
    });
  }, [officers, search, statusFilter]);

  const activeCount = useMemo(
    () => officers.filter((o) => o.status === 'active').length,
    [officers]
  );
  const totalBalance = useMemo(
    () => officers.reduce((acc, o) => acc + o.balance, 0),
    [officers]
  );

  function openCreate() {
    setEditing(null);
    setFullName('');
    setBadgeId('');
    setRoleTitle('Investigador de Polícia');
    setStatus('active');
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(officer: Officer) {
    setEditing(officer);
    setFullName(officer.fullName);
    setBadgeId(officer.badgeId);
    setRoleTitle(officer.roleTitle);
    setStatus(officer.status);
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (editing) {
        await updateOfficer(
          editing.id,
          { fullName, badgeId, roleTitle, status },
          actor
        );
      } else {
        await createOfficer(
          { fullName, badgeId, roleTitle, status },
          actor
        );
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar oficial investigador.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await deleteOfficer(confirmDelete, actor);
      setConfirmDelete(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir oficial investigador.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Cadastro de Oficiais Investigadores
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gerencie os oficiais investigadores da equipe e acompanhe sua situação funcional.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] active:scale-[0.99] transition-all whitespace-nowrap self-start cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Novo oficial investigador
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#2563EB]" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Total cadastrados
              </p>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                {officers.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="h-1 bg-[#16A34A]" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Oficiais ativos
              </p>
              <p className="text-2xl font-extrabold text-[#16A34A] tabular-nums mt-1">
                {activeCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#16A34A] border border-emerald-200 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
        </div>
        {/* Dark standout balance highlight card */}
        <div className="bg-[#0F1B30] border border-slate-800 rounded-2xl overflow-hidden shadow-md shadow-slate-900/15">
          <div className={`h-1 ${totalBalance < 0 ? 'bg-[#DC2626]' : 'bg-[#3B82F6]'}`} />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                Saldo total da equipe
              </p>
              <p
                className={`text-2xl font-extrabold tabular-nums mt-1 ${
                  totalBalance < 0 ? 'text-red-400' : 'text-blue-400'
                }`}
              >
                {totalBalance} d
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                totalBalance < 0
                  ? 'bg-red-500/15 text-red-400 border-red-500/25'
                  : 'bg-blue-500/15 text-blue-400 border-blue-500/25'
              }`}
            >
              <Wallet className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, matrícula ou cargo..."
              className="pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB] w-72 transition-colors"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl self-start">
            {(['all', 'active', 'inactive'] as const).map((st) => (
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
                {st === 'all' ? 'Todos' : st === 'active' ? 'Ativos' : 'Inativos'}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.map((o) => (
            <div key={`mob_${o.id}`} className="p-4 space-y-3 odd:bg-white even:bg-slate-50/70">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(o.fullName)}`}
                  >
                    {getOfficerInitials(o.fullName)}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{o.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {o.badgeId || 'Sem matrícula'} · {o.roleTitle || 'Investigador'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold tabular-nums border ${
                    o.balance < 0
                      ? 'bg-red-50 text-[#DC2626] border-red-200'
                      : 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                  }`}
                >
                  {o.balance} d
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenOfficerHistory(o.id)}
                  className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  Histórico
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(o)}
                  className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(o)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-500">
              Nenhum oficial investigador encontrado.
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                <th className="py-3.5 px-6">Nome completo</th>
                <th className="py-3.5 px-4">Matrícula</th>
                <th className="py-3.5 px-4">Cargo / Função</th>
                <th className="py-3.5 px-4">Situação</th>
                <th className="py-3.5 px-4 text-right">Saldo atual</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((o) => {
                return (
                  <tr
                    key={o.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(o.fullName)}`}
                        >
                          {getOfficerInitials(o.fullName)}
                        </div>
                        <span className="font-semibold text-slate-900">{o.fullName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums">
                      {o.badgeId || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{o.roleTitle || '—'}</td>
                    <td className="py-3.5 px-4 text-xs">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold border ${
                          o.status === 'active'
                            ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {o.status === 'active' ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right text-xs font-bold tabular-nums">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border ${
                          o.balance < 0
                            ? 'bg-red-50 text-[#DC2626] border-red-200'
                            : o.balance > 0
                              ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {o.balance} d
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenOfficerHistory(o.id)}
                          title="Histórico individual"
                          className="p-2 text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(o)}
                          title="Editar oficial investigador"
                          className="p-2 text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(o)}
                          title="Excluir oficial investigador"
                          className="p-2 text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Nenhum oficial investigador encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-[#142B4A] text-white flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editing ? 'Editar oficial investigador' : 'Cadastrar oficial investigador'}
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
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Alencar Silva"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Identificação funcional (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={badgeId}
                    onChange={(e) => setBadgeId(e.target.value)}
                    placeholder="Ex.: MAT-1042"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cargo ou função (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Ex.: Investigador"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Situação funcional
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OfficerStatus)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                >
                  <option value="active">Ativo</option>
                  <option value="inactive">Inativo</option>
                </select>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-xl disabled:opacity-60 cursor-pointer shadow-xs transition-colors ${
                    editing
                      ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                      : 'bg-[#16A34A] hover:bg-[#15803D]'
                  }`}
                >
                  {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar'}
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
            <h3 className="text-base font-bold text-slate-900">Excluir cadastro do oficial investigador</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Deseja excluir <strong className="text-slate-900">{confirmDelete.fullName}</strong> da lista de oficiais investigadores? Todos
              os registros históricos de plantões e folgas já realizados serão preservados no banco.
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
                {submitting ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
