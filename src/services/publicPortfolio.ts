import type {
  ArtisanProfile,
  CatalogCategory,
  PortfolioItem,
  PortfolioStage,
  PublicPortfolioData,
  PublicPortfolioItem,
} from '../types';
import { loadAppState } from '../data/seed';
import { getProfilePhoto } from '../utils/format';

interface CompactPayloadV1 {
  v: 1;
  n: string; // businessName
  s: string; // specialty
  ph: string; // phone
  a: string; // address / city
  items: Array<{
    i: string; // id
    t: string; // title
    c: CatalogCategory; // category
    st: PortfolioStage; // stage
    d: string; // description
    u?: string; // external or bundled image URL (never raw huge base64)
  }>;
}

const VALID_CATEGORIES = new Set<CatalogCategory>([
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
]);

const VALID_STAGES = new Set<PortfolioStage>(['finished', 'before', 'after']);

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4;
  if (pad === 2) base64 += '==';
  else if (pad === 3) base64 += '=';
  else if (pad === 1) throw new Error('Invalid base64url length');

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Only include non-data URLs (or bundled/cloud HTTPS URLs) in the share link payload
 * so the WhatsApp URL stays compact, clickable, and reliable across mobile browsers.
 */
function isShareableUrlImage(imageUrl: string | undefined): boolean {
  if (!imageUrl) return false;
  const trimmed = imageUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

export function encodePublicPortfolioPayload(
  profile: ArtisanProfile,
  items: PortfolioItem[]
): string {
  const compact: CompactPayloadV1 = {
    v: 1,
    n: profile.businessName.trim(),
    s: profile.specialty.trim(),
    ph: profile.phone.trim(),
    a: profile.address.trim(),
    items: items.slice(0, 12).map((item) => {
      const entry: CompactPayloadV1['items'][number] = {
        i: item.id,
        t: item.title.trim(),
        c: item.category,
        st: item.stage,
        d: item.description.trim().slice(0, 180),
      };
      if (isShareableUrlImage(item.imageUrl)) {
        entry.u = item.imageUrl;
      }
      return entry;
    }),
  };

  return toBase64Url(JSON.stringify(compact));
}

export function decodePublicPortfolioPayload(
  payload: string
): PublicPortfolioData | null {
  try {
    if (!payload || payload.length > 24000) return null;
    const jsonStr = fromBase64Url(payload);
    const parsed = JSON.parse(jsonStr) as Partial<CompactPayloadV1>;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.items)) {
      return null;
    }

    const items: PublicPortfolioItem[] = parsed.items
      .filter((it) => it && typeof it.t === 'string' && it.t.trim().length > 0)
      .map((it, idx) => ({
        id: typeof it.i === 'string' && it.i ? it.i : `pub_${idx}`,
        title: String(it.t).trim(),
        category: VALID_CATEGORIES.has(it.c as CatalogCategory)
          ? (it.c as CatalogCategory)
          : 'plumbing',
        stage: VALID_STAGES.has(it.st as PortfolioStage)
          ? (it.st as PortfolioStage)
          : 'finished',
        description: typeof it.d === 'string' ? it.d.trim() : '',
        imageUrl:
          typeof it.u === 'string' && isShareableUrlImage(it.u)
            ? it.u
            : undefined,
      }));

    return {
      source: 'payload',
      verified: true,
      artisan: {
        businessName: typeof parsed.n === 'string' ? parsed.n.trim() : '',
        specialty: typeof parsed.s === 'string' ? parsed.s.trim() : '',
        phone: typeof parsed.ph === 'string' ? parsed.ph.trim() : '',
        address: typeof parsed.a === 'string' ? parsed.a.trim() : '',
      },
      items,
    };
  } catch {
    return null;
  }
}

export function buildPublicPortfolioUrl(
  profile: ArtisanProfile,
  items: PortfolioItem[],
  originOverride?: string
): string {
  const payload = encodePublicPortfolioPayload(profile, items);
  const baseUrl =
    originOverride ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://chantierpro-dz.app/');
  const cleanBase = baseUrl.split('?')[0].split('#')[0];
  return `${cleanBase}?view=portfolio&p=${encodeURIComponent(payload)}`;
}

