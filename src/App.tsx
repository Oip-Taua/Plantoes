import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  CalendarDays,
  CalendarOff,
  Check,
  Clock3,
  Copy,
  Eye,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  subscribeAuditLogs,
  subscribeCalendarEvents,
  subscribeDailySlots,
  subscribeOfficers,
  subscribeShifts,
  subscribeTimeOffs,
  subscribeUsersAndInvites,
  subscribeWorkRules,
  syncUserSession,
} from './services/firestoreService';
import {
  DEFAULT_WORK_RULES,
  type AuditLog,
  type CalendarEvent,
  type DailyTimeOffSlot,
  type Officer,
  type Shift,
  type TimeOff,
  type UserProfile,
  type WorkRules,
} from './types/domain';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { OfficersView } from './components/OfficersView';
import { ShiftsView } from './components/ShiftsView';
import { TimeOffsView } from './components/TimeOffsView';
import { CalendarView } from './components/CalendarView';
import { OfficerHistoryView } from './components/OfficerHistoryView';
import { ReportsView } from './components/ReportsView';
import { AdminSettingsView } from './components/AdminSettingsView';

type AppTab =
  | 'dashboard'
  | 'calendar'
  | 'shifts'
  | 'timeoffs'
  | 'officers'
  | 'history'
  | 'reports'
  | 'admin';

function getInitialViewerMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  return (
    params.get('modo') === 'visualizador' ||
    params.get('visualizador') === '1' ||
    hash === 'visualizador' ||
    path === 'visualizador'
  );
}

