import type { ArtisanProfile, Client, Language, Quote, WhatsAppLang } from '../types';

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
  const linesSummary = quote.lines
    .slice(0, 6)
    .map(
      (l) =>
        `• ${l.description} (${l.quantity} ${l.unit}) : ${formatDZD(l.quantity * l.unitPrice, 'fr')}`
    )
    .join('\n');
  const extraCount = quote.lines.length > 6 ? `\n(+${quote.lines.length - 6} autres lignes)` : '';

  if (msgLang === 'darija') {
    const lines = [
      `السلام عليكم خويا/أختي ${client.name}`,
      `هاو ليك ${quote.invoiceNumber ? 'الفاكتورة' : 'الدوفي'} (${docLabel}) تاع : *${quote.title}*`,
      ``,
      linesSummary + extraCount,
      ``,
      `*المجموع الكلي* : ${formatDZD(totalTTC, 'fr')}`,
      `*العربون المطلوب (${quote.depositPercent}%)* : ${formatDZD(depositAmount, 'fr')}`,
    ];
    if (paymentDetails) {
      lines.push(`*BaridiMob / CCP* : ${paymentDetails}`);
    }
    lines.push(
      ``,
      `إلا عجبك الحال قول لي باش نبرمجوا وقت البداية إن شاء الله.`,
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

export async function compressImageToDataUrl(file: File, maxDim = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image invalide.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponible.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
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
          `Habbit nsaqsik برك إلا شفت الدوفي *${quote.number}* تاع *${quote.title}* (${formatDZD(totalTTC, 'fr')}).`,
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

function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image invalide.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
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
 * Center-crops to a square (max 200x200px) and compresses to lightweight JPEG (~0.75).
 */
export async function compressSquareAvatarToDataUrl(
  file: File,
  maxBytes = 145 * 1024
): Promise<string> {
  const img = await loadImageFromFile(file);
  const side = Math.min(img.width, img.height);
  const sx = Math.floor((img.width - side) / 2);
  const sy = Math.floor((img.height - side) / 2);

  for (const dim of [200, 160]) {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible.');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, dim, dim);

    for (const quality of [0.75, 0.62, 0.48]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlByteSize(url) <= maxBytes) {
        return url;
      }
    }
  }
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 160;
  fallbackCanvas.height = 160;
  const ctx = fallbackCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible.');
  ctx.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
  return fallbackCanvas.toDataURL('image/jpeg', 0.45);
}

/**
 * Resizes proportionally and compresses under maxBytes (default < 250 Ko).
 */
export async function compressPortfolioImageToDataUrl(
  file: File,
  maxBytes = 240 * 1024
): Promise<string> {
  const img = await loadImageFromFile(file);

  for (const maxDim of [960, 760, 600]) {
    let width = img.width;
    let height = img.height;
    if (width > height && width > maxDim) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else if (height > maxDim) {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible.');
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.8, 0.68, 0.54, 0.42]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlByteSize(url) <= maxBytes) {
        return url;
      }
    }
  }
  return compressImageToDataUrl(file, 520, 0.45);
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