export function parsePublicPortfolioRoute(loc: {
  search: string;
  hash: string;
}): { isPublicMode: boolean; idOrPayload: string | null } {
  const searchParams = new URLSearchParams(loc.search || '');
  const hashRaw = loc.hash || '';
  const hashParts = hashRaw.split('?');
  const hashRoute = hashParts[0] || '';
  const hashParams = new URLSearchParams(hashParts[1] || '');

  const viewParam = searchParams.get('view') || hashParams.get('view');
  const payloadParam = searchParams.get('p') || hashParams.get('p');
  const idParam = searchParams.get('id') || hashParams.get('id');
  const isHashPublic =
    hashRoute === '#/portfolio-public' ||
    hashRoute.startsWith('#/portfolio-public/');

  const isPublicMode =
    viewParam === 'portfolio' || Boolean(payloadParam) || isHashPublic;

  if (!isPublicMode) {
    return { isPublicMode: false, idOrPayload: null };
  }

  return {
    isPublicMode: true,
    idOrPayload: payloadParam || idParam || 'local',
  };
}

/**
 * Cloud-ready public portfolio loader.
 *
 * Today:
 *  - Decodes compact UTF-8 Base64URL payloads (`?p=...`) for instant backend-free WhatsApp sharing.
 *  - Enriches matching item IDs & artisan avatar from local storage when opened on the artisan's device.
 *  - Supports `'local'` preview mode when opened with `?view=portfolio` without payload.
 *
 * Cloud / SaaS migration hook:
 *  - When connected to Supabase or Firebase, pass a short portfolio slug/ID (`?view=portfolio&id=karim-alger`)
 *    and fetch the artisan's public profile + full-resolution Storage image URLs here before returning.
 */
export async function loadPublicPortfolio(
  idOrPayload: string
): Promise<PublicPortfolioData | null> {
  const trimmed = (idOrPayload || '').trim();

  // 1. Try decoding an inline Base64/UTF-8 payload (`?p=...`)
  if (trimmed && trimmed !== 'local') {
    const decoded = decodePublicPortfolioPayload(trimmed);
    if (decoded) {
      // Optional same-device hydration: enrich profile photo & local base64 images if available
      try {
        const localState = loadAppState();
        const sameArtisan =
          localState.profile.businessName.trim().toLowerCase() ===
            decoded.artisan.businessName.trim().toLowerCase() ||
          (localState.profile.phone &&
            localState.profile.phone.replace(/\D/g, '') ===
              decoded.artisan.phone.replace(/\D/g, ''));

        if (sameArtisan) {
          const localPhoto = getProfilePhoto(localState.profile);
          if (localPhoto) {
            decoded.artisan.photo = localPhoto;
          }
          const localById = new Map(
            localState.portfolio.map((item) => [item.id, item])
          );
          decoded.items = decoded.items.map((item) => {
            if (item.imageUrl) return item;
            const localMatch = localById.get(item.id);
            return localMatch?.imageUrl
              ? { ...item, imageUrl: localMatch.imageUrl }
              : item;
          });
        }
      } catch {
        // Safe ignore on restricted storage contexts
      }
      return decoded;
    }

    // 2. Cloud ID lookup via Supabase (app_users + portfolio_items)
    try {
      const { fetchPublicPortfolioByArtisanId } = await import('./supabaseService');
      const cloudData = await fetchPublicPortfolioByArtisanId(trimmed);
      if (cloudData) return cloudData;
    } catch {
      // Fallback safely when offline or unconfigured
    }
    return null;
  }

  // 3. Local read-only snapshot (`?view=portfolio` or `#/portfolio-public` without payload)
  const localState = loadAppState();
  const hasArtisan =
    Boolean(localState.profile.businessName.trim()) ||
    localState.portfolio.length > 0;
  if (!hasArtisan) {
    return null;
  }

  return {
    id: 'local',
    source: 'local',
    verified: true,
    artisan: {
      businessName: localState.profile.businessName.trim(),
      specialty: localState.profile.specialty.trim(),
      phone: localState.profile.phone.trim(),
      address: localState.profile.address.trim(),
      photo: getProfilePhoto(localState.profile),
    },
    items: localState.portfolio.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      description: item.description,
      stage: item.stage,
      imageUrl: item.imageUrl,
      createdAt: item.createdAt,
    })),
  };
}

export function buildPublicPortfolioDataFromApp(
  profile: ArtisanProfile,
  portfolio: PortfolioItem[]
): PublicPortfolioData {
  return {
    id: 'preview',
    source: 'local',
    verified: true,
    artisan: {
      businessName: profile.businessName.trim(),
      specialty: profile.specialty.trim(),
      phone: profile.phone.trim(),
      address: profile.address.trim(),
      photo: getProfilePhoto(profile),
    },
    items: portfolio.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      description: item.description,
      stage: item.stage,
      imageUrl: item.imageUrl,
      createdAt: item.createdAt,
    })),
  };
}
