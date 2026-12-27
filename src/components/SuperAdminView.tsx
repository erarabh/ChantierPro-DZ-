import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Languages,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  AccountUser,
  CcpPaymentRequest,
  Language,
  PlanDurationDays,
  SubscriptionStatus,
  UserRole,
} from '../types';
import { getTranslations } from '../i18n';
import {
  isClientRole,
  isSubscriptionActivePro,
  SAAS_ADMIN_PAYMENT_CONFIG,
  SUPER_ADMIN_CONTACT,
} from '../services/saas';
import { formatDZD } from '../utils/format';

interface SuperAdminViewProps {
  lang: Language;
  users: AccountUser[];
  ccpPayments: CcpPaymentRequest[];
  currentUserId: string;
  isLoading?: boolean;
  onRefresh: () => Promise<void> | void;
  onToggleLanguage: () => void;
  onReviewPayment: (
    payment: CcpPaymentRequest,
    decision: 'approved' | 'rejected',
    days: PlanDurationDays,
    adminNote?: string
  ) => Promise<void>;
  onActivateUser: (
    userId: string,
    days: PlanDurationDays,
    ccpReference?: string
  ) => Promise<void>;
  onSetPendingUser: (userId: string, ccpReference?: string) => Promise<void>;
  onResetUserToTest: (userId: string) => Promise<void>;
  onSuspendUser: (userId: string) => Promise<void>;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

export const SuperAdminView: React.FC<SuperAdminViewProps> = ({
  lang,
  users,
  ccpPayments,
  currentUserId,
  isLoading = false,
  onRefresh,
  onToggleLanguage,
  onReviewPayment,
  onActivateUser,
  onSetPendingUser,
  onResetUserToTest,
  onSuspendUser,
  onLogout,
  onNotify,
}) => {
  const t = getTranslations(lang);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatus>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const [selectedDaysByUser, setSelectedDaysByUser] = useState<
    Record<string, PlanDurationDays>
  >({});
  const [ccpRefByUser, setCcpRefByUser] = useState<Record<string, string>>({});

  const [selectedDaysByPayment, setSelectedDaysByPayment] = useState<
    Record<string, PlanDurationDays>
  >({});
  const [noteByPayment, setNoteByPayment] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const manageableUsers = useMemo(
    () => users.filter((u) => u.role !== 'super_admin'),
    [users]
  );

  const pendingPayments = useMemo(
    () => ccpPayments.filter((p) => p.status === 'pending'),
    [ccpPayments]
  );

  const kpis = useMemo(() => {
    let pending = 0;
    let activePro = 0;
    let testOrExpired = 0;
    for (const u of manageableUsers) {
      if (u.status === 'pending_verification') pending += 1;
      else if (isSubscriptionActivePro(u)) activePro += 1;
      else testOrExpired += 1;
    }
    return {
      total: manageableUsers.length,
      pending: Math.max(pending, pendingPayments.length),
      activePro,
      testOrExpired,
    };
  }, [manageableUsers, pendingPayments.length]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = search.replace(/\D/g, '');
    const sorted = [...manageableUsers].sort((a, b) => {
      const rank = (u: AccountUser) =>
        u.status === 'pending_verification'
          ? 0
          : u.id === currentUserId
          ? 1
          : 2;
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return sorted.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (roleFilter !== 'all') {
        if (roleFilter === 'artisan' && u.role !== 'artisan') return false;
        if (isClientRole(roleFilter) && !isClientRole(u.role)) return false;
      }
      if (!q) return true;
      const phoneDigits = u.phone.replace(/\D/g, '');
      return (
        u.username.toLowerCase().includes(q) ||
        (u.full_name || u.username).toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && phoneDigits.includes(qDigits)) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.specialtyOrCity.toLowerCase().includes(q) ||
        (u.ccpReference || '').toLowerCase().includes(q)
      );
    });
  }, [manageableUsers, search, statusFilter, roleFilter, currentUserId]);

  const statusColorClass = (status: SubscriptionStatus) => {
    switch (status) {
      case 'active_pro':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'pending_verification':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'expired':
        return 'text-red-700 bg-red-50 border-red-200';
      default:
        return 'text-slate-600 bg-slate-100 border-slate-200';
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t.auth.networkError
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col">
      {/* Top Super Admin Bar */}
      <header className="sticky top-0 z-30 bg-[#1E293B] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate leading-tight">
                {t.admin.dashboardTitle}
              </h1>
              <p className="text-[11px] text-slate-300 truncate leading-tight tabular-nums">
                {SUPER_ADMIN_CONTACT.username} · {SUPER_ADMIN_CONTACT.phone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={isLoading}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              aria-label={t.admin.refreshBtn}
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">{t.admin.refreshBtn}</span>
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Languages className="w-4 h-4 shrink-0" />
              <span>{lang === 'fr' ? 'عربي' : 'FR'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{t.auth.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Proof Reception Info Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#1E293B]">
              {t.admin.proofReceiversTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.admin.dashboardSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>WhatsApp Admin</span>
              </span>
              <p dir="ltr" className="font-mono font-bold text-[#1E293B] mt-1 tabular-nums">
                {SAAS_ADMIN_PAYMENT_CONFIG.adminWhatsapp}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <Mail className="w-3.5 h-3.5 text-[#F97316]" />
                <span>Email Admin</span>
              </span>
              <p dir="ltr" className="font-mono font-bold text-[#1E293B] mt-1 truncate">
                {SAAS_ADMIN_PAYMENT_CONFIG.adminEmail}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <span className="text-slate-500 font-medium block">
                {t.paymentProof.ccpLabel}
              </span>
              <p dir="ltr" className="font-mono font-bold text-[#1E293B] mt-1 tabular-nums">
                {SAAS_ADMIN_PAYMENT_CONFIG.ccp}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <span className="text-slate-500 font-medium block">
                {t.paymentProof.ripLabel}
              </span>
              <p dir="ltr" className="font-mono font-bold text-[#1E293B] mt-1 tabular-nums truncate">
                {SAAS_ADMIN_PAYMENT_CONFIG.ripBaridiMob}
              </p>
            </div>
          </div>
        </section>

        {/* 4 KPI Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-medium">{t.admin.kpiTotal}</p>
            <p className="text-2xl font-extrabold text-[#1E293B] mt-1 tabular-nums">
              {kpis.total}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200 p-4">
            <p className="text-xs text-amber-800 font-semibold flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>{t.admin.kpiPending}</span>
            </p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {kpis.pending}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-emerald-200 p-4">
            <p className="text-xs text-emerald-700 font-semibold">
              {t.admin.kpiActivePro}
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
              {kpis.activePro}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-medium">
              {t.admin.kpiTestOrExpired}
            </p>
            <p className="text-2xl font-extrabold text-slate-700 mt-1 tabular-nums">
              {kpis.testOrExpired}
            </p>
          </div>
        </section>

        {/* CCP Payments Queue (ccp_payments table) */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#1E293B]">
                {t.admin.ccpRequestsTitle}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.admin.ccpRequestsSubtitle}
              </p>
            </div>
            <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
              {pendingPayments.length} {t.admin.pendingBadge}
            </span>
          </div>

          {ccpPayments.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              {isLoading ? t.admin.loadingLabel : t.admin.noCcpRequests}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ccpPayments.map((payment) => {
                const chosenDays: PlanDurationDays =
                  selectedDaysByPayment[payment.id] ?? payment.planDays ?? 30;
                const noteVal =
                  noteByPayment[payment.id] ?? payment.adminNote ?? payment.ccpReference ?? '';
                const isBusyApprove = busyKey === `pay-approve-${payment.id}`;
                const isBusyReject = busyKey === `pay-reject-${payment.id}`;
                const isPending = payment.status === 'pending';

                return (
                  <div
                    key={payment.id}
                    className={`p-4 sm:p-5 space-y-3 ${
                      isPending ? 'bg-amber-50/35' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#1E293B]">
                            {payment.username}
                          </span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {payment.id}
                          </span>
                          <span dir="ltr" className="text-xs font-semibold text-slate-700 tabular-nums">
                            {payment.userPhone}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {t.paymentProof.planDurationLabel(payment.planDays)} ·{' '}
                          <strong className="text-[#1E293B]">
                            {formatDZD(payment.amountDzd, lang)}
                          </strong>
                          {payment.ccpReference ? ` · Réf: ${payment.ccpReference}` : ''} ·{' '}
                          {payment.submittedAt}
                        </p>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold self-start sm:self-center whitespace-nowrap ${
                          payment.status === 'approved'
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : payment.status === 'rejected'
                            ? 'text-red-700 bg-red-50 border-red-200'
                            : 'text-amber-800 bg-amber-50 border-amber-200'
                        }`}
                      >
                        {payment.status === 'approved'
                          ? t.admin.paymentApproved
                          : payment.status === 'rejected'
                          ? t.admin.paymentRejected
                          : t.admin.pendingBadge}
                      </span>
                    </div>

                    {isPending && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center pt-1">
                        <input
                          type="text"
                          dir="ltr"
                          value={noteVal}
                          onChange={(e) =>
                            setNoteByPayment((prev) => ({
                              ...prev,
                              [payment.id]: e.target.value,
                            }))
                          }
                          placeholder={t.admin.ccpRefPlaceholder}
                          className="lg:col-span-5 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[#F97316]"
                        />

                        <select
                          value={String(chosenDays)}
                          onChange={(e) => {
                            const v = e.target.value;
                            const parsed: PlanDurationDays =
                              v === 'unlimited'
                                ? 'unlimited'
                                : (Number(v) as 30 | 90 | 365);
                            setSelectedDaysByPayment((prev) => ({
                              ...prev,
                              [payment.id]: parsed,
                            }));
                          }}
                          className="lg:col-span-3 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-[#F97316]"
                        >
                          <option value="30">
                            {t.paymentProof.planDurationLabel(30)}
                          </option>
                          <option value="90">
                            {t.paymentProof.planDurationLabel(90)}
                          </option>
                          <option value="365">
                            {t.paymentProof.planDurationLabel(365)}
                          </option>
                          <option value="unlimited">
                            {t.paymentProof.planDurationLabel('unlimited')}
                          </option>
                        </select>

                        <div className="lg:col-span-4 flex items-center gap-2 lg:justify-end">
                          <button
                            type="button"
                            disabled={isBusyApprove || isBusyReject}
                            onClick={() =>
                              void runAction(`pay-approve-${payment.id}`, async () => {
                                await onReviewPayment(
                                  payment,
                                  'approved',
                                  chosenDays,
                                  noteVal.trim() || undefined
                                );
                                onNotify(
                                  t.admin.activatedToast(
                                    payment.username,
                                    t.paymentProof.planDurationLabel(chosenDays)
                                  )
                                );
                              })
                            }
                            className="flex-1 lg:flex-initial min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            {isBusyApprove ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{t.admin.approveAndActivateBtn}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusyApprove || isBusyReject}
                            onClick={() =>
                              void runAction(`pay-reject-${payment.id}`, async () => {
                                await onReviewPayment(
                                  payment,
                                  'rejected',
                                  chosenDays,
                                  noteVal.trim() || undefined
                                );
                                onNotify(t.admin.rejectedToast(payment.username));
                              })
                            }
                            className="min-h-[42px] px-3 rounded-xl border border-red-200 bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            {isBusyReject ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{t.admin.rejectBtn}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Search & Filters */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.admin.searchPlaceholder}
              className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#F97316]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | SubscriptionStatus)
            }
            className="w-full min-h-[46px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#F97316]"
          >
            <option value="all">{t.admin.filterAllStatuses}</option>
            <option value="pending_verification">
              {t.saas.statuses.pending_verification}
            </option>
            <option value="active_pro">{t.saas.statuses.active_pro}</option>
            <option value="free_test">{t.saas.statuses.free_test}</option>
            <option value="expired">{t.saas.statuses.expired}</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            className="w-full min-h-[46px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#F97316]"
          >
            <option value="all">{t.admin.filterAllRoles}</option>
            <option value="artisan">{t.saas.roleArtisan}</option>
            <option value="particulier">{t.saas.roleParticulier}</option>
          </select>
        </section>

        {/* Registered Users List */}
        {filteredUsers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            {isLoading ? t.admin.loadingLabel : t.admin.noUsersFound}
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredUsers.map((user) => {
              const selectedDays: PlanDurationDays =
                selectedDaysByUser[user.id] ?? user.planDays ?? 30;
              const refValue = ccpRefByUser[user.id] ?? user.ccpReference ?? '';
              const expiryDisplay =
                user.status === 'active_pro'
                  ? user.planDays === 'unlimited' || !user.expiresAt
                    ? t.admin.unlimitedLabel
                    : user.expiresAt
                  : user.expiresAt || '—';

              const isUserBusy = busyKey?.endsWith(`-${user.id}`) ?? false;

              return (
                <article
                  key={user.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#1E293B]">
                          {user.username}
                        </h3>
                        {user.full_name &&
                          user.full_name.toLowerCase() !== user.username.toLowerCase() && (
                            <span className="text-xs font-medium text-slate-500">
                              ({user.full_name || user.username})
                            </span>
                          )}
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-[#1E293B]">
                          {user.role === 'artisan'
                            ? t.saas.roleArtisan
                            : t.saas.roleParticulier}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="font-mono font-semibold text-slate-500 tabular-nums">
                          {user.id}
                        </span>
                        <span dir="ltr" className="font-semibold text-[#1E293B] tabular-nums">
                          {user.phone}
                        </span>
                        {user.email && (
                          <span dir="ltr" className="truncate">
                            {user.email}
                          </span>
                        )}
                        {user.specialtyOrCity && <span>{user.specialtyOrCity}</span>}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span>
                          {t.admin.expiresLabel} :{' '}
                          <strong className="text-[#1E293B]">{expiryDisplay}</strong>
                        </span>
                        {user.proofSubmittedAt && (
                          <span>
                            {t.admin.proofSubmittedLabel} : {user.proofSubmittedAt}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap self-start ${statusColorClass(
                        user.status
                      )}`}
                    >
                      {t.saas.statuses[user.status]}
                    </span>
                  </div>

                  {/* Admin Controls */}
                  <div className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                    <div className="lg:col-span-4">
                      <input
                        type="text"
                        dir="ltr"
                        value={refValue}
                        onChange={(e) =>
                          setCcpRefByUser((prev) => ({
                            ...prev,
                            [user.id]: e.target.value,
                          }))
                        }
                        placeholder={t.admin.ccpRefPlaceholder}
                        aria-label={t.admin.ccpRefLabel}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#F97316]"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={String(selectedDays)}
                        onChange={(e) => {
                          const v = e.target.value;
                          const parsed: PlanDurationDays =
                            v === 'unlimited'
                              ? 'unlimited'
                              : (Number(v) as 30 | 90 | 365);
                          setSelectedDaysByUser((prev) => ({
                            ...prev,
                            [user.id]: parsed,
                          }));
                        }}
                        aria-label={t.admin.durationLabel}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-[#F97316]"
                      >
                        <option value="30">
                          {t.paymentProof.planDurationLabel(30)}
                        </option>
                        <option value="90">
                          {t.paymentProof.planDurationLabel(90)}
                        </option>
                        <option value="365">
                          {t.paymentProof.planDurationLabel(365)}
                        </option>
                        <option value="unlimited">
                          {t.paymentProof.planDurationLabel('unlimited')}
                        </option>
                      </select>
                    </div>

                    <div className="lg:col-span-6 flex flex-wrap items-center gap-2 lg:justify-end">
                      <button
                        type="button"
                        disabled={isUserBusy}
                        onClick={() =>
                          void runAction(`act-${user.id}`, async () => {
                            await onActivateUser(
                              user.id,
                              selectedDays,
                              refValue.trim() || undefined
                            );
                            onNotify(
                              t.admin.activatedToast(
                                user.username,
                                t.paymentProof.planDurationLabel(selectedDays)
                              )
                            );
                          })
                        }
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.admin.activateProBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUserBusy}
                        onClick={() =>
                          void runAction(`pend-${user.id}`, async () => {
                            await onSetPendingUser(
                              user.id,
                              refValue.trim() || undefined
                            );
                            onNotify(t.admin.pendingToast(user.username));
                          })
                        }
                        className="min-h-[42px] px-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-60 text-amber-900 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.admin.setPendingBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUserBusy}
                        onClick={() =>
                          void runAction(`reset-${user.id}`, async () => {
                            await onResetUserToTest(user.id);
                            onNotify(t.admin.resetToast(user.username));
                          })
                        }
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.admin.resetTestBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUserBusy}
                        onClick={() =>
                          void runAction(`susp-${user.id}`, async () => {
                            await onSuspendUser(user.id);
                            onNotify(t.admin.suspendedToast(user.username));
                          })
                        }
                        className="min-h-[42px] px-3 rounded-xl border border-red-200 hover:bg-red-50 disabled:opacity-60 text-red-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.admin.suspendBtn}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