function MainApp() {
  const [isViewerMode, setIsViewerMode] = useState<boolean>(getInitialViewerMode);
  const [copiedViewerLink, setCopiedViewerLink] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedHistoryOfficerId, setSelectedHistoryOfficerId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live Firestore State
  const [workRules, setWorkRules] = useState<WorkRules>({
    ...DEFAULT_WORK_RULES,
    updatedByUid: '',
    updatedByName: 'Sistema',
  });
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [timeOffs, setTimeOffs] = useState<TimeOff[]>([]);
  const [dailySlots, setDailySlots] = useState<Record<string, DailyTimeOffSlot>>({});
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }
      setAuthLoading(true);
      setAuthError(null);
      try {
        const profile = await syncUserSession(user);
        setUserProfile(profile);
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Não foi possível validar o perfil de acesso.'
        );
      } finally {
        setAuthLoading(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const isAuthorized = Boolean(
    !isViewerMode &&
      firebaseUser &&
      userProfile &&
      (userProfile.role === 'admin' || userProfile.role === 'user')
  );
  const isAdmin = !isViewerMode && userProfile?.role === 'admin';

  useEffect(() => {
    if (isViewerMode) {
      const unsubs = [
        subscribeWorkRules(setWorkRules),
        subscribeOfficers(setOfficers),
        subscribeDailySlots(setDailySlots),
        subscribeCalendarEvents(setCalendarEvents),
      ];
      return () => {
        for (const u of unsubs) u();
      };
    }

    if (!authReady || !firebaseUser || !userProfile || !isAuthorized) return;

    const unsubs = [
      subscribeWorkRules(setWorkRules),
      subscribeOfficers(setOfficers),
      subscribeShifts(isAdmin, firebaseUser.uid, userProfile.officerId, setShifts),
      subscribeTimeOffs(isAdmin, firebaseUser.uid, userProfile.officerId, setTimeOffs),
      subscribeDailySlots(setDailySlots),
      subscribeCalendarEvents(setCalendarEvents),
    ];

    if (isAdmin) {
      unsubs.push(subscribeAuditLogs(setAuditLogs));
      unsubs.push(subscribeUsersAndInvites(setUsers, () => {}));
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [isViewerMode, authReady, firebaseUser, userProfile, isAuthorized, isAdmin]);

  const viewerShifts = useMemo<Shift[]>(() => {
    if (!isViewerMode) return shifts;
    return calendarEvents
      .filter((ev) => ev.type === '12h' || ev.type === '24h')
      .map((ev) => ({
        id: ev.sourceId || ev.id,
        officerId: ev.officerId,
        officerName: ev.officerName,
        officerBadge: '',
        linkedUid: ev.linkedUid,
        date: ev.date,
        modality: ev.type as '12h' | '24h',
        startTime: ev.startTime,
        endTime: ev.endTime,
        credits: ev.creditsOrDays,
        notes: '',
        duplicateKey: '',
        recordedByUid: '',
        recordedByName: '',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [isViewerMode, shifts, calendarEvents]);

  const viewerTimeOffs = useMemo<TimeOff[]>(() => {
    if (!isViewerMode) return timeOffs;
    const grouped: Record<string, CalendarEvent[]> = {};
    for (const ev of calendarEvents) {
      if (ev.type !== 'folga') continue;
      const key = ev.sourceId || ev.id;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(ev);
    }
    return Object.entries(grouped)
      .map(([sourceId, items]) => {
        const sortedDates = items.map((i) => i.date).sort();
        const first = items[0];
        return {
          id: sourceId,
          officerId: first.officerId,
          officerName: first.officerName,
          officerBadge: '',
          linkedUid: first.linkedUid,
          startDate: sortedDates[0],
          daysCount: sortedDates.length,
          dates: sortedDates,
          reason: '',
          originShiftIds: [],
          originSummary: '',
          adminOverrideNegative: false,
          recordedByUid: '',
          recordedByName: '',
        } satisfies TimeOff;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [isViewerMode, timeOffs, calendarEvents]);

  const myOfficer = useMemo(() => {
    if (!userProfile) return null;
    if (userProfile.officerId) {
      const byId = officers.find((o) => o.id === userProfile.officerId);
      if (byId) return byId;
    }
    if (firebaseUser) {
      return officers.find((o) => o.linkedUid === firebaseUser.uid) || null;
    }
    return null;
  }, [officers, userProfile, firebaseUser]);

  async function handleGoogleLogin() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Falha ao autenticar com o Google.'
      );
      setAuthLoading(false);
    }
  }

  async function handleRefreshAccess() {
    if (!firebaseUser) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const profile = await syncUserSession(firebaseUser);
      setUserProfile(profile);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro ao verificar vínculo.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveTab('dashboard');
    setSelectedHistoryOfficerId('');
  }

  function openOfficerHistory(officerId: string) {
    setSelectedHistoryOfficerId(officerId);
    setActiveTab('history');
    setMobileMenuOpen(false);
  }

  function enterViewerMode() {
    const basePath = window.location.pathname || '/';
    window.history.replaceState({}, '', `${basePath}#visualizador`);
    setIsViewerMode(true);
    setActiveTab('dashboard');
    setSelectedHistoryOfficerId('');
  }

  function exitViewerMode() {
    const basePath = window.location.pathname || '/';
    window.history.replaceState({}, '', basePath);
    setIsViewerMode(false);
    setActiveTab('dashboard');
    setSelectedHistoryOfficerId('');
  }

  async function handleCopyViewerLink() {
    const basePath = window.location.pathname || '/';
    const url = `${window.location.origin}${basePath}#visualizador`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedViewerLink(true);
      setTimeout(() => setCopiedViewerLink(false), 2500);
    } catch {
      // Fallback: ignore if clipboard is blocked
    }
  }

  if (!isViewerMode && !authReady) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Carregando sistema...</p>
        </div>
      </div>
    );
  }

  if (!isViewerMode && (!firebaseUser || !userProfile || userProfile.role === 'pending')) {
    return (
      <LoginScreen
        onGoogleLogin={handleGoogleLogin}
        loading={authLoading}
        errorMsg={authError}
        pendingProfile={firebaseUser && userProfile?.role === 'pending' ? userProfile : null}
        onRefreshAccess={handleRefreshAccess}
        onSignOut={handleSignOut}
        onEnterViewerMode={enterViewerMode}
      />
    );
  }

  const actor = {
    uid: firebaseUser?.uid || '',
    name: userProfile?.displayName || 'Visualizador',
  };

  const navItems: {
    id: AppTab;
    label: string;
    icon: typeof LayoutDashboard;
    accentColor: string;
    adminOnly?: boolean;
    viewerAllowed?: boolean;
  }[] = [
    {
      id: 'dashboard',
      label: isAdmin || isViewerMode ? 'Painel Geral' : 'Meu Painel',
      icon: LayoutDashboard,
      accentColor: 'text-blue-300',
      viewerAllowed: true,
    },
    {
      id: 'calendar',
      label: 'Calendário',
      icon: CalendarDays,
      accentColor: 'text-violet-300',
      viewerAllowed: true,
    },
    {
      id: 'shifts',
      label: 'Plantões',
      icon: Clock3,
      accentColor: 'text-blue-300',
      adminOnly: true,
    },
    {
      id: 'timeoffs',
      label: isAdmin ? 'Folgas' : 'Minhas Folgas',
      icon: CalendarOff,
      accentColor: 'text-emerald-300',
    },
    {
      id: 'officers',
      label: 'Oficiais Investigadores',
      icon: Users,
      accentColor: 'text-amber-300',
      adminOnly: true,
    },
    {
      id: 'history',
      label: isAdmin || isViewerMode ? 'Histórico Individual' : 'Meu Histórico',
      icon: History,
      accentColor: 'text-violet-300',
      viewerAllowed: true,
    },
    {
      id: 'reports',
      label: 'Relatórios',
      icon: BarChart3,
      accentColor: 'text-emerald-300',
      adminOnly: true,
    },
    {
      id: 'admin',
      label: 'Administração',
      icon: Settings,
      accentColor: 'text-slate-300',
      adminOnly: true,
    },
  ];

  const visibleNavItems = isViewerMode
    ? navItems.filter((item) => item.viewerAllowed)
    : navItems.filter((item) => !item.adminOnly || isAdmin);
  const currentTab: AppTab = visibleNavItems.some((i) => i.id === activeTab)
    ? activeTab
    : visibleNavItems[0].id;
  const activeNavItem = visibleNavItems.find((i) => i.id === currentTab) || visibleNavItems[0];

  const effectiveHistoryOfficerId =
    selectedHistoryOfficerId || myOfficer?.id || officers[0]?.id || '';

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F1B30] text-white border-r border-slate-800/90 shadow-xl">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Shield className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm text-white tracking-tight whitespace-nowrap truncate">
            Plantões & Folgas
          </span>
        </div>

        <nav aria-label="Menu principal" className="flex-1 p-3.5 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'history' && !isAdmin && !isViewerMode && myOfficer) {
                    setSelectedHistoryOfficerId(myOfficer.id);
                  }
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.accentColor}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleCopyViewerLink()}
              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors border ${
                copiedViewerLink
                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                  : 'bg-[#142B4A] border-slate-700 text-slate-100 hover:bg-[#1e3c66]'
              }`}
              title="Copiar link público somente leitura sem login"
            >
              {copiedViewerLink ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Link copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0 text-blue-300" />
                  <span>Link visualizador</span>
                </>
              )}
            </button>
          )}

          <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            {isViewerMode ? (
              <>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    Modo Visualizador
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    Somente leitura · Sem edição
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exitViewerMode}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Acessar com login
                </button>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {userProfile?.displayName}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {isAdmin ? 'Administrador' : 'Oficial Investigador'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair da conta
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0F1B30] text-white h-full flex flex-col border-r border-slate-800 z-10 shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <span className="font-semibold text-sm text-white">Plantões & Folgas</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'history' && !isAdmin && !isViewerMode && myOfficer) {
                        setSelectedHistoryOfficerId(myOfficer.id);
                      }
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : item.accentColor}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void handleCopyViewerLink()}
                  className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors border ${
                    copiedViewerLink
                      ? 'bg-[#16A34A] border-[#16A34A] text-white'
                      : 'bg-[#142B4A] border-slate-700 text-slate-100 hover:bg-[#1e3c66]'
                  }`}
                >
                  {copiedViewerLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Link copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0 text-blue-300" />
                      <span>Link visualizador</span>
                    </>
                  )}
                </button>
              )}
              {isViewerMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    exitViewerMode();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Acessar com login
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair da conta
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
          <div className="h-16 px-4 sm:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-1 text-white bg-[#142B4A] hover:bg-[#1e3c66] rounded-lg cursor-pointer transition-colors"
                aria-label="Abrir menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
                <span className="font-semibold text-slate-900">Delegacia de Tauá</span>
                <span className="text-slate-300">/</span>
                <span className="font-semibold text-[#2563EB] truncate">{activeNavItem.label}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span className="hidden md:inline whitespace-nowrap tabular-nums">
                12h: <strong className="font-semibold text-[#2563EB]">+{workRules.shift12hCredits}d</strong>
                {' · '}
                24h: <strong className="font-semibold text-[#CA8A04]">+{workRules.shift24hCredits}d</strong>
                {' · '}
                Folgas: <strong className="font-semibold text-[#16A34A]">máx. {workRules.maxTimeOffPerDay}/dia</strong>
              </span>

              {isViewerMode && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-medium whitespace-nowrap shadow-xs">
                  <Eye className="w-3.5 h-3.5 text-blue-300" />
                  Modo visualizador
                </span>
              )}
            </div>
          </div>

          <nav
            aria-label="Navegação superior"
            className="lg:hidden border-t border-slate-200 bg-slate-50 px-4 py-2 flex items-center gap-2 overflow-x-auto"
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={`top_${item.id}`}
                  type="button"
                  onClick={() => {
                    if (item.id === 'history' && !isAdmin && !isViewerMode && myOfficer) {
                      setSelectedHistoryOfficerId(myOfficer.id);
                    }
                    setActiveTab(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#142B4A] text-white border-[#142B4A] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {currentTab === 'dashboard' && (
            <DashboardView
              isAdmin={isAdmin}
              readOnly={isViewerMode}
              officers={officers}
              myOfficer={myOfficer}
              shifts={viewerShifts}
              timeOffs={viewerTimeOffs}
              dailySlots={dailySlots}
              workRules={workRules}
              onOpenOfficerHistory={openOfficerHistory}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {currentTab === 'calendar' && (
            <CalendarView
              events={calendarEvents}
              dailySlots={dailySlots}
              officers={officers}
              workRules={workRules}
            />
          )}

          {currentTab === 'shifts' && isAdmin && (
            <ShiftsView
              officers={officers}
              shifts={shifts}
              workRules={workRules}
              actor={actor}
            />
          )}

          {currentTab === 'timeoffs' && !isViewerMode && (
            <TimeOffsView
              isAdmin={isAdmin}
              myOfficer={myOfficer}
              officers={officers}
              shifts={shifts}
              timeOffs={timeOffs}
              dailySlots={dailySlots}
              workRules={workRules}
              actor={actor}
            />
          )}

          {currentTab === 'officers' && isAdmin && (
            <OfficersView
              officers={officers}
              actor={actor}
              onOpenOfficerHistory={openOfficerHistory}
            />
          )}

          {currentTab === 'history' && (
            <OfficerHistoryView
              isAdmin={isAdmin}
              canSelectAnyOfficer={isViewerMode}
              officers={isAdmin || isViewerMode ? officers : myOfficer ? [myOfficer] : []}
              selectedOfficerId={effectiveHistoryOfficerId}
              onSelectOfficer={setSelectedHistoryOfficerId}
              shifts={viewerShifts}
              timeOffs={viewerTimeOffs}
              onBack={() => setActiveTab('dashboard')}
            />
          )}

          {currentTab === 'reports' && isAdmin && (
            <ReportsView officers={officers} shifts={shifts} timeOffs={timeOffs} />
          )}

          {currentTab === 'admin' && isAdmin && (
            <AdminSettingsView
              workRules={workRules}
              users={users}
              officers={officers}
              auditLogs={auditLogs}
              actor={actor}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
