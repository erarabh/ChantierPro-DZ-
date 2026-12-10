import React, { useState } from 'react';
import {
  Briefcase,
  Eye,
  EyeOff,
  HardHat,
  Languages,
  Lock,
  LogIn,
  Phone,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AccountUser, Language, UserRole } from '../types';
import { getTranslations } from '../i18n';
import {
  generateSaasUserId,
  isSuperAdminCredentials,
  normalizePhoneDigits,
  SUPER_ADMIN_CREDENTIALS,
} from '../services/saas';
import { formatTodayISO } from '../utils/format';

interface AuthScreenProps {
  lang: Language;
  users: AccountUser[];
  onToggleLanguage: () => void;
  onLoginSuperAdmin: () => void;
  onLoginUser: (user: AccountUser) => void;
  onRegisterUser: (newUser: AccountUser) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  users,
  onToggleLanguage,
  onLoginSuperAdmin,
  onLoginUser,
  onRegisterUser,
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

  const demoArtisan =
    users.find((u) => u.role === 'artisan') || null;
  const demoClient =
    users.find((u) => u.role === 'particulier') || null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    const digitsPhone = normalizePhoneDigits(phone);

    if (!trimmedUser || !digitsPhone || !password) {
      setError(t.auth.requiredFields);
      return;
    }

    if (mode === 'login') {
      // Exact Super Admin credentials check
      if (isSuperAdminCredentials(trimmedUser, phone, password)) {
        onLoginSuperAdmin();
        return;
      }

      const matched = users.find(
        (u) =>
          u.username.trim().toLowerCase() === trimmedUser.toLowerCase() &&
          normalizePhoneDigits(u.phone) === digitsPhone &&
          u.password === password
      );

      if (!matched) {
        setError(t.auth.invalidCredentials);
        return;
      }

      onLoginUser(matched);
      return;
    }

    // Registration validation
    const collidesWithAdmin =
      trimmedUser.toLowerCase() === SUPER_ADMIN_CREDENTIALS.username.toLowerCase() ||
      digitsPhone === SUPER_ADMIN_CREDENTIALS.phone;
    const collidesWithExisting = users.some(
      (u) =>
        u.username.trim().toLowerCase() === trimmedUser.toLowerCase() ||
        normalizePhoneDigits(u.phone) === digitsPhone
    );

    if (collidesWithAdmin || collidesWithExisting) {
      setError(t.auth.duplicateUser);
      return;
    }

    const cleanSpecialty = role === 'artisan' ? specialty.trim() : '';
    const cleanCity = city.trim();
    const newUser: AccountUser = {
      id: generateSaasUserId(),
      username: trimmedUser,
      password,
      role,
      name: trimmedUser,
      specialty: cleanSpecialty || undefined,
      city: cleanCity || undefined,
      specialtyOrCity:
        [cleanSpecialty, cleanCity].filter(Boolean).join(' · ') || '',
      phone: phone.trim(),
      status: 'free_test',
      createdAt: formatTodayISO(),
    };

    onRegisterUser(newUser);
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
        <div className="w-full max-w-md space-y-5">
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
                  {error}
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
                className="w-full min-h-[50px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {mode === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>{t.auth.loginSubmit}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>{t.auth.registerSubmit}</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Quick test switch for Artisan & Client demo accounts */}
          {(demoArtisan || demoClient) && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-bold text-slate-500 text-center">
                {t.auth.quickTestTitle}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoArtisan && (
                  <button
                    type="button"
                    onClick={() => onLoginUser(demoArtisan)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#1E293B] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate">{t.auth.quickArtisanBtn}</span>
                  </button>
                )}
                {demoClient && (
                  <button
                    type="button"
                    onClick={() => onLoginUser(demoClient)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#1E293B] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">{t.auth.quickClientBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
