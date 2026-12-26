import { useState } from 'react';
import { Shield, LogIn, RefreshCw, LogOut, Clock, Eye, Moon, Sun, CalendarCheck2 } from 'lucide-react';
import type { UserProfile } from '../types/domain';

interface LoginScreenProps {
  onGoogleLogin: () => Promise<void>;
  loading: boolean;
  errorMsg: string | null;
  pendingProfile: UserProfile | null;
  onRefreshAccess: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterViewerMode?: () => void;
}

export function LoginScreen({
  onGoogleLogin,
  loading,
  errorMsg,
  pendingProfile,
  onRefreshAccess,
  onSignOut,
  onEnterViewerMode,
}: LoginScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex flex-col lg:flex-row">
      {/* Left Institutional Visual Panel (Dark Contrast Block) */}
      <div className="relative lg:w-1/2 min-h-[280px] lg:min-h-screen bg-[#0D182D] overflow-hidden flex flex-col justify-between p-8 lg:p-14 border-b lg:border-b-0 lg:border-r border-slate-800">
        {!imgFailed && (
          <img
            src="/src/assets/images/login_headquarters_architecture_1796350684899.jpg"
            alt="Sede administrativa da unidade policial ao entardecer"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-[#091224]/95 via-[#0F1E38]/90 to-[#1E3A8A]/45" />

        <div className="relative z-10 flex items-center gap-3 text-white">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB] shadow-md flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold tracking-tight text-base whitespace-nowrap">
            Delegacia de Tauá
          </span>
        </div>

        <div className="relative z-10 max-w-xl mt-10 lg:mt-0">
          <p className="text-xs font-semibold tracking-wide text-blue-300 mb-3">
            Controle de Plantões e Folgas Compensatórias
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold text-white leading-tight tracking-tight [text-wrap:balance]">
            Gestão estratégica de escalas, créditos e compensações da equipe.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
            Acompanhamento unificado de plantões noturnos de 12 horas, escalas de 24 horas,
            expediente ordinário e disponibilidade diária de folgas.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4 pt-6 border-t border-white/10">
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
              <div className="w-7 h-7 rounded-lg bg-[#2563EB] text-white flex items-center justify-center mb-2">
                <Moon className="w-4 h-4" />
              </div>
              <p className="text-lg font-bold tabular-nums text-white">+2 dias</p>
              <p className="text-xs text-slate-300 mt-0.5">Plantão noturno 12h</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
              <div className="w-7 h-7 rounded-lg bg-[#CA8A04] text-white flex items-center justify-center mb-2">
                <Sun className="w-4 h-4" />
              </div>
              <p className="text-lg font-bold tabular-nums text-white">+3 dias</p>
              <p className="text-xs text-slate-300 mt-0.5">Plantão escala 24h</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
              <div className="w-7 h-7 rounded-lg bg-[#16A34A] text-white flex items-center justify-center mb-2">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <p className="text-lg font-bold tabular-nums text-white">Máx. 2/dia</p>
              <p className="text-xs text-slate-300 mt-0.5">Folgas simultâneas</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-[#F1F5F9]">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-xl shadow-slate-200/70">
          {pendingProfile ? (
            <div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[#D97706] mb-5">
                <Clock className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Acesso aguardando vinculação
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Sua conta (<span className="font-semibold text-slate-900">{pendingProfile.displayName}</span>)
                foi autenticada, mas ainda não está vinculada a um oficial investigador cadastrado na equipe.
              </p>
              <div className="mt-5 p-4 bg-[#0F1B30] text-slate-200 rounded-xl text-xs">
                <p>
                  Solicite ao <strong className="text-white">Administrador</strong> da unidade que
                  libere o seu acesso na aba de permissões.
                </p>
              </div>

              {errorMsg && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="mt-6 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => void onRefreshAccess()}
                  disabled={loading}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  Verificar vínculo
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#DC2626] text-white text-sm font-semibold rounded-xl hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sair
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Entrar no sistema
              </h2>
              <p className="mt-2 text-sm text-slate-500 leading-relaxed">
                Acesse o painel administrativo ou consulte a escala pública em modo visualizador.
              </p>

              {errorMsg && (
                <div className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 leading-relaxed font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={() => void onGoogleLogin()}
                disabled={loading}
                className="mt-6 w-full inline-flex items-center justify-center gap-3 px-4 py-3 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                {loading ? 'Autenticando...' : 'Entrar com conta Google'}
              </button>

              {onEnterViewerMode && (
                <button
                  type="button"
                  onClick={onEnterViewerMode}
                  className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#142B4A] text-white text-sm font-semibold rounded-xl hover:bg-[#1e3a61] transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Eye className="w-4 h-4 text-blue-300" />
                  Visualizar sem login (somente leitura)
                </button>
              )}

              <div className="mt-8 pt-6 border-t border-slate-200 space-y-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Perfis de acesso configurados</p>
                <div className="space-y-1.5 leading-relaxed">
                  <p>
                    <strong className="text-slate-900">Administrador:</strong> gerencia equipe,
                    plantões, folgas, regras da jornada, relatórios e auditoria.
                  </p>
                  <p>
                    <strong className="text-slate-900">Oficial Investigador:</strong> consulta
                    saldos e histórico individual, programa folgas futuras e acompanha o calendário.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
