import type { AccountUser, AppState } from '../types';
import { DEFAULT_CATALOG } from './catalog';
import { generateSaasUserId } from '../services/saas';

export const STORAGE_KEY = 'chantierpro_dz_state_v1';
export const FREE_QUOTE_LIMIT = 3;
export const FREE_PORTFOLIO_LIMIT = 2;

export const SEED_SAAS_USERS: AccountUser[] = [
  {
    id: 'USR-DZ-1001',
    username: 'karim',
    password: '123456',
    role: 'artisan',
    name: 'Karim Benali',
    specialty: 'Plombier Chauffagiste & Rénovation',
    city: 'Hydra, Alger',
    specialtyOrCity: 'Plombier Chauffagiste · Hydra, Alger',
    phone: '0554 18 42 90',
    email: 'karim.benali@example.dz',
    status: 'free_test',
    createdAt: '2026-11-01',
  },
  {
    id: 'USR-DZ-1042',
    username: 'nabil',
    password: '123456',
    role: 'artisan',
    name: 'Nabil Mansouri',
    specialty: 'Électricien Bâtiment & Domotique',
    city: 'Oran',
    specialtyOrCity: 'Électricien Bâtiment · Oran',
    phone: '0662 41 19 80',
    email: 'nabil.elec@example.dz',
    status: 'pending_verification',
    planDays: 90,
    ccpReference: 'CCP-2026-88412',
    proofSubmittedAt: '2026-12-08',
    createdAt: '2026-11-18',
  },
  {
    id: 'USR-DZ-1089',
    username: 'yacine',
    password: '123456',
    role: 'artisan',
    name: 'Yacine Rahmani',
    specialty: 'Peintre Décorateur & Placoplâtre',
    city: 'Blida',
    specialtyOrCity: 'Peintre Décorateur · Blida',
    phone: '0771 92 05 34',
    status: 'active_pro',
    planDays: 365,
    ccpReference: 'BARIDI-991042',
    activatedAt: '2026-10-15',
    expiresAt: '2027-10-15',
    createdAt: '2026-10-12',
  },
  {
    id: 'USR-DZ-1120',
    username: 'amine',
    password: '123456',
    role: 'particulier',
    name: 'Amine Khelifi',
    city: 'Bab Ezzouar, Alger',
    specialtyOrCity: 'Bab Ezzouar, Alger',
    phone: '0550 74 21 88',
    email: 'amine.k@example.dz',
    status: 'free_test',
    createdAt: '2026-11-29',
  },
  {
    id: 'USR-DZ-1155',
    username: 'farid',
    password: '123456',
    role: 'artisan',
    name: 'Farid Bouzid',
    specialty: 'Carreleur & Pose Marbre',
    city: 'Constantine',
    specialtyOrCity: 'Carreleur · Constantine',
    phone: '0558 30 67 11',
    status: 'expired',
    planDays: 30,
    ccpReference: 'CCP-2026-71023',
    activatedAt: '2026-10-01',
    expiresAt: '2026-10-31',
    createdAt: '2026-09-28',
  },
];

