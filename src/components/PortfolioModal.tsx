import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  HardHat,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type {
  AppState,
  CatalogCategory,
  PortfolioItem,
  PortfolioStage,
  WhatsAppLang,
} from '../types';
import { getTranslations } from '../i18n';
import { FREE_PORTFOLIO_LIMIT } from '../data/seed';
import {
  buildDirectQuoteRequestUrl,
  buildPortfolioShareMessage,
  buildPortfolioWhatsAppUrl,
  compressPortfolioImageToDataUrl,
  formatTodayISO,
  generateId,
} from '../utils/format';

interface PortfolioModalProps {
  state: AppState;
  initialTab?: 'gallery' | 'pro_card';
  prefillFromSite?: {
    siteId: string;
    title: string;
    category: CatalogCategory;
    description: string;
    imageUrl?: string;
    stage?: PortfolioStage;
  } | null;
  onAddPortfolioItem: (item: PortfolioItem) => boolean;
  onDeletePortfolioItem: (itemId: string) => void;
  onQuotaExceeded: () => void;
  onChangeWhatsappLang: (lang: WhatsAppLang) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const CATEGORIES: CatalogCategory[] = [
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
];

const STAGES: PortfolioStage[] = ['finished', 'before', 'after'];

function sanitizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
}

export const PortfolioModal: React.FC<PortfolioModalProps> = ({
  state,
  initialTab = 'gallery',
  prefillFromSite,
  onAddPortfolioItem,
  onDeletePortfolioItem,
  onQuotaExceeded,
  onChangeWhatsappLang,
  onNotify,
  onClose,
}) => {
  const t = getTranslations(state.language);
  const [activeTab, setActiveTab] = useState<'gallery' | 'pro_card'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CatalogCategory>('all');
  const [addOpen, setAddOpen] = useState(Boolean(prefillFromSite));

  // Add form state
  const [title, setTitle] = useState(prefillFromSite?.title || '');
  const [category, setCategory] = useState<CatalogCategory>(
    prefillFromSite?.category || 'plumbing'
  );
  const [stage, setStage] = useState<PortfolioStage>(
    prefillFromSite?.stage || 'finished'
  );
  const [description, setDescription] = useState(prefillFromSite?.description || '');
  const [imageUrl, setImageUrl] = useState(prefillFromSite?.imageUrl || '');
  const [isCompressing, setIsCompressing] = useState(false);

  // Share / PDF state
  const proCardRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const userCreatedCount = useMemo(
    () => state.portfolio.filter((p) => !p.isDemo).length,
    [state.portfolio]
  );

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return state.portfolio;
    return state.portfolio.filter((p) => p.category === categoryFilter);
  }, [state.portfolio, categoryFilter]);

  const handleOpenAdd = () => {
    if (userCreatedCount >= FREE_PORTFOLIO_LIMIT) {
      onQuotaExceeded();
      return;
    }
    setTitle('');
    setCategory('plumbing');
    setStage('finished');
    setDescription('');
    setImageUrl('');
    setAddOpen(true);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    try {
      const compressed = await compressPortfolioImageToDataUrl(file);
      setImageUrl(compressed);
    } catch {
      onNotify(t.settings.avatarError);
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl) return;
    const item: PortfolioItem = {
      id: generateId('port'),
      title: title.trim(),
      category,
      stage,
      description: description.trim(),
      imageUrl,
      createdAt: formatTodayISO(),
      isDemo: false,
      sourceSiteId: prefillFromSite?.siteId,
    };
    const ok = onAddPortfolioItem(item);
    if (ok) {
      setAddOpen(false);
    }
  };

  const shareText = useMemo(
    () =>
      buildPortfolioShareMessage(
        state.profile,
        state.portfolio.length,
        state.portfolio.map((p) => p.title),
        state.whatsappLang
      ),
    [state.profile, state.portfolio, state.whatsappLang]
  );

  const shareWaUrl = useMemo(
    () =>
      buildPortfolioWhatsAppUrl(
        state.profile,
        state.portfolio.length,
        state.portfolio.map((p) => p.title),
        state.whatsappLang
      ),
    [state.profile, state.portfolio, state.whatsappLang]
  );

  const directQuoteUrl = useMemo(
    () => buildDirectQuoteRequestUrl(state.profile, state.whatsappLang),
    [state.profile, state.whatsappLang]
  );

  const handleCopyShareMessage = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        throw new Error('no clipboard');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedMsg(true);
    onNotify(t.portfolio.copiedMsg);
    window.setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleDownloadProCardPdf = async () => {
    const el = proCardRef.current;
    if (!el || isExportingPdf) return;
    setIsExportingPdf(true);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 900,
        onclone: (clonedDoc) => {
          const card = clonedDoc.getElementById('printable-portfolio-card');
          if (card) {
            card.style.width = '794px';
            card.style.maxWidth = '794px';
            card.style.padding = '36px';
            card.style.border = 'none';
            card.style.borderRadius = '0';
            card.style.boxShadow = 'none';
          }
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      const imgHeight = (canvas.height * pageWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pageHeight;

      while (heightLeft > 1) {
        position -= pageHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pageWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pageHeight;
      }

      const filename = `Carte_Pro_Portfolio_${sanitizeName(state.profile.businessName) || 'Artisan'}.pdf`;
      const blob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
    } catch {
      onNotify(t.common.pdfError);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl max-h-[94vh] flex flex-col bg-[#F8FAFC] rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="bg-white px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#1E293B] truncate">
              {t.portfolio.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {t.portfolio.limitBanner(
                Math.min(userCreatedCount, FREE_PORTFOLIO_LIMIT),
                FREE_PORTFOLIO_LIMIT
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeTab === 'gallery' && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{t.portfolio.addButton}</span>
                <span className="sm:hidden">{t.common.add}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] min-w-[42px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs: Galerie vs Ma Carte Pro */}
        <div className="bg-white px-5 py-2.5 border-b border-slate-200 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('gallery')}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'gallery'
                  ? 'bg-white text-[#1E293B] shadow-sm'
                  : 'text-slate-600 hover:text-[#1E293B]'
              }`}
            >
              {t.portfolio.galleryTab} ({state.portfolio.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pro_card')}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'pro_card'
                  ? 'bg-white text-[#1E293B] shadow-sm'
                  : 'text-slate-600 hover:text-[#1E293B]'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{t.portfolio.proCardTab}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'gallery' ? (
            <>
              {/* Category filters */}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  {t.common.all} ({state.portfolio.length})
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-white text-[#1E293B] shadow-sm'
                        : 'text-slate-600 hover:text-[#1E293B]'
                    }`}
                  >
                    {t.quotes.categories[cat]}
                  </button>
                ))}
              </div>

              {/* Grid of realizations */}
              {filteredItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  {t.portfolio.empty}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredItems.map((item) => (
                    <article
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onClick={() => setLightboxUrl(item.imageUrl)}
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5 flex items-center justify-between text-xs text-white font-medium">
                          <span>
                            {t.portfolio.stages[item.stage]}
                            {item.isDemo ? ` · ${t.portfolio.demoTag}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 rounded-lg bg-black/30 hover:bg-red-600 text-white cursor-pointer transition-colors"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="p-4 space-y-1.5 flex-1">
                        <p className="text-xs text-slate-500 font-medium">
                          {t.quotes.categories[item.category]}
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-[#1E293B] leading-snug">
                          {item.title}
                        </h3>
                        {item.description && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Tab 2: Ma Carte Pro / Portfolio (Shareable + PDF export) */
            <div className="space-y-5">
              {/* Printable / PDF Card */}
              <div
                id="printable-portfolio-card"
                ref={proCardRef}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
              >
                {/* Artisan Header Banner */}
                <div className="bg-[#1E293B] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {state.profile.avatarDataUrl ? (
                      <img
                        src={state.profile.avatarDataUrl}
                        alt={state.profile.businessName}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#F97316] shrink-0 bg-white"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F97316] text-white flex items-center justify-center shrink-0">
                        <HardHat className="w-8 h-8" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                        {state.profile.businessName}
                      </h3>
                      <p className="text-sm font-semibold text-[#F97316] truncate">
                        {state.profile.specialty}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                        {state.profile.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>{state.profile.address}</span>
                          </span>
                        )}
                        {state.profile.phone && (
                          <span className="inline-flex items-center gap-1 tabular-nums" dir="ltr">
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <span>{state.profile.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Realizations Grid inside Pro Card */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#1E293B]">
                      {t.portfolio.title} ({state.portfolio.length})
                    </h4>
                  </div>

                  {state.portfolio.length === 0 ? (
                    <p className="text-sm text-slate-400">{t.portfolio.empty}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {state.portfolio.slice(0, 8).map((item) => (
                        <div
                          key={`card_${item.id}`}
                          className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/50"
                        >
                          <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {t.quotes.categories[item.category]} · {t.portfolio.stages[item.stage]}
                            </p>
                            <p className="text-sm font-bold text-[#1E293B] leading-snug">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="text-xs text-slate-600 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Direct client CTA on card */}
              <a
                href={directQuoteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{t.portfolio.requestQuoteWa}</span>
              </a>

              {/* Share Pro Card & Portfolio on WhatsApp block */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#1E293B]">
                    {t.portfolio.shareSectionTitle}
                  </h4>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => onChangeWhatsappLang('fr')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        state.whatsappLang === 'fr'
                          ? 'bg-white text-[#1E293B] shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {t.common.french}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeWhatsappLang('darija')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        state.whatsappLang === 'darija'
                          ? 'bg-white text-[#1E293B] shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {t.common.darija}
                    </button>
                  </div>
                </div>

                <pre
                  dir="ltr"
                  className="whitespace-pre-wrap font-sans text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed"
                >
                  {shareText}
                </pre>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadProCardPdf}
                    disabled={isExportingPdf}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-70 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Download className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isExportingPdf
                        ? t.common.generatingPdf
                        : t.portfolio.downloadPdfCard}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyShareMessage}
                      className="min-h-[46px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedMsg ? (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {copiedMsg ? t.portfolio.copiedMsg : t.portfolio.copyMsg}
                      </span>
                    </button>
                    <a
                      href={shareWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[46px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{t.portfolio.shareWhatsAppMsg}</span>
                    </a>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    {t.portfolio.pdfHint}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Portfolio Item Sub-modal */}
      {addOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveItem}
            className="w-full sm:max-w-md max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#1E293B]">
                {t.portfolio.addButton}
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
              {/* Photo upload */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.portfolio.fieldPhoto} *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
                {imageUrl ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={imageUrl}
                      alt={title || 'Aperçu'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2.5 end-2.5 min-h-[36px] px-3 rounded-lg bg-slate-900/80 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{t.settings.changeAvatar}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isCompressing}
                    className="w-full min-h-[112px] rounded-xl border-2 border-dashed border-slate-300 hover:border-[#F97316] bg-slate-50 text-slate-600 flex flex-col items-center justify-center gap-2 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {isCompressing ? (
                      <Loader2 className="w-6 h-6 animate-spin text-[#F97316]" />
                    ) : (
                      <Camera className="w-6 h-6 text-[#F97316]" />
                    )}
                    <span>{t.portfolio.pickPhoto}</span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portfolio.fieldTitle} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.portfolio.fieldTitlePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portfolio.fieldCategory}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CatalogCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.quotes.categories[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portfolio.fieldStage}
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as PortfolioStage)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {t.portfolio.stages[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portfolio.fieldDescription} ({t.common.optional})
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.portfolio.fieldDescPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={!title.trim() || !imageUrl || isCompressing}
                className="flex-1 min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm delete realization */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <p className="text-sm text-slate-700">{t.portfolio.deleteConfirm}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePortfolioItem(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={lightboxUrl}
            alt="Réalisation"
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
