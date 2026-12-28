import type { ArtisanProfile, Client, Language, Quote, WhatsAppLang } from '../types';
import {
  AVATAR_MAX_SIZE,
  AVATAR_QUALITY,
  compressImage,
  DEFAULT_MAX_IMAGE_BYTES,
  PORTFOLIO_MAX_SIZE,
  PORTFOLIO_QUALITY,
} from './imageCompression';

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDZD(amount: number, lang: Language = 'fr'): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const formatted = rounded
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return lang === 'ar' ? `${formatted} دج` : `${formatted} DA`;
}

export function calcQuoteTotals(quote: Pick<Quote, 'lines' | 'tvaEnabled' | 'tvaRate'>) {
  const totalHT = quote.lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0
  );
  const tvaAmount = quote.tvaEnabled ? Math.round((totalHT * (quote.tvaRate || 19)) / 100) : 0;
  const totalTTC = Math.round(totalHT + tvaAmount);
  return { totalHT: Math.round(totalHT), tvaAmount, totalTTC };
}

export function formatDate(isoDate: string, lang: Language = 'fr'): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  if (lang === 'ar') {
    return `${y}/${m}/${d}`;
  }
  return `${d}/${m}/${y}`;
}

export function formatTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Converts an Algerian local number (e.g. 0550 74 21 88 or +213 550 74 21 88)
 * to digits compatible with https://wa.me/213...
 */
export function formatPhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('213')) return digits;
  if (digits.startsWith('00213')) return digits.slice(2);
  if (digits.startsWith('0')) return `213${digits.slice(1)}`;
  return `213${digits}`;
}

export function formatPhoneForTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function formatPaymentDetails(profile: ArtisanProfile): string {
  const ccp = profile.ccpRip?.trim();
  if (!ccp) return '';
  const holder = profile.accountHolder?.trim();
  if (holder && holder.toLowerCase() !== profile.businessName.trim().toLowerCase()) {
    return `${ccp} — Titulaire : ${holder}`;
  }
  return ccp;
}

function formatWhatsAppAmountAr(amount: number): string {
  return `\u200E${formatDZD(amount, 'ar')}`;
}

export function buildQuoteWhatsAppMessage(
  quote: Quote,
  client: Client,
  profile: ArtisanProfile,
  msgLang: WhatsAppLang
): string {
  const { totalTTC } = calcQuoteTotals(quote);
  const depositAmount = Math.round(
    (totalTTC * (quote.depositPercent || profile.defaultDepositPercent || 40)) / 100
  );
  const docLabel = quote.invoiceNumber ? quote.invoiceNumber : quote.number;
  const paymentDetails = formatPaymentDetails(profile);
  const fmtAmount = (value: number) =>
    msgLang === 'darija' ? formatWhatsAppAmountAr(value) : formatDZD(value, 'fr');
  const linesSummary = quote.lines
    .slice(0, 6)
    .map(
      (l) =>
        `• ${l.description} (${l.quantity} ${l.unit}) : ${fmtAmount(l.quantity * l.unitPrice)}`
    )
    .join('\n');
  const extraCount =
    quote.lines.length > 6
      ? msgLang === 'darija'
        ? `\n(+${quote.lines.length - 6} بنود أخرى)`
        : `\n(+${quote.lines.length - 6} autres lignes)`
      : '';

  if (msgLang === 'darija') {
    const lines = [
      `السلام عليكم خويا/أختي ${client.name}`,
      `هاو ليك ${quote.invoiceNumber ? 'الفاكتورة' : 'الدوفي'} (${docLabel}) تاع : *${quote.title}*`,
      ``,
      linesSummary + extraCount,
      ``,
      `*المجموع الكلي* : ${formatWhatsAppAmountAr(totalTTC)}`,
      `*العربون المطلوب (${quote.depositPercent}%)* : ${formatWhatsAppAmountAr(depositAmount)}`,
    ];
    if (paymentDetails) {
      lines.push(`*BaridiMob / CCP* : ${paymentDetails}`);
    }
    lines.push(
      ``,
      `إذا انت موافق الرجاء الاتصال بنا للشروع في وضع برنامج شغل`,
      `بارك الله فيك،`,
      `${profile.businessName} — ${profile.phone}`
    );
    return lines.join('\n');
  }

  const lines = [
    `Bonjour ${client.name},`,
    `Voici le récapitulatif de votre ${quote.invoiceNumber ? 'facture' : 'devis'} *${docLabel}* pour : *${quote.title}*.`,
    ``,
    linesSummary + extraCount,
    ``,
    `Total ${quote.tvaEnabled ? 'TTC' : 'net (HT)'} : *${formatDZD(totalTTC, 'fr')}*`,
    `Acompte demandé (${quote.depositPercent}%) : *${formatDZD(depositAmount, 'fr')}*`,
  ];
  if (paymentDetails) {
    lines.push(`Coordonnées BaridiMob/CCP : ${paymentDetails}`);
  }
  lines.push(
    ``,
    `N'hésitez pas à me confirmer votre accord pour planifier l'intervention.`,
    `Cordialement,`,
    `${profile.businessName} — ${profile.phone}`
  );
  return lines.join('\n');
}