export const SEED_STATE: AppState = {
  isAuthenticated: false,
  activeSpace: 'artisan',
  userRole: 'artisan',
  currentUserId: 'USR-DZ-1001',
  saasUsers: SEED_SAAS_USERS,
  language: 'fr',
  whatsappLang: 'fr',
  userQuotesCreated: 0,
  catalog: DEFAULT_CATALOG,
  profile: {
    businessName: 'Karim Benali',
    specialty: 'Plombier Chauffagiste & Rénovation',
    phone: '0554 18 42 90',
    address: 'Hydra, Alger',
    nif: '189160104582100',
    nis: '098916010042512',
    ccpRip: 'CCP 0021458963 clé 42 · RIP 00799999002145896342',
    accountHolder: '',
    showAvatarOnPdf: true,
    defaultDepositPercent: 40,
  },
  portfolio: [
    {
      id: 'port_demo_1',
      title: 'Douche à l’italienne travertin — Bab Ezzouar',
      category: 'plumbing',
      description: 'Dépose complète, étanchéité sous carrelage, colonne encastrée et paroi vitrée.',
      stage: 'after',
      imageUrl: '/src/assets/images/portfolio_bathroom_algiers_1796841112155.jpg',
      createdAt: '2026-11-26',
      isDemo: true,
    },
    {
      id: 'port_demo_2',
      title: 'Chauffage central & chaudière murale — Bir Mourad Raïs',
      category: 'plumbing',
      description: 'Installation chaudière 24 kW, tuyauterie cuivre apparente alignée et radiateur.',
      stage: 'finished',
      imageUrl: '/src/assets/images/portfolio_heating_boiler_1796841112700.jpg',
      createdAt: '2026-11-18',
      isDemo: true,
    },
    {
      id: 'port_demo_3',
      title: 'Pose carrelage salon 45 m² — Hydra',
      category: 'tiling',
      description: 'Ragréage complet et pose grès cérame 60×120 effet marbre avec plinthes.',
      stage: 'finished',
      imageUrl: '/src/assets/images/portfolio_tiling_hydra_1796841112630.jpg',
      createdAt: '2026-10-30',
      isDemo: true,
    },
  ],
  clients: [
    {
      id: 'cli_1',
      name: 'Mohamed Amine Khelifi',
      phone: '0550 74 21 88',
      city: 'Bab Ezzouar, Alger',
      note: 'Rénovation appartement F4 — Cité 8 Mai 1945',
      createdAt: '2026-10-12',
    },
    {
      id: 'cli_2',
      name: 'Yasmine Boudjemaa',
      phone: '0661 39 55 12',
      city: 'Bir Mourad Raïs, Alger',
      note: 'Cabinet médical — Travaux chauffage et sanitaire',
      createdAt: '2026-11-03',
    },
    {
      id: 'cli_3',
      name: 'Sofiane Meziane',
      phone: '0772 88 10 43',
      city: 'Chéraga, Alger',
      note: 'Villa R+1 — Extension cuisine et buanderie',
      createdAt: '2026-11-24',
    },
  ],
  quotes: [
    {
      id: 'quo_1',
      number: 'DEV-2026-001',
      invoiceNumber: 'FAC-2026-001',
      clientId: 'cli_1',
      title: 'Rénovation salle de bain complète',
      status: 'invoiced',
      tvaEnabled: false,
      tvaRate: 19,
      depositPercent: 40,
      createdAt: '2026-11-05',
      dueDate: '2026-11-28',
      notes: 'Garantie étanchéité 12 mois. Évacuation des gravats incluse.',
      lines: [
        {
          id: 'ln_1',
          description: 'Dépose ancien sanitaire et faïence murale',
          quantity: 1,
          unit: 'forfait',
          unitPrice: 18000,
        },
        {
          id: 'ln_2',
          description: 'Installation réseau multicouche eau chaude/froide',
          quantity: 22,
          unit: 'ml',
          unitPrice: 1400,
        },
        {
          id: 'ln_3',
          description: 'Pose faïence murale & carrelage antidérapant',
          quantity: 24,
          unit: 'm²',
          unitPrice: 2200,
        },
        {
          id: 'ln_4',
          description: 'Pose receveur douche italienne, WC et meuble vasque',
          quantity: 1,
          unit: 'forfait',
          unitPrice: 43400,
        },
      ],
    },
    {
      id: 'quo_2',
      number: 'DEV-2026-002',
      clientId: 'cli_2',
      title: 'Installation chauffage central mural',
      status: 'accepted',
      tvaEnabled: false,
      tvaRate: 19,
      depositPercent: 40,
      createdAt: '2026-11-20',
      dueDate: '2026-12-18',
      notes: 'Chaudière fournie par la cliente. Mise en service incluse.',
      lines: [
        {
          id: 'ln_5',
          description: 'Fixation et raccordement chaudière murale 24 kW',
          quantity: 1,
          unit: 'u',
          unitPrice: 32000,
        },
        {
          id: 'ln_6',
          description: 'Pose et raccordement radiateurs aluminium',
          quantity: 5,
          unit: 'u',
          unitPrice: 14000,
        },
        {
          id: 'ln_7',
          description: 'Tirage tuyauterie PER isolée sous gaine',
          quantity: 45,
          unit: 'ml',
          unitPrice: 1600,
        },
        {
          id: 'ln_8',
          description: 'Purge circuit, test pression et mise en route',
          quantity: 1,
          unit: 'forfait',
          unitPrice: 18000,
        },
      ],
    },
    {
      id: 'quo_3',
      number: 'DEV-2026-003',
      clientId: 'cli_3',
      title: 'Plomberie cuisine & buanderie',
      status: 'sent',
      tvaEnabled: false,
      tvaRate: 19,
      depositPercent: 40,
      createdAt: '2026-12-01',
      sentAt: '2026-12-01',
      dueDate: '2026-12-22',
      notes: 'Validité du devis : 30 jours.',
      lines: [
        {
          id: 'ln_9',
          description: 'Alimentation et évacuation évier + lave-vaisselle',
          quantity: 1,
          unit: 'forfait',
          unitPrice: 28000,
        },
        {
          id: 'ln_10',
          description: 'Point eau & vidange machine à laver buanderie',
          quantity: 2,
          unit: 'u',
          unitPrice: 9500,
        },
        {
          id: 'ln_11',
          description: 'Pose robinet gaz encastré avec vanne sécurité',
          quantity: 1,
          unit: 'u',
          unitPrice: 14500,
        },
      ],
    },
    {
      id: 'quo_4',
      number: 'DEV-2026-004',
      clientId: 'cli_1',
      title: 'Pose chauffe-eau solaire 200L',
      status: 'draft',
      tvaEnabled: true,
      tvaRate: 19,
      depositPercent: 50,
      createdAt: '2026-12-04',
      notes: 'Option TVA 19% activée à titre indicatif.',
      lines: [
        {
          id: 'ln_12',
          description: 'Installation support terrasse et ballon 200L',
          quantity: 1,
          unit: 'forfait',
          unitPrice: 55000,
        },
        {
          id: 'ln_13',
          description: 'Raccordement colonne montante cuivre calorifugé',
          quantity: 16,
          unit: 'ml',
          unitPrice: 2500,
        },
      ],
    },
  ],
  sites: [
    {
      id: 'site_1',
      quoteId: 'quo_1',
      clientId: 'cli_1',
      title: 'Rénovation salle de bain complète',
      address: 'Cité 8 Mai 1945, Bab Ezzouar, Alger',
      status: 'in_progress',
      startDate: '2026-11-12',
      notes: 'Test pression effectué à 6 bars (OK). Il reste le jointoiement silicone du receveur et la pose du miroir LED.',
      expenses: [
        {
          id: 'exp_1',
          label: 'Ciment gris + Colle faïence flex (6 sacs)',
          amount: 4500,
          date: '2026-11-14',
        },
        {
          id: 'exp_2',
          label: 'Tube multicouche Ø16/20 + Raccords laiton',
          amount: 18200,
          date: '2026-11-16',
        },
        {
          id: 'exp_3',
          label: 'Siphon inox douche italienne + Silicone sanitaire',
          amount: 6800,
          date: '2026-11-22',
        },
      ],
      shoppingList: [
        { id: 'shp_1', label: 'Cartouches silicone blanc anti-moisissure', quantity: '3 u', checked: false },
        { id: 'shp_2', label: 'Joint époxy gris perle (seau 5 kg)', quantity: '1 u', checked: false },
        { id: 'shp_3', label: 'Miroir LED 80×60 + chevilles Fischer', quantity: '1 lot', checked: true },
      ],
      photos: [],
    },
    {
      id: 'site_2',
      quoteId: 'quo_2',
      clientId: 'cli_2',
      title: 'Installation chauffage central mural',
      address: 'Rue des Frères Bouadou, Bir Mourad Raïs',
      status: 'todo',
      startDate: '2026-12-10',
      notes: 'Clés récupérées auprès de la réception. Accès possible dès 08h30.',
      expenses: [
        {
          id: 'exp_4',
          label: 'Vannes thermostatiques + Tés de réglage (5 kits)',
          amount: 12500,
          date: '2026-12-03',
        },
      ],
      shoppingList: [
        { id: 'shp_4', label: 'Tube PER isolé Ø16 (couronne 50m)', quantity: '1 rouleau', checked: false },
        { id: 'shp_5', label: 'Raccords à compression Ø16 laiton', quantity: '12 u', checked: false },
        { id: 'shp_6', label: 'Téflon + filasse + pâte à joint', quantity: '1 kit', checked: false },
      ],
      photos: [],
    },
  ],
  payments: [
    {
      id: 'pay_1',
      quoteId: 'quo_1',
      clientId: 'cli_1',
      amount: 60000,
      method: 'cash',
      date: '2026-11-10',
      note: 'Acompte démarrage chantier',
    },
    {
      id: 'pay_2',
      quoteId: 'quo_2',
      clientId: 'cli_2',
      amount: 80000,
      method: 'baridimob',
      date: '2026-11-25',
      note: 'Acompte reçu par BaridiMob',
    },
  ],
};

