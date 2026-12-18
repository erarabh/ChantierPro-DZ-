import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Crown,
  Download,
  HelpCircle,
  Images,
  Loader2,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { AppState, ArtisanProfile } from '../types';
import { getTranslations } from '../i18n';
import { FREE_QUOTE_LIMIT } from '../data/seed';
import {
  getCurrentAccountUser,
  isSubscriptionActivePro,
} from '../services/saas';
import {
  formatTodayISO,
  getProfilePhoto,
} from '../utils/format';
import {
  AVATAR_MAX_SIZE,
  AVATAR_QUALITY,
  compressImage,
  InvalidImageFileError,
} from '../utils/imageCompression';
import { ArtisanAvatar } from './ArtisanAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  state: AppState;
  onSaveProfile: (profile: ArtisanProfile) => void;
  onUpdateProfilePatch: (patch: Partial<ArtisanProfile>) => void;
  onImportState: (next: AppState) => void;
  onResetDemo: () => void;
  onResetAllBlank: () => void;
  onResetTrial: () => void;
  onOpenGuide: () => void;
  onOpenPortfolio: () => void;
  onOpenUpgrade: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  state,
  onSaveProfile,
  onUpdateProfilePatch,
  onImportState,
  onResetDemo,
  onResetAllBlank,
  onResetTrial,
  onOpenGuide,
  onOpenPortfolio,
  onOpenUpgrade,
  onLogout,
  onNotify,
  onClose,
}) => {
  const t = getTranslations(state.language);
  const currentUser = getCurrentAccountUser(state);
  const isProActive = isSubscriptionActivePro(currentUser);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const businessNameInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmResetAllOpen, setConfirmResetAllOpen] = useState(false);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(
    () => Boolean(state.isBlankMode && !state.profile.businessName.trim())
  );

  const [businessName, setBusinessName] = useState(state.profile.businessName);
  const [specialty, setSpecialty] = useState(state.profile.specialty);
  const [phone, setPhone] = useState(state.profile.phone);
  const [address, setAddress] = useState(state.profile.address);
  const [nif, setNif] = useState(state.profile.nif || '');
  const [nis, setNis] = useState(state.profile.nis || '');
  const [ccpRip, setCcpRip] = useState(state.profile.ccpRip || '');
  const [accountHolder, setAccountHolder] = useState(state.profile.accountHolder || '');
  const [photo, setPhoto] = useState<string | undefined>(() =>
    getProfilePhoto(state.profile)
  );
  const [showAvatarOnPdf, setShowAvatarOnPdf] = useState(
    state.profile.showAvatarOnPdf !== false
  );
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [defaultDepositPercent, setDefaultDepositPercent] = useState(
    state.profile.defaultDepositPercent
  );

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarLoading(true);
    try {
      const compressed = await compressImage(
        file,
        AVATAR_MAX_SIZE,
        AVATAR_QUALITY
      );
      setPhoto(compressed);
      setShowAvatarOnPdf(true);
      onUpdateProfilePatch({
        photo: compressed,
        avatarDataUrl: compressed,
        showAvatarOnPdf: true,
      });
      onNotify(t.settings.avatarSuccess);
    } catch (err) {
      onNotify(
        err instanceof InvalidImageFileError
          ? t.settings.notAnImageError
          : t.settings.avatarError
      );
    } finally {
      setAvatarLoading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = () => {
    setPhoto(undefined);
    onUpdateProfilePatch({
      photo: undefined,
      avatarDataUrl: undefined,
    });
    onNotify(t.settings.avatarRemoved);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    onSaveProfile({
      businessName: businessName.trim(),
      specialty: specialty.trim(),
      phone: phone.trim(),
      address: address.trim(),
      nif: nif.trim() || undefined,
      nis: nis.trim() || undefined,
      ccpRip: ccpRip.trim() || undefined,
      accountHolder: accountHolder.trim() || undefined,
      photo: photo || undefined,
      avatarDataUrl: photo || undefined,
      showAvatarOnPdf,
      defaultDepositPercent: Math.min(100, Math.max(0, Number(defaultDepositPercent) || 0)),
    });
    onNotify(t.settings.saveSuccess);
    onClose();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chantierpro-dz-backup-${formatTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(t.settings.exportSuccess);
  };

  const handleConfirmResetAll = () => {
    onResetAllBlank();
    setBusinessName('');
    setSpecialty('');
    setPhone('');
    setAddress('');
    setNif('');
    setNis('');
    setCcpRip('');
    setAccountHolder('');
    setPhoto(undefined);
    setShowAvatarOnPdf(true);
    setDefaultDepositPercent(40);
    setConfirmResetAllOpen(false);
    setConfirmReset(false);
    setShowWelcomeBanner(true);
    window.setTimeout(() => {
      scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      businessNameInputRef.current?.focus();
    }, 60);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppState>;
        if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.quotes)) {
          onNotify(t.settings.importError);
          return;
        }
        const importedProfile = (parsed.profile || {}) as Partial<ArtisanProfile>;
        const importedPhoto =
          importedProfile.photo || importedProfile.avatarDataUrl || undefined;
        onImportState({
          isAuthenticated: state.isAuthenticated,
          activeSpace: state.activeSpace,
          userRole: state.userRole,
          currentUserId: state.currentUserId,
          saasUsers: state.saasUsers,
          profile: {
            businessName: importedProfile.businessName ?? '',
            specialty: importedProfile.specialty ?? '',
            phone: importedProfile.phone ?? '',
            address: importedProfile.address ?? '',
            nif: importedProfile.nif || undefined,
            nis: importedProfile.nis || undefined,
            ccpRip: importedProfile.ccpRip || undefined,
            accountHolder: importedProfile.accountHolder || undefined,
            photo: importedPhoto,
            avatarDataUrl: importedPhoto,
            showAvatarOnPdf: importedProfile.showAvatarOnPdf !== false,
            defaultDepositPercent:
              typeof importedProfile.defaultDepositPercent === 'number'
                ? importedProfile.defaultDepositPercent
                : 40,
          },
          clients: parsed.clients,
          quotes: parsed.quotes,
          sites: Array.isArray(parsed.sites)
            ? parsed.sites.map((s) => ({
                ...s,
                expenses: Array.isArray(s.expenses) ? s.expenses : [],
                shoppingList: Array.isArray(s.shoppingList) ? s.shoppingList : [],
                photos: Array.isArray(s.photos) ? s.photos : [],
              }))
            : [],
          payments: Array.isArray(parsed.payments) ? parsed.payments : [],
          catalog:
            Array.isArray(parsed.catalog) && parsed.catalog.length > 0
              ? parsed.catalog
              : state.catalog,
          portfolio: Array.isArray(parsed.portfolio)
            ? parsed.portfolio
            : state.portfolio,
          userQuotesCreated:
            typeof parsed.userQuotesCreated === 'number' && parsed.userQuotesCreated >= 0
              ? Math.floor(parsed.userQuotesCreated)
              : state.userQuotesCreated,
          isBlankMode: Boolean(parsed.isBlankMode),
          language: parsed.language === 'ar' ? 'ar' : 'fr',
          whatsappLang: parsed.whatsappLang === 'darija' ? 'darija' : 'fr',
        });
        onNotify(t.settings.importSuccess);
        onClose();
      } catch {
        onNotify(t.settings.importError);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 className="text-lg font-bold text-[#1E293B]">{t.settings.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div ref={scrollBodyRef} className="p-5 overflow-y-auto space-y-6 flex-1">
          {showWelcomeBanner && (
            <div className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-3 text-xs sm:text-sm font-medium text-[#9A3412] leading-relaxed">
              {t.settings.newArtisanWelcome}
            </div>
          )}

          {/* Active Account Summary & Clean Logout */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1E293B] flex items-center gap-1.5">
                <User className="w-4 h-4 text-[#F97316] shrink-0" />
                <span className="truncate">@{currentUser.username}</span>
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 truncate" dir="ltr">
                {currentUser.phone} · {currentUser.id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#1E293B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{t.auth.switchAccount}</span>
            </button>
          </div>

          {/* Artisan profile form */}
          <form id="settings-profile-form" onSubmit={handleSave} className="space-y-3.5">
            <h3 className="text-sm font-bold text-[#1E293B]">
              {t.settings.profileSection}
            </h3>

            {/* Avatar / Logo Upload (circular preview + initials fallback + immediate save) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-3.5">
                <ArtisanAvatar
                  photo={photo}
                  name={
                    businessName ||
                    state.profile.businessName ||
                    t.settings.newArtisanDisplayName
                  }
                  sizeClass="w-16 h-16"
                  textClass="text-lg"
                  className="border-2 border-white shadow-sm"
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <p className="text-xs font-bold text-[#1E293B]">
                      {t.settings.avatarLabel}
                    </p>
                    <p className="text-[11px] text-slate-500">{t.settings.avatarHint}</p>
                  </div>

                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarLoading}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#1E293B] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {avatarLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {avatarLoading
                          ? t.common.optimizingPhoto
                          : t.settings.uploadAvatar}
                      </span>
                    </button>

                    {photo && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        disabled={avatarLoading}
                        className="min-h-[38px] px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 disabled:opacity-50 text-red-600 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.settings.removeAvatar}</span>
                      </button>
                    )}
                  </div>
                  {avatarLoading && (
                    <p
                      role="status"
                      aria-live="polite"
                      className="text-[11px] font-medium text-[#C2410C] flex items-center gap-1.5"
                    >
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      <span>{t.common.optimizingPhoto}</span>
                    </p>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200/80 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAvatarOnPdf}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShowAvatarOnPdf(checked);
                    onUpdateProfilePatch({ showAvatarOnPdf: checked });
                  }}
                  className="w-4 h-4 accent-[#F97316] rounded cursor-pointer"
                />
                <span>{t.settings.showAvatarOnPdf}</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.settings.businessName} *
              </label>
              <input
                ref={businessNameInputRef}
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ex : Mohamed Benali"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.settings.specialty}
              </label>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Ex : Plombier Chauffagiste"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.settings.phone}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.settings.defaultDeposit}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={defaultDepositPercent}
                  onChange={(e) => setDefaultDepositPercent(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.settings.address}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.settings.nif}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={nif}
                  onChange={(e) => setNif(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.settings.nis}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={nis}
                  onChange={(e) => setNis(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.settings.ccpRip}
              </label>
              <input
                type="text"
                dir="ltr"
                value={ccpRip}
                onChange={(e) => setCcpRip(e.target.value)}
                placeholder={t.settings.ccpRipPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.settings.accountHolder} ({t.common.optional})
              </label>
              <input
                type="text"
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder={t.settings.accountHolderPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>
          </form>

          {/* Backup & Data */}
          <div className="pt-5 border-t border-slate-100 space-y-2.5">
            <h3 className="text-sm font-bold text-[#1E293B]">
              {t.settings.dataSection}
            </h3>

            <button
              type="button"
              onClick={handleExportJson}
              className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.settings.exportJson}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{t.settings.importJson}</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{t.settings.resetDemo}</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-xs text-slate-700 leading-relaxed">
                  {t.settings.resetConfirm}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 min-h-[40px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemo();
                      onNotify(t.settings.resetSuccess);
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="flex-1 min-h-[40px] rounded-lg bg-[#1E293B] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.common.confirm}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setConfirmResetAllOpen(true)}
              className="w-full min-h-[48px] px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="text-center leading-snug">{t.settings.resetAllButton}</span>
            </button>
          </div>

          {/* Guide & Pro / Trial section */}
          <div className="pt-5 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span className="font-bold text-sm text-[#1E293B]">
                {isProActive ? t.saas.statuses.active_pro : t.trial.badge}
              </span>
              <span>
                {isProActive
                  ? currentUser.expiresAt
                    ? t.saas.proActiveUntil(currentUser.expiresAt)
                    : t.saas.proActiveLifetime
                  : t.trial.counterLabel(
                      Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT),
                      FREE_QUOTE_LIMIT
                    )}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUpgrade();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Crown className="w-4 h-4 text-[#F97316] shrink-0" />
              <span>{t.trial.upgradeCta}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPortfolio();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-[#C2410C] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Images className="w-4 h-4 shrink-0" />
              <span>{t.settings.openPortfolio}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGuide();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#F97316] shrink-0" />
              <span>{t.settings.openGuide}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#F97316] shrink-0" />
              <span>{t.auth.logout}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onResetTrial();
                onNotify(t.settings.resetTrialSuccess);
              }}
              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-[#1E293B] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {t.settings.resetTrial}
            </button>
          </div>

          {/* PWA Install section */}
          <div className="pt-5 border-t border-slate-100 space-y-2.5">
            <h3 className="text-sm font-bold text-[#1E293B]">
              {t.settings.appSection}
            </h3>
            <PWAInstallButton lang={state.language} variant="panel" />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            form="settings-profile-form"
            className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
          >
            {t.common.save}
          </button>
        </div>
      </div>

      {/* Mandatory confirmation modal for Mode Nouvel Artisan full wipe */}
      {confirmResetAllOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1E293B]">
                  {t.settings.resetAllModalTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {t.settings.resetAllModalWarning}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2">
              <p className="text-xs text-amber-900 leading-relaxed">
                {t.settings.resetAllExportTip}
              </p>
              <button
                type="button"
                onClick={handleExportJson}
                className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-amber-300 hover:bg-amber-100/60 text-[#1E293B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{t.settings.exportJson}</span>
              </button>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmResetAllOpen(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAll}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.settings.resetAllConfirmCta}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