export function buildQuoteWhatsAppUrl(
  quote: Quote,
  client: Client,
  profile: ArtisanProfile,
  msgLang: WhatsAppLang
): string {
  const phone = formatPhoneForWhatsApp(client.phone);
  const text = buildQuoteWhatsAppMessage(quote, client, profile, msgLang);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function buildReminderWhatsAppMessage(
  quote: Quote,
  client: Client,
  profile: ArtisanProfile,
  paidAmount: number,
  remainingAmount: number,
  msgLang: WhatsAppLang
): string {
  const { totalTTC } = calcQuoteTotals(quote);
  const docLabel = quote.invoiceNumber || quote.number;
  const paymentDetails = formatPaymentDetails(profile);
  const ccpParen = paymentDetails ? ` (${paymentDetails})` : '';

  if (msgLang === 'darija') {
    return [
      `Salam ${client.name}, nchallah tkoun bikhier. Ntfakkrek برك بخصوص الباقي تاع *${quote.title}* (${docLabel}) :`,
      `• Total : ${formatDZD(totalTTC, 'fr')}`,
      `• Versé : ${formatDZD(paidAmount, 'fr')}`,
      `• *Baqi yetkhalles* : *${formatDZD(remainingAmount, 'fr')}*`,
      ``,
      `Tnejjem tkhalles liquide, b BaridiMob / CCP${ccpParen} wela virement. Kifach ydirlak ? Yaatik saha.`,
      `${profile.businessName} — ${profile.phone}`,
    ].join('\n');
  }

  return [
    `Bonjour ${client.name},`,
    `J'espère que vous allez bien. Je me permets un petit rappel concernant le solde pour *${quote.title}* (${docLabel}) :`,
    `• Montant total : ${formatDZD(totalTTC, 'fr')}`,
    `• Déjà réglé : ${formatDZD(paidAmount, 'fr')}`,
    `• *Reste à régler* : *${formatDZD(remainingAmount, 'fr')}*`,
    ``,
    `Règlement possible en espèces, via BaridiMob/CCP${ccpParen} ou virement. Merci de me tenir informé.`,
    `Cordialement,`,
    `${profile.businessName} — ${profile.phone}`,
  ].join('\n');
}

export function buildReminderWhatsAppUrl(
  quote: Quote,
  client: Client,
  profile: ArtisanProfile,
  paidAmount: number,
  remainingAmount: number,
  msgLang: WhatsAppLang
): string {
  const phone = formatPhoneForWhatsApp(client.phone);
  const text = buildReminderWhatsAppMessage(
    quote,
    client,
    profile,
    paidAmount,
    remainingAmount,
    msgLang
  );
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function nextDocumentNumber(existingNumbers: string[], prefix: 'DEV' | 'FAC'): string {
  const year = new Date().getFullYear();
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let max = 0;
  for (const num of existingNumbers) {
    const match = num.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
}

export {
  AVATAR_MAX_SIZE,
  AVATAR_QUALITY,
  compressImage,
  DEFAULT_MAX_IMAGE_BYTES,
  InvalidImageFileError,
  isValidImageFile,
  PORTFOLIO_MAX_SIZE,
  PORTFOLIO_QUALITY,
} from './imageCompression';

export async function compressImageToDataUrl(
  file: File,
  maxDim = PORTFOLIO_MAX_SIZE,
  quality = PORTFOLIO_QUALITY
): Promise<string> {
  return compressImage(file, maxDim, quality, DEFAULT_MAX_IMAGE_BYTES);
}

export function isQuoteOverdue(quote: Quote, remaining: number): boolean {
  if (remaining <= 0) return false;
  if (quote.status !== 'accepted' && quote.status !== 'invoiced') return false;
  if (!quote.dueDate) return false;
  return quote.dueDate < formatTodayISO();
}

export function daysSince(isoDate?: string): number {
  if (!isoDate) return 0;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - target.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function buildQuoteFollowUpWhatsAppUrl(
  quote: Quote,
  client: Client,
  profile: ArtisanProfile,
  msgLang: WhatsAppLang
): string {
  const { totalTTC } = calcQuoteTotals(quote);
  const phone = formatPhoneForWhatsApp(client.phone);
  const text =
    msgLang === 'darija'
      ? [
          `Salam ${client.name}, nchallah tkoun bikhier.`,
          `Habbit nsaqsik برك إلا شفت الدوفي *${quote.number}* تاع *${quote.title}* (${formatWhatsAppAmountAr(totalTTC)}).`,
          `Ila 3endek ay soual wela habbit nbeddlou haja, rani hna. Yaatik saha.`,
          `${profile.businessName} — ${profile.phone}`,
        ].join('\n')
      : [
          `Bonjour ${client.name},`,
          `J'espère que vous allez bien. Je me permets de revenir vers vous concernant le devis *${quote.number}* pour *${quote.title}* (${formatDZD(totalTTC, 'fr')}).`,
          `Avez-vous eu le temps de le consulter ? Je reste disponible pour toute question ou ajustement.`,
          `Cordialement,`,
          `${profile.businessName} — ${profile.phone}`,
        ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function buildShoppingListWhatsAppUrl(
  siteTitle: string,
  items: Array<{ label: string; quantity: string; checked: boolean }>,
  profile: ArtisanProfile,
  recipientPhone?: string,
  lang: Language = 'fr'
): string {
  const pending = items.filter((i) => !i.checked);
  const listToSend = pending.length > 0 ? pending : items;
  const bullets = listToSend
    .map((item) => `• ${item.label}${item.quantity.trim() ? ` — *${item.quantity.trim()}*` : ''}`)
    .join('\n');

  const text =
    lang === 'ar'
      ? [
          `السلام عليكم، هادي قائمة المواد اللازمة للورشة : *${siteTitle}*`,
          ``,
          bullets,
          ``,
          `بارك الله فيك،`,
          `${profile.businessName} — ${profile.phone}`,
        ].join('\n')
      : [
          `Bonjour, voici la liste des matériaux à acheter pour le chantier *${siteTitle}* :`,
          ``,
          bullets,
          ``,
          `Merci,`,
          `${profile.businessName} — ${profile.phone}`,
        ].join('\n');

  const phone = recipientPhone ? formatPhoneForWhatsApp(recipientPhone) : '';
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}


export function getProfilePhoto(profile: ArtisanProfile): string | undefined {
  return profile.photo || profile.avatarDataUrl || undefined;
}

export function getArtisanInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CP';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

/**
 * Resizes proportionally (longest side max 300px) and compresses to WebP/JPEG (~0.80, <= 130 Ko).
 */
export async function compressSquareAvatarToDataUrl(
  file: File,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES
): Promise<string> {
  return compressImage(file, AVATAR_MAX_SIZE, AVATAR_QUALITY, maxBytes);
}

/**
 * Resizes proportionally (longest side max 1080px) and compresses to WebP/JPEG (~0.78, <= 130 Ko).
 */
export async function compressPortfolioImageToDataUrl(
  file: File,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES
): Promise<string> {
  return compressImage(file, PORTFOLIO_MAX_SIZE, PORTFOLIO_QUALITY, maxBytes);
}

export function buildPortfolioShareMessage(
  profile: ArtisanProfile,
  realizationsCount: number,
  topTitles: string[],
  msgLang: WhatsAppLang
): string {
  const highlights = topTitles
    .slice(0, 4)
    .map((title) => `• ${title}`)
    .join('\n');

  if (msgLang === 'darija') {
    return [
      `Salam alikoum, m3akom *${profile.businessName}* — ${profile.specialty}.`,
      profile.address ? `Mintaqa : ${profile.address}` : '',
      ``,
      `Rani ncharek m3akom ba3d el a3mal li khedemthom (${realizationsCount}) :`,
      highlights,
      ``,
      `Ila 3endkom machrou3 wela khidma, b3athli bark hna wela 3ayetli 3la ${profile.phone} n3melkom devis gratuit.`,
      `Yaatikom saha.`,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  return [
    `Bonjour, je suis *${profile.businessName}*, ${profile.specialty}.`,
    profile.address ? `Zone d'intervention : ${profile.address}` : '',
    ``,
    `Voici quelques-unes de mes réalisations récentes (${realizationsCount} projets) :`,
    highlights,
    ``,
    `Vous trouverez ci-joint ma fiche Profil & Réalisations en PDF. N'hésitez pas à me contacter au ${profile.phone} pour un devis gratuit.`,
    `Cordialement,`,
    `${profile.businessName}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildPortfolioWhatsAppUrl(
  profile: ArtisanProfile,
  realizationsCount: number,
  topTitles: string[],
  msgLang: WhatsAppLang
): string {
  const text = buildPortfolioShareMessage(profile, realizationsCount, topTitles, msgLang);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildDirectQuoteRequestUrl(
  profile: Pick<ArtisanProfile, 'businessName' | 'phone'>,
  msgLang: WhatsAppLang | Language
): string {
  const phone = formatPhoneForWhatsApp(profile.phone);
  const artisanName = profile.businessName.trim() || 'Artisan';
  const text =
    msgLang === 'darija' || msgLang === 'ar'
      ? `السلام عليكم ${artisanName}، شفت معرض أعمالكم في ChantierPro DZ وبغيت نطلب كشف أسعار (devis) بخصوص...`
      : `Bonjour ${artisanName}, j'ai vu votre portfolio ChantierPro DZ et je souhaite demander un devis pour...`;
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildPublicPortfolioLinkMessage(
  publicUrl: string,
  msgLang: WhatsAppLang
): string {
  if (msgLang === 'darija') {
    return `السلام عليكم، هاو ليك معرض أعمالي وبعض الإنجازات الأخيرة تاوعي : ${publicUrl}. مرحبا بكم تتواصلوا معايا لطلب كشف أسعار مجاني !`;
  }
  return `Bonjour, voici mon portfolio et quelques exemples de mes réalisations récentes : ${publicUrl}. N'hésitez pas à me contacter pour un devis gratuit !`;
}

export function buildPublicPortfolioLinkWhatsAppUrl(
  publicUrl: string,
  msgLang: WhatsAppLang
): string {
  const text = buildPublicPortfolioLinkMessage(publicUrl, msgLang);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

