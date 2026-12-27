import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Eye,
  EyeOff,
  HardHat,
  Languages,
  Loader2,
  Lock,
  LogIn,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AccountUser, Language, UserRole } from '../types';
import { getTranslations } from '../i18n';
import {
  buildSupabaseDebugError,
  clearLastSupabaseError,
  getSupabaseRuntimeInfo,
  isSupabaseConfigured,
  type SupabaseDebugError,
} from '../lib/supabase';
import { SupabaseErrorDebug } from './SupabaseErrorDebug';
import {
  normalizeDbUserRole,
  normalizePhoneDigits,
  SUPER_ADMIN_CONTACT,
} from '../services/saas';
import {
  AuthServiceError,
  claimInitialSuperAdmin,
  hasExistingSuperAdmin,
  loginWithSupabase,
  registerWithSupabase,
} from '../services/supabaseService';

interface AuthScreenProps {
  lang: Language;
  onToggleLanguage: () => void;
  onAuthenticated: (user: AccountUser) => Promise<void> | void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  onToggleLanguage,
  onAuthenticated,
}) => {
  const t = getTranslations(lang);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [role, setRole] = useState<UserRole>('artisan');
  const [specialty, setSpecialty] = useState('');
  const [city, setCity] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorDebug, setErrorDebug] = useState<SupabaseDebugError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One-time bootstrap panel — strictly hidden whenever a super_admin row already exists
  const [superAdminExists, setSuperAdminExists] = useState(true);
  const [adminSetupNeeded, setAdminSetupNeeded] = useState(false);
  const [adminSetupPassword, setAdminSetupPassword] = useState('');

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    hasExistingSuperAdmin()
      .then((exists) => {
        if (!cancelled) {
          setSuperAdminExists(exists);
          if (exists) {
            setAdminSetupNeeded(false);
          }
        }
      })
      .catch(() => {
        // Keep setup hidden on network/RLS errors
        if (!cancelled) {
          setSuperAdminExists(true);
          setAdminSetupNeeded(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDebug(null);
    clearLastSupabaseError();

    if (!isSupabaseConfigured) {
      const dbg = buildSupabaseDebugError(
        new Error('VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY manquante / invalide.')
      );
      setErrorDebug(dbg);
      setError(t.auth.supabaseMissingDesc);
      return;
    }

    const trimmedUser = username.trim();
    const digitsPhone = normalizePhoneDigits(phone);

    if (!trimmedUser || !digitsPhone || !password) {
      setError(t.auth.requiredFields);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await loginWithSupabase(trimmedUser, phone, password);
        await onAuthenticated(user);
      } else {
        const normalizedRole = normalizeDbUserRole(role);
        const user = await registerWithSupabase({
          username: trimmedUser,
          phone: phone.trim(),
          password,
          role: normalizedRole,
          fullName: trimmedUser,
          specialty: normalizedRole === 'artisan' ? specialty.trim() : undefined,
          city: city.trim() || undefined,
        });
        await onAuthenticated(user);
      }
    } catch (err) {
      if (err instanceof AuthServiceError) {
        if (err.code === 'setup_needed') {
          if (!superAdminExists) {
            setAdminSetupNeeded(true);
            setAdminSetupPassword(password);
            setError(null);
            setErrorDebug(null);
          } else {
            setAdminSetupNeeded(false);
            setError(t.auth.invalidCredentials);
          }
        } else if (err.code === 'not_configured') {
          setErrorDebug(buildSupabaseDebugError(err));
          setError(t.auth.supabaseMissingDesc);
        } else if (err.code === 'invalid_credentials') {
          setError(t.auth.invalidCredentials);
        } else if (err.code === 'duplicate') {
          setError(t.auth.duplicateUser);
        } else {
          setErrorDebug(buildSupabaseDebugError(err));
          setError(err.message || t.auth.networkError);
        }
      } else {
        setErrorDebug(buildSupabaseDebugError(err));
        setError(t.auth.networkError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDebug(null);
    clearLastSupabaseError();
    if (!adminSetupPassword || adminSetupPassword.length < 6) {
      setError(t.auth.adminSetupMinLength);
      return;
    }
    setSubmitting(true);
    try {
      const adminUser = await claimInitialSuperAdmin(adminSetupPassword);
      setAdminSetupNeeded(false);
      await onAuthenticated(adminUser);
    } catch (err) {
      setErrorDebug(buildSupabaseDebugError(err));
      setError(
        err instanceof AuthServiceError
          ? err.message
          : t.auth.networkError
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col justify-between">
      {/* Top quiet header */}
      <header className="bg-[#1E293B] text-white px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
            <HardHat className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-extrabold tracking-tight truncate leading-tight">
              ChantierPro DZ
            </p>
            <p className="text-[11px] text-slate-300 truncate leading-tight">
              {t.auth.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleLanguage}
          className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Languages className="w-4 h-4 shrink-0" />
          <span>{lang === 'fr' ? 'العربية' : 'Français'}</span>
        </button>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-md space-y-4">
          {!isSupabaseConfigured && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <p className="text-xs sm:text-sm font-bold text-amber-900">
                  {t.auth.supabaseMissingTitle}
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  {t.auth.supabaseMissingDesc}
                </p>
                <p dir="ltr" className="text-[11px] font-mono text-amber-900 break-all pt-1">
                  VITE_SUPABASE_URL :{' '}
                  {getSupabaseRuntimeInfo().defined
                    ? `OK (${getSupabaseRuntimeInfo().url})`
                    : 'NON DÉFINIE'}
                </p>
              </div>
            </div>
          )}

          {adminSetupNeeded ? (
            <form
              onSubmit={handleBootstrapAdmin}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-base font-bold text-[#1E293B]">
                    {t.auth.adminSetupTitle}
                  </h1>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {t.auth.adminSetupDesc(
                      SUPER_ADMIN_CONTACT.username,
                      SUPER_ADMIN_CONTACT.phone
                    )}
                  </p>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  <div>{error}</div>
                  <SupabaseErrorDebug debug={errorDebug} />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.passwordLabel} *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={adminSetupPassword}
                  onChange={(e) => setAdminSetupPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdminSetupNeeded(false);
                    setError(null);
                    setErrorDebug(null);
                  }}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t.auth.adminSetupSubmit}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Mode Tabs */}
              <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70 p-1.5 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#1E293B] shadow-xs border border-slate-200/80'
                      : 'text-slate-500 hover:text-[#1E293B]'
                  }`}
                >
                  <LogIn className="w-4 h-4 text-[#F97316]" />
                  <span>{t.auth.loginTab}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#1E293B] shadow-xs border border-slate-200/80'
                      : 'text-slate-500 hover:text-[#1E293B]'
                  }`}
                >
                  <UserPlus className="w-4 h-4 text-[#F97316]" />
                  <span>{t.auth.registerTab}</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
                {error && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    <div>{error}</div>
                    <SupabaseErrorDebug debug={errorDebug} />
                  </div>
                )}

                {/* Role choice on Registration */}
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      {t.auth.roleChoiceLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setRole('artisan')}
                        className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                          role === 'artisan'
                            ? 'border-[#F97316] bg-orange-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-[#1E293B]">
                          <Briefcase className="w-4 h-4 text-[#F97316] shrink-0" />
                          <span>{t.saas.roleArtisan}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          {t.auth.roleArtisanDesc}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRole('particulier')}
                        className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                          role === 'particulier'
                            ? 'border-[#F97316] bg-orange-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-[#1E293B]">
                          <UserCheck className="w-4 h-4 text-[#F97316] shrink-0" />
                          <span>{t.saas.roleParticulierLong}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          {t.auth.roleClientDesc}
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                {/* Identifiant */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.auth.usernameLabel} *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t.auth.usernamePlaceholder}
                      className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    />
                  </div>
                </div>

                {/* Numéro de téléphone */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.auth.phoneLabel} *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.auth.phonePlaceholder}
                      className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    />
                  </div>
                </div>

                {/* Mot de passe */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.auth.passwordLabel} *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={
                        mode === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.auth.passwordPlaceholder}
                      className="w-full min-h-[46px] ps-10 pe-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute top-1/2 -translate-y-1/2 end-2 min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer"
                      aria-label={showPassword ? 'Masquer' : 'Afficher'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Extra Registration fields */}
                {mode === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {role === 'artisan' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t.auth.specialtyLabel}
                        </label>
                        <input
                          type="text"
                          value={specialty}
                          onChange={(e) => setSpecialty(e.target.value)}
                          placeholder={t.auth.specialtyPlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                        />
                      </div>
                    )}
                    <div className={role === 'particulier' ? 'sm:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t.auth.cityLabel}
                      </label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder={t.auth.cityPlaceholder}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isSupabaseConfigured}
                  className="w-full min-h-[50px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : mode === 'login' ? (
                    <LogIn className="w-4 h-4 shrink-0" />
                  ) : (
                    <UserPlus className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {mode === 'login' ? t.auth.loginSubmit : t.auth.registerSubmit}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