export function createBlankState(
  language: AppState['language'] = 'fr',
  whatsappLang: AppState['whatsappLang'] = 'fr'
): AppState {
  const newUserId = generateSaasUserId();
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(today.getDate()).padStart(2, '0')}`;
  const blankUser: AccountUser = {
    id: newUserId,
    username: `artisan_${newUserId.slice(-4)}`,
    password: '123456',
    role: 'artisan',
    name: language === 'ar' ? 'حرفي جديد' : 'Nouvel Artisan',
    specialtyOrCity: '',
    phone: '',
    status: 'free_test',
    createdAt: todayIso,
  };

  return {
    isAuthenticated: true,
    activeSpace: 'artisan',
    userRole: 'artisan',
    currentUserId: newUserId,
    saasUsers: [blankUser],
    language,
    whatsappLang,
    isBlankMode: true,
    userQuotesCreated: 0,
    catalog: DEFAULT_CATALOG,
    profile: {
      businessName: '',
      specialty: '',
      phone: '',
      address: '',
      nif: undefined,
      nis: undefined,
      ccpRip: undefined,
      accountHolder: undefined,
      photo: undefined,
      avatarDataUrl: undefined,
      showAvatarOnPdf: true,
      defaultDepositPercent: 40,
    },
    portfolio: [],
    clients: [],
    quotes: [],
    sites: [],
    payments: [],
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.quotes)) {
      return SEED_STATE;
    }
    const parsedProfile = parsed.profile as Partial<AppState['profile']> | undefined;
    const normalizedPhoto =
      parsedProfile?.photo || parsedProfile?.avatarDataUrl || undefined;

    const loadedProfile: AppState['profile'] = parsedProfile
      ? {
          businessName: parsedProfile.businessName ?? '',
          specialty: parsedProfile.specialty ?? '',
          phone: parsedProfile.phone ?? '',
          address: parsedProfile.address ?? '',
          nif: parsedProfile.nif || undefined,
          nis: parsedProfile.nis || undefined,
          ccpRip: parsedProfile.ccpRip || undefined,
          accountHolder: parsedProfile.accountHolder || undefined,
          photo: normalizedPhoto,
          avatarDataUrl: normalizedPhoto,
          showAvatarOnPdf: parsedProfile.showAvatarOnPdf !== false,
          defaultDepositPercent:
            typeof parsedProfile.defaultDepositPercent === 'number'
              ? parsedProfile.defaultDepositPercent
              : 40,
        }
      : SEED_STATE.profile;

    const loadedCurrentId =
      typeof parsed.currentUserId === 'string' && parsed.currentUserId.trim()
        ? parsed.currentUserId
        : SEED_STATE.currentUserId;
    const loadedRole =
      parsed.userRole === 'particulier' ? 'particulier' : 'artisan';
    const loadedSpace =
      parsed.activeSpace === 'super_admin'
        ? 'super_admin'
        : parsed.activeSpace === 'particulier' || loadedRole === 'particulier'
        ? 'particulier'
        : 'artisan';

    const rawUsers =
      Array.isArray(parsed.saasUsers) && parsed.saasUsers.length > 0
        ? parsed.saasUsers
        : SEED_SAAS_USERS;

    const loadedUsers: AccountUser[] = rawUsers.map((u, idx) => {
      const seedMatch = SEED_SAAS_USERS.find((s) => s.id === u.id);
      const fallbackUsername =
        u.username ||
        seedMatch?.username ||
        (u.name || `user${idx + 1}`).trim().split(/\s+/)[0].toLowerCase();
      const base: AccountUser = {
        ...u,
        username: fallbackUsername,
        password: u.password || seedMatch?.password || '123456',
      };
      if (u.id === loadedCurrentId && !Array.isArray(parsed.saasUsers)) {
        return {
          ...base,
          role: loadedRole,
          name: loadedProfile.businessName || base.name,
          phone: loadedProfile.phone || base.phone,
        };
      }
      return base;
    });

    return {
      isAuthenticated: Boolean(parsed.isAuthenticated),
      activeSpace: loadedSpace,
      userRole: loadedRole,
      currentUserId: loadedCurrentId,
      saasUsers: loadedUsers,
      profile: loadedProfile,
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
          : DEFAULT_CATALOG,
      portfolio: Array.isArray(parsed.portfolio)
        ? parsed.portfolio
        : SEED_STATE.portfolio,
      userQuotesCreated:
        typeof parsed.userQuotesCreated === 'number' && parsed.userQuotesCreated >= 0
          ? Math.floor(parsed.userQuotesCreated)
          : 0,
      isBlankMode: Boolean(parsed.isBlankMode),
      language: parsed.language === 'ar' ? 'ar' : 'fr',
      whatsappLang: parsed.whatsappLang === 'darija' ? 'darija' : 'fr',
    };
  } catch {
    return SEED_STATE;
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle quota exceeded silently; user can still export JSON
  }
}
