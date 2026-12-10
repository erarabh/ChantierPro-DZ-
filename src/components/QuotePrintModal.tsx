import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Info, Loader2, Printer, X } from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type { ArtisanProfile, Client, Language, Quote } from '../types';
import { getTranslations } from '../i18n';
import { calcQuoteTotals, formatDate, formatDZD, getProfilePhoto } from '../utils/format';
import { ArtisanAvatar } from './ArtisanAvatar';

interface QuotePrintModalProps {
  quote: Quote;
  client: Client | undefined;
  profile: ArtisanProfile;
  lang: Language;
  onToggleAvatarOnPdf?: (show: boolean) => void;
  onClose: () => void;
}

function sanitizeFileSegment(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export const QuotePrintModal: React.FC<QuotePrintModalProps> = ({
  quote,
  client,
  profile,
  lang,
  onToggleAvatarOnPdf,
  onClose,
}) => {
  const t = getTranslations(lang);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [printHint, setPrintHint] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const [showLogoLocal, setShowLogoLocal] = useState(profile.showAvatarOnPdf !== false);

  const profilePhoto = getProfilePhoto(profile);
  const showLogo = Boolean(profilePhoto) && showLogoLocal;

  const { totalHT, tvaAmount, totalTTC } = calcQuoteTotals(quote);
  const isInvoice = Boolean(quote.invoiceNumber);
  const docTitle = isInvoice ? t.quotes.invoiceLabel : t.quotes.quoteLabel;
  const docNumber = quote.invoiceNumber || quote.number;
  const depositAmount = Math.round(
    (totalTTC * (quote.depositPercent || profile.defaultDepositPercent || 40)) / 100
  );

  const buildPdfFilename = () => {
    const typePrefix = isInvoice ? 'Facture' : 'Devis';
    const numPart = sanitizeFileSegment(docNumber);
    const clientPart = client?.name ? `_${sanitizeFileSegment(client.name)}` : '';
    return `${typePrefix}_${numPart}${clientPart}.pdf`;
  };

  const handleDownloadPdf = async () => {
    const sourceEl = sheetRef.current;
    if (!sourceEl || isGenerating) return;

    setIsGenerating(true);
    setPdfError(false);

    try {
      // Wait for web fonts (FR / Arabic) so shaping is crisp in the PDF
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      // Render using a fixed A4 width clone (794px = 210mm @ 96dpi) so mobile
      // viewports still export a clean, full-width A4 layout.
      const canvas = await html2canvas(sourceEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 900,
        onclone: (clonedDoc) => {
          const clonedSheet = clonedDoc.getElementById('printable-invoice');
          if (clonedSheet) {
            clonedSheet.style.width = '794px';
            clonedSheet.style.maxWidth = '794px';
            clonedSheet.style.minHeight = '1122px';
            clonedSheet.style.padding = '44px';
            clonedSheet.style.borderRadius = '0';
            clonedSheet.style.boxShadow = 'none';
            clonedSheet.style.margin = '0';
          }
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth(); // 210mm
      const pageHeight = pdf.internal.pageSize.getHeight(); // 297mm
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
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

      const filename = buildPdfFilename();
      const blob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 15000);
    } catch {
      setPdfError(true);
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = () => {
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const startedAt = Date.now();
    try {
      window.print();
      const elapsed = Date.now() - startedAt;
      // In sandboxed preview iframes, window.print() is silently blocked and returns immediately
      if (inIframe && elapsed < 150) {
        setPrintHint(true);
      }
    } catch {
      setPrintHint(true);
    }
  };

  return createPortal(
    <div className="print-only-container fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm overflow-y-auto p-0 sm:p-6 flex flex-col items-center">
      {/* Toolbar hidden on print */}
      <div className="no-print sticky top-0 z-10 w-full max-w-[820px] bg-[#1E293B] text-white px-3.5 sm:px-4 py-3 sm:rounded-t-2xl space-y-2.5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold truncate">
            {docTitle} {docNumber}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGenerating}
              className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-70 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isGenerating ? t.common.generatingPdf : t.common.downloadPdf}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              aria-label={t.common.printBtn}
              title={t.common.printBtn}
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.common.printBtn}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {profilePhoto && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showLogoLocal}
              onChange={(e) => {
                const next = e.target.checked;
                setShowLogoLocal(next);
                onToggleAvatarOnPdf?.(next);
              }}
              className="w-4 h-4 accent-[#F97316] rounded cursor-pointer"
            />
            <span>{t.quotes.includePhotoOnPdf}</span>
          </label>
        )}

        {printHint && (
          <div className="flex items-start justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs text-slate-100 leading-relaxed">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>{t.common.printIframeHint}</span>
            </div>
            <button
              type="button"
              onClick={() => setPrintHint(false)}
              className="text-slate-300 hover:text-white shrink-0 p-0.5 cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {pdfError && (
          <div className="rounded-xl bg-red-600/90 px-3 py-2 text-xs text-white font-medium">
            {t.common.pdfError}
          </div>
        )}
      </div>

      {/* A4 Sheet (#printable-invoice) */}
      <div
        id="printable-invoice"
        ref={sheetRef}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="w-full max-w-[820px] bg-white sm:rounded-b-2xl shadow-2xl p-6 sm:p-12 text-[#0F172A] min-h-[90vh] sm:min-h-[1060px] flex flex-col justify-between"
      >
        <div className="space-y-8">
          {/* Header: Artisan info + Doc number */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2 border-[#1E293B]">
            <div className="flex items-start gap-4">
              {showLogo && (
                <ArtisanAvatar
                  photo={profilePhoto}
                  name={profile.businessName}
                  sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                  textClass="text-lg"
                  className="border border-slate-200"
                />
              )}
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#1E293B]">
                  {profile.businessName}
                </h1>
                <p className="text-sm font-semibold text-[#F97316] mt-0.5">
                  {profile.specialty}
                </p>
                <div className="mt-3 space-y-0.5 text-xs text-slate-600">
                  {profile.address && <p>{profile.address}</p>}
                  <p className="tabular-nums" dir="ltr">
                    {profile.phone}
                  </p>
                  {(profile.nif || profile.nis) && (
                    <p className="pt-1 text-slate-500 tabular-nums">
                      {profile.nif && <span>NIF : {profile.nif}</span>}
                      {profile.nif && profile.nis && <span className="mx-2">·</span>}
                      {profile.nis && <span>NIS : {profile.nis}</span>}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="sm:text-end">
              <p className="text-xs font-semibold text-slate-500">
                {docTitle}
              </p>
              <p className="text-2xl font-extrabold text-[#1E293B] tabular-nums mt-0.5">
                {docNumber}
              </p>
              {isInvoice && (
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {t.quotes.quoteLabel} : {quote.number}
                </p>
              )}
              <p className="text-xs text-slate-600 mt-2 tabular-nums">
                {t.common.date} : {formatDate(quote.createdAt, lang)}
              </p>
              {quote.dueDate && (
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {t.quotes.dueDate} : {formatDate(quote.dueDate, lang)}
                </p>
              )}
            </div>
          </div>

          {/* Client + Object */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
              <p className="text-xs font-semibold text-slate-500">{t.common.client}</p>
              <p className="text-base font-bold text-[#1E293B] mt-1">
                {client?.name || '—'}
              </p>
              {client?.phone && (
                <p className="text-xs text-slate-600 mt-1 tabular-nums" dir="ltr">
                  {client.phone}
                </p>
              )}
              {client?.city && (
                <p className="text-xs text-slate-600 mt-0.5">{client.city}</p>
              )}
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
              <p className="text-xs font-semibold text-slate-500">
                {t.quotes.quoteTitle}
              </p>
              <p className="text-base font-bold text-[#1E293B] mt-1">{quote.title}</p>
              {quote.depositPercent > 0 && (
                <p className="text-xs text-slate-600 mt-2 tabular-nums">
                  {t.quotes.depositAmount} ({quote.depositPercent}%) :{' '}
                  <strong className="text-[#1E293B]">
                    {formatDZD(depositAmount, lang)}
                  </strong>
                </p>
              )}
            </div>
          </div>

          {/* Work lines table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#1E293B] text-white text-xs">
                  <th className="text-start py-3 px-3 font-semibold w-10">#</th>
                  <th className="text-start py-3 px-3 font-semibold">
                    {t.quotes.description}
                  </th>
                  <th className="text-end py-3 px-3 font-semibold whitespace-nowrap">
                    {t.quotes.qty}
                  </th>
                  <th className="text-center py-3 px-3 font-semibold whitespace-nowrap">
                    {t.quotes.unit}
                  </th>
                  <th className="text-end py-3 px-3 font-semibold whitespace-nowrap">
                    {t.quotes.unitPrice}
                  </th>
                  <th className="text-end py-3 px-3 font-semibold whitespace-nowrap">
                    {t.quotes.lineTotal}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {quote.lines.map((line, idx) => (
                  <tr key={line.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                    <td className="py-3 px-3 text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {line.description}
                    </td>
                    <td className="py-3 px-3 text-end tabular-nums text-slate-700">
                      {line.quantity}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {t.quotes.units[line.unit]}
                    </td>
                    <td className="py-3 px-3 text-end tabular-nums text-slate-700 whitespace-nowrap">
                      {formatDZD(line.unitPrice, lang)}
                    </td>
                    <td className="py-3 px-3 text-end tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatDZD(line.quantity * line.unitPrice, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals block */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-2">
            <div className="text-xs text-slate-600 space-y-1.5 max-w-md">
              {!quote.tvaEnabled && (
                <p className="font-medium text-slate-700">{t.quotes.vatExemptNote}</p>
              )}
              {quote.notes && (
                <p className="leading-relaxed whitespace-pre-line">{quote.notes}</p>
              )}
            </div>

            <div className="w-full sm:w-72 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 flex justify-between text-sm bg-slate-50 border-b border-slate-200">
                <span className="text-slate-600">{t.quotes.totalHT}</span>
                <span className="font-semibold tabular-nums">
                  {formatDZD(totalHT, lang)}
                </span>
              </div>
              {quote.tvaEnabled && (
                <div className="px-4 py-2.5 flex justify-between text-sm border-b border-slate-200">
                  <span className="text-slate-600">{t.quotes.tva}</span>
                  <span className="font-semibold tabular-nums">
                    {formatDZD(tvaAmount, lang)}
                  </span>
                </div>
              )}
              <div className="px-4 py-3 flex justify-between text-base font-extrabold bg-[#1E293B] text-white">
                <span>{quote.tvaEnabled ? t.quotes.totalTTC : t.quotes.totalNet}</span>
                <span className="tabular-nums">{formatDZD(totalTTC, lang)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Signature footer */}
        <div className="grid grid-cols-2 gap-8 pt-12 mt-12 border-t border-slate-200 text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-800">{t.quotes.signatureClient}</p>
            <div className="h-20 mt-2 border-b border-dashed border-slate-300" />
          </div>
          <div className="text-end">
            <p className="font-semibold text-slate-800">{t.quotes.signatureArtisan}</p>
            <div className="h-20 mt-2 border-b border-dashed border-slate-300" />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
