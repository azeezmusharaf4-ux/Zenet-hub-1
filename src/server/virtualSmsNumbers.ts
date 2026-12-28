import express from 'express';
import crypto from 'crypto';
import { Firestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, runTransaction } from 'firebase/firestore';
import { isAuthorizedOwnerEmail, isAuthorizedOwnerUid } from '../lib/authorizedOwners.ts';
import {
  sendVirtualNumberPurchaseEmail,
  sendOtpAvailableNotificationEmail,
  sendRefundSuccessEmail
} from './emailService.ts';

// =========================================================================
// VIRTUALSMSNUMBERS INTEGRATION GATEWAY (SERVER-SIDE PROXY)
// Base URL: https://virtualsmsnumbers.com/api/v1
// Auth: Authorization: Bearer <VSN_API_KEY>
// =========================================================================

export interface VirtualNumberPricingSettings {
  optionsCount: number;
  minMarkup: number;
  maxMarkup: number;
  pricingStyle: 'natural' | 'clean' | 'tiered';
  eurToNgnRate?: number;
  customPrices?: Record<string, number>;
  customPriceDetails?: Record<string, any>;
}

// In-memory cache
let cachedVsnCountries: any[] | null = null;
let lastVsnCountriesFetch = 0;
let cachedVsnServices: any[] | null = null;
let lastVsnServicesFetch = 0;
let cachedPricingSettings: VirtualNumberPricingSettings = {
  optionsCount: 4,
  minMarkup: 500,
  maxMarkup: 4500,
  pricingStyle: 'natural',
  eurToNgnRate: 1750,
  customPrices: {},
  customPriceDetails: {}
};

// Purchase idempotency locks
const userOrderLocks = new Map<string, number>();

let lastPricingSettingsFetch = 0;
export const loadPricingSettingsFromDb = async (db: Firestore | null, forceReload: boolean = false) => {
  if (!db || (!forceReload && (Date.now() - lastPricingSettingsFetch < 30000))) return cachedPricingSettings;
  try {
    const sRef = doc(db, 'system_settings', 'virtual_number_pricing');
    const sSnap = await getDoc(sRef);
    if (sSnap.exists()) {
      const data = sSnap.data() as Partial<VirtualNumberPricingSettings>;
      cachedPricingSettings = {
        optionsCount: Math.min(Math.max(Number(data.optionsCount) || 4, 2), 6),
        minMarkup: Math.max(Number(data.minMarkup) || 500, 100),
        maxMarkup: Math.max(Number(data.maxMarkup) || 4500, 500),
        pricingStyle: (['natural', 'clean', 'tiered'].includes(data.pricingStyle as any) ? data.pricingStyle : 'natural') as any,
        eurToNgnRate: Number(data.eurToNgnRate) || Number(process.env.EUR_TO_NGN_RATE) || cachedPricingSettings.eurToNgnRate || 1750,
        customPrices: (data.customPrices && typeof data.customPrices === 'object') ? data.customPrices : {},
        customPriceDetails: (data.customPriceDetails && typeof data.customPriceDetails === 'object') ? data.customPriceDetails : {}
      };
      lastPricingSettingsFetch = Date.now();
    }
  } catch (err: any) {
    console.warn('[VirtualSMSNumbers] Pricing settings load notice:', err?.message || err);
  }
  return cachedPricingSettings;
};

/**
 * Universal resolver for owner-managed custom selling prices.
 * Supports exact canonical keys (service_country, e.g. whatsapp_us, whatsapp_gb, whatsapp_ca, whatsapp_au, telegram_au),
 * legacy dial-code keys (whatsapp_+1, whatsapp_+4, whatsapp_+7), and fallback service keys (whatsapp_all).
 */
export const getCustomPriceForServiceCountry = (
  serviceSlug: string,
  countryCode: string,
  customPrices: Record<string, number> = {}
): { hasCustomPrice: boolean; customPrice: number | null; matchedKey: string | null } => {
  if (!customPrices || typeof customPrices !== 'object') {
    return { hasCustomPrice: false, customPrice: null, matchedKey: null };
  }
  const s = (serviceSlug || '').toLowerCase().trim();
  const c = (countryCode || '').toLowerCase().trim();
  if (!s || !c) {
    return { hasCustomPrice: false, customPrice: null, matchedKey: null };
  }

  // 1. Exact canonical ISO key: e.g. "whatsapp_us", "whatsapp_gb", "whatsapp_ca", "whatsapp_au", "telegram_au"
  const key1 = `${s}_${c}`;
  if (customPrices[key1] !== undefined && !isNaN(Number(customPrices[key1])) && Number(customPrices[key1]) > 0) {
    return { hasCustomPrice: true, customPrice: Math.round(Number(customPrices[key1])), matchedKey: key1 };
  }

  // 2. Legacy dial code or fallback key match (e.g. "whatsapp_+1" for "us", "whatsapp_+4" for "gb", "whatsapp_+7" for "ru")
  const dialMap: Record<string, string[]> = {
    'us': ['+1', '1'],
    'ca': ['+1', '1'],
    'gb': ['+44', '+4', '44', '4'],
    'ru': ['+7', '7'],
    'au': ['+61', '+6', '61'],
    'ng': ['+234', '+2', '234'],
    'de': ['+49', '+4', '49'],
    'fr': ['+33', '+3', '33'],
    'nl': ['+31', '+3', '31']
  };
  if (dialMap[c]) {
    for (const d of dialMap[c]) {
      const k = `${s}_${d}`;
      if (customPrices[k] !== undefined && !isNaN(Number(customPrices[k])) && Number(customPrices[k]) > 0) {
        return { hasCustomPrice: true, customPrice: Math.round(Number(customPrices[k])), matchedKey: k };
      }
    }
  }

  // 3. Service-wide fallback key (e.g. "whatsapp_all")
  const keyAll = `${s}_all`;
  if (customPrices[keyAll] !== undefined && !isNaN(Number(customPrices[keyAll])) && Number(customPrices[keyAll]) > 0) {
    return { hasCustomPrice: true, customPrice: Math.round(Number(customPrices[keyAll])), matchedKey: keyAll };
  }

  return { hasCustomPrice: false, customPrice: null, matchedKey: null };
};

export const getVirtualSMSNumbersConfig = () => {
  const candidates = [
    process.env.VSN_API_KEY,
    process.env.VIRTUALSMSNUMBERS_API_KEY,
    process.env.VIRTUAL_SMS_NUMBERS_API_KEY,
    process.env.VSN_KEY
  ];
  let apiKey = '';
  for (const c of candidates) {
    if (c && typeof c === 'string') {
      const clean = c.trim().replace(/^['"`]|['"`]$/g, '').trim();
      if (clean && clean !== 'undefined' && clean !== 'null' && !clean.startsWith('MY_')) {
        apiKey = clean;
        break;
      }
    }
  }
  const baseUrl = (process.env.VSN_BASE_URL || 'https://virtualsms.io/api/v1').trim().replace(/\/+$/, '');
  const usdToNgnRate = Number(process.env.USD_TO_NGN_RATE) || 1650;
  const eurToNgnRate = Number(process.env.EUR_TO_NGN_RATE) || cachedPricingSettings.eurToNgnRate || 1750;
  // Markups are temporarily disabled for VirtualSMSNumbers (zero markup, exact provider cost only)
  return { apiKey, baseUrl, hasApiKey: Boolean(apiKey), usdToNgnRate, eurToNgnRate, markup: 0 };
};

// Generic upstream client
export const queryVirtualSMSNumbers = async (
  endpoint: string,
  params: Record<string, any> = {},
  method: 'GET' | 'POST' = 'GET',
  customTimeoutMs: number = 15000
) => {
  const { apiKey, baseUrl } = getVirtualSMSNumbersConfig();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let url = `${baseUrl}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'User-Agent': 'ZENET-Hub-VirtualSMS/1.0'
  };

  if (apiKey) {
    headers['X-API-Key'] = apiKey;
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  let body: any = undefined;
  if (method === 'GET') {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        q.set(k, String(v));
      }
    }
    const qs = q.toString();
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
    }
  } else {
    headers['Content-Type'] = 'application/json';
    headers['Idempotency-Key'] = params['Idempotency-Key'] || crypto.randomUUID();
    const cleanBodyParams = { ...params };
    delete cleanBodyParams['Idempotency-Key'];
    body = JSON.stringify(cleanBodyParams);
  }

  const response = await fetch(url, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(customTimeoutMs)
  });

  const text = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { rawText: text };
  }

  if (!response.ok) {
    const errCode = json?.error?.code || (json?.error && typeof json.error === 'string' ? json.error : (response.status === 404 ? 'not_available' : 'upstream_error'));
    const errMsg = typeof json?.error === 'string'
      ? json.error
      : (json?.error?.message || `VirtualSMS HTTP ${response.status}: ${text.slice(0, 150)}`);
    const error: any = new Error(errMsg);
    error.status = response.status;
    error.code = errCode;
    error.data = json;
    throw error;
  }

  return json;
};

// Cached countries fetcher
export const getVsnCountriesList = async () => {
  if (cachedVsnCountries && Date.now() - lastVsnCountriesFetch < 10 * 60 * 1000) {
    return cachedVsnCountries;
  }

  const baseCatalog: any[] = [
    { id: 'US', code: '+1', dial_code: '+1', name: 'United States', flag: '🇺🇸', region: 'North America' },
    { id: 'GB', code: '+44', dial_code: '+44', name: 'United Kingdom', flag: '🇬🇧', region: 'Europe' },
    { id: 'CA', code: '+1', dial_code: '+1', name: 'Canada', flag: '🇨🇦', region: 'North America' },
    { id: 'PL', code: '+48', dial_code: '+48', name: 'Poland', flag: '🇵🇱', region: 'Europe' },
    { id: 'DE', code: '+49', dial_code: '+49', name: 'Germany', flag: '🇩🇪', region: 'Europe' },
    { id: 'NL', code: '+31', dial_code: '+31', name: 'Netherlands', flag: '🇳🇱', region: 'Europe' },
    { id: 'FR', code: '+33', dial_code: '+33', name: 'France', flag: '🇫🇷', region: 'Europe' },
    { id: 'ES', code: '+34', dial_code: '+34', name: 'Spain', flag: '🇪🇸', region: 'Europe' },
    { id: 'PT', code: '+351', dial_code: '+351', name: 'Portugal', flag: '🇵🇹', region: 'Europe' },
    { id: 'IT', code: '+39', dial_code: '+39', name: 'Italy', flag: '🇮🇹', region: 'Europe' },
    { id: 'CZ', code: '+420', dial_code: '+420', name: 'Czech Republic', flag: '🇨🇿', region: 'Europe' },
    { id: 'IE', code: '+353', dial_code: '+353', name: 'Ireland', flag: '🇮🇪', region: 'Europe' },
    { id: 'AT', code: '+43', dial_code: '+43', name: 'Austria', flag: '🇦🇹', region: 'Europe' },
    { id: 'NG', code: '+234', dial_code: '+234', name: 'Nigeria', flag: '🇳🇬', region: 'Africa' },
    { id: 'ID', code: '+62', dial_code: '+62', name: 'Indonesia', flag: '🇮🇩', region: 'Asia' },
    { id: 'PH', code: '+63', dial_code: '+63', name: 'Philippines', flag: '🇵🇭', region: 'Asia' },
    { id: 'IN', code: '+91', dial_code: '+91', name: 'India', flag: '🇮🇳', region: 'Asia' },
    { id: 'BR', code: '+55', dial_code: '+55', name: 'Brazil', flag: '🇧🇷', region: 'South America' },
    { id: 'UA', code: '+380', dial_code: '+380', name: 'Ukraine', flag: '🇺🇦', region: 'Europe' },
    { id: 'VN', code: '+84', dial_code: '+84', name: 'Vietnam', flag: '🇻🇳', region: 'Asia' },
    { id: 'ZA', code: '+27', dial_code: '+27', name: 'South Africa', flag: '🇿🇦', region: 'Africa' },
    { id: 'GH', code: '+233', dial_code: '+233', name: 'Ghana', flag: '🇬🇭', region: 'Africa' },
    { id: 'KE', code: '+254', dial_code: '+254', name: 'Kenya', flag: '🇰🇪', region: 'Africa' },
    { id: 'AU', code: '+61', dial_code: '+61', name: 'Australia', flag: '🇦🇺', region: 'Oceania' }
  ];

  try {
    const res = await queryVirtualSMSNumbers('/countries');
    const rawCountries = Array.isArray(res?.countries)
      ? res.countries
      : (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));

    if (rawCountries.length > 0) {
      const providerMap = new Map<string, any>();
      for (const c of rawCountries) {
        if (c.id) {
          providerMap.set(String(c.id).toUpperCase(), c);
        }
      }

      const merged = baseCatalog.map(item => {
        const p = providerMap.get(item.id);
        return {
          ...item,
          availability: p ? (p.availability || 'in_stock') : 'active',
          providerInStock: Boolean(p)
        };
      });

      for (const [id, p] of providerMap.entries()) {
        if (!baseCatalog.some(b => b.id === id)) {
          merged.push({
            id,
            code: p.code || '',
            dial_code: p.code || '',
            name: p.name || id,
            flag: '🌐',
            region: 'Global',
            availability: p.availability || 'in_stock',
            providerInStock: true
          });
        }
      }

      cachedVsnCountries = merged;
      lastVsnCountriesFetch = Date.now();
      return cachedVsnCountries;
    }
  } catch (err: any) {
    console.warn('[VirtualSMS] Countries fetch notice:', err.message);
  }

  return cachedVsnCountries || baseCatalog;
};

// Cached services fetcher
export const getVsnServicesList = async () => {
  if (cachedVsnServices && Date.now() - lastVsnServicesFetch < 10 * 60 * 1000) {
    return cachedVsnServices;
  }
  try {
    const res = await queryVirtualSMSNumbers('/services');
    const items = Array.isArray(res?.services)
      ? res.services
      : (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));

    if (items.length > 0) {
      const mapped = items.map((s: any) => ({
        id: s.id,
        code: s.id,
        slug: s.id,
        name: s.name,
        category: s.category || 'social',
        price: s.price,
        icon_url: s.icon_url,
        available: s.available !== false
      }));
      cachedVsnServices = mapped;
      lastVsnServicesFetch = Date.now();
      return cachedVsnServices;
    }
  } catch (err: any) {
    console.warn('[VirtualSMS] Services fetch notice:', err.message);
  }
  return cachedVsnServices || [
    { id: 'tg', code: 'tg', slug: 'tg', name: 'Telegram', category: 'social', price: 0.34, available: true },
    { id: 'wa', code: 'wa', slug: 'wa', name: 'WhatsApp & WA Business', category: 'social', price: 0.38, available: true },
    { id: 'go', code: 'go', slug: 'go', name: 'Google / Gmail / YouTube', category: 'other', price: 0.09, available: true },
    { id: 'dr', code: 'dr', slug: 'dr', name: 'OpenAI / ChatGPT', category: 'other', price: 0.11, available: true },
    { id: 'ig', code: 'ig', slug: 'ig', name: 'Instagram & Threads', category: 'social', price: 0.09, available: true },
    { id: 'fb', code: 'fb', slug: 'fb', name: 'Facebook & Messenger', category: 'social', price: 0.11, available: true },
    { id: 'tw', code: 'tw', slug: 'tw', name: 'Twitter / X', category: 'social', price: 0.05, available: true },
    { id: 'lf', code: 'lf', slug: 'lf', name: 'TikTok / Douyin', category: 'other', price: 0.05, available: true },
    { id: 'am', code: 'am', slug: 'am', name: 'Amazon', category: 'tech', price: 0.09, available: true },
    { id: 'ub', code: 'ub', slug: 'ub', name: 'Uber', category: 'rideshare', price: 0.10, available: true },
    { id: 'nf', code: 'nf', slug: 'nf', name: 'Netflix', category: 'streaming', price: 0.34, available: true },
    { id: 'wx', code: 'wx', slug: 'wx', name: 'Apple / iCloud', category: 'tech', price: 0.05, available: true },
    { id: 'ds', code: 'ds', slug: 'ds', name: 'Discord', category: 'gaming', price: 0.05, available: true },
    { id: 'fu', code: 'fu', slug: 'fu', name: 'Snapchat', category: 'other', price: 0.05, available: true },
    { id: 'ts', code: 'ts', slug: 'ts', name: 'PayPal Verification', category: 'other', price: 0.27, available: true },
    { id: 'wb', code: 'wb', slug: 'wb', name: 'WeChat / Crypto', category: 'other', price: 0.16, available: true }
  ];
};

// Resolver from user input (numeric legacy ID, ISO code, or country name) to ISO 2-letter code
export const resolveToVsnCountryCode = (countryInput: string, countriesList: any[] = []): string => {
  if (!countryInput) return 'US';
  const clean = countryInput.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(clean)) {
    return clean;
  }
  const lower = countryInput.trim().toLowerCase();
  const commonCountryMap: Record<string, string> = {
    'united states': 'US',
    'usa': 'US',
    'united kingdom': 'GB',
    'uk': 'GB',
    'canada': 'CA',
    'nigeria': 'NG',
    'portugal': 'PT',
    'france': 'FR',
    'germany': 'DE',
    'netherlands': 'NL',
    'brazil': 'BR',
    'india': 'IN',
    'indonesia': 'ID',
    'philippines': 'PH',
    'south africa': 'ZA',
    'ghana': 'GH',
    'kenya': 'KE',
    'poland': 'PL',
    'ukraine': 'UA',
    'vietnam': 'VN',
    'china': 'CN',
    'russia': 'RU',
    'turkey': 'TR',
    'thailand': 'TH',
    'italy': 'IT',
    'spain': 'ES',
    'mexico': 'MX',
    'australia': 'AU',
    // Dial code mappings
    '+1': 'US',
    '+44': 'GB',
    '+61': 'AU',
    '+7': 'RU',
    '+234': 'NG',
    '+49': 'DE',
    '+33': 'FR',
    '+31': 'NL',
    '+351': 'PT',
    '+55': 'BR',
    '+91': 'IN',
    '+62': 'ID',
    '+63': 'PH',
    '+27': 'ZA',
    '+233': 'GH',
    '+254': 'KE',
    '+48': 'PL',
    '+380': 'UA',
    '+84': 'VN',
    '+86': 'CN',
    '+90': 'TR',
    '+66': 'TH',
    '+39': 'IT',
    '+34': 'ES',
    '+52': 'MX',
    // Numeric country IDs
    '36': 'CA',
    '12': 'US',
    '16': 'GB',
    '19': 'NG',
    '43': 'DE',
    '77': 'FR',
    '48': 'NL',
    '73': 'BR',
    '22': 'IN',
    '6': 'ID',
    '4': 'PH',
    '31': 'ZA',
    '38': 'GH',
    '8': 'KE',
    '15': 'PL',
    '117': 'PT',
    '1': 'UA',
    '10': 'VN',
    '3': 'CN',
    '62': 'TR',
    '21': 'TH',
    '86': 'IT',
    '56': 'ES',
    '259': 'AU'
  };
  if (commonCountryMap[lower]) {
    return commonCountryMap[lower];
  }
  if (commonCountryMap[clean]) {
    return commonCountryMap[clean];
  }
  for (const c of countriesList) {
    if (String(c.id).toUpperCase() === clean || c.code?.toUpperCase() === clean || c.name?.toLowerCase() === lower || c.dial_code === countryInput) {
      return (c.id || c.code || 'US').toUpperCase();
    }
  }
  if (clean.startsWith('+')) {
    if (clean.startsWith('+1')) return 'US';
    if (clean.startsWith('+44')) return 'GB';
    if (clean.startsWith('+61')) return 'AU';
    if (clean.startsWith('+7')) return 'RU';
    if (clean.startsWith('+234')) return 'NG';
    if (clean.startsWith('+49')) return 'DE';
    if (clean.startsWith('+33')) return 'FR';
  }
  return clean.replace(/[^A-Z]/g, '').slice(0, 2) || 'US';
};

// Resolver from user input (slug, code, or name) to canonical VirtualSMS service ID
export const resolveToVsnServiceSlug = (serviceInput: string, servicesList: any[] = []): string => {
  if (!serviceInput) return 'tg';
  const clean = serviceInput.trim().toLowerCase();
  for (const s of servicesList) {
    if (s.id?.toLowerCase() === clean || s.code?.toLowerCase() === clean || s.slug?.toLowerCase() === clean || s.name?.toLowerCase() === clean) {
      return s.id || s.code || clean;
    }
  }
  const commonMap: Record<string, string> = {
    telegram: 'tg',
    tg: 'tg',
    whatsapp: 'wa',
    wa: 'wa',
    google: 'go',
    gmail: 'go',
    youtube: 'go',
    go: 'go',
    openai: 'dr',
    chatgpt: 'dr',
    dr: 'dr',
    oi: 'dr',
    tiktok: 'lf',
    douyin: 'lf',
    lf: 'lf',
    tk: 'lf',
    tt: 'lf',
    instagram: 'ig',
    threads: 'ig',
    ig: 'ig',
    facebook: 'fb',
    messenger: 'fb',
    fb: 'fb',
    twitter: 'tw',
    x: 'tw',
    tw: 'tw',
    netflix: 'nf',
    nf: 'nf',
    apple: 'wx',
    icloud: 'wx',
    wx: 'wx',
    ap: 'wx',
    discord: 'ds',
    ds: 'ds',
    snapchat: 'fu',
    fu: 'fu',
    sc: 'fu',
    paypal: 'ts',
    ts: 'ts',
    pp: 'ts',
    wechat: 'wb',
    wb: 'wb',
    binance: 'wb',
    bn: 'wb',
    amazon: 'am',
    am: 'am',
    uber: 'ub',
    ub: 'ub',
    tinder: 'oi',
    ti: 'oi',
    viber: 'vi',
    vi: 'vi',
    yahoo: 'mb',
    mb: 'mb'
  };
  return commonMap[clean] || clean;
};

// Generate tier price options
// Generate tier price options with ZERO markup for VirtualSMSNumbers
export const generateVsnPriceOptions = (
  providerCost: number,
  settings: VirtualNumberPricingSettings,
  isOwner: boolean
) => {
  const pCost = Math.round(Number(providerCost) || 0);
  if (pCost <= 0) return [];

  // Temporarily disable ALL profit margins and markups for VirtualSMSNumbers.
  // Customers see the converted provider cost only, with no additional profit percentage,
  // fixed fee, tier markup, or hidden charge.
  // Both Standard Line and Fast Priority options use the exact documented provider price.
  const defaultTiers = [
    { id: 'opt_1', name: 'Standard Line', badge: 'Standard', desc: 'Direct carrier routing (Exact provider cost)' },
    { id: 'opt_2', name: 'Fast Priority', badge: 'Fast', desc: 'Direct carrier routing (Exact provider cost)' }
  ];

  return defaultTiers.map((tierMeta, i) => {
    const opt: any = {
      optionId: tierMeta.id,
      tierIndex: i,
      tierName: tierMeta.name,
      badge: tierMeta.badge,
      description: tierMeta.desc,
      customerPrice: pCost, // Exact converted provider cost, ZERO markup
      currency: 'NGN'
    };

    if (isOwner) {
      opt.providerCost = pCost;
      opt.markup = 0;
      opt.profit = 0;
      opt.marginPercent = 0;
    }

    return opt;
  });
};

/**
 * Dedicated VirtualSMSNumbers Webhook Handler
 * Endpoint: POST /hooks/virtualsmsnumbers
 * 
 * Requirements:
 * 1. Accept JSON webhook requests from VirtualSMSNumbers.
 * 2. Preserve raw request body for HMAC-SHA256 signature verification.
 * 3. Read the X-VSN-Signature header.
 * 4. Verify signature using server environment variable VSN_WEBHOOK_SECRET.
 * 5. Reject invalid signatures with HTTP 401.
 * 6. Reject webhook timestamps older than 5 minutes.
 * 7. Parse valid webhook events.
 * 8. Return HTTP 200 for successfully processed events.
 * 9. Never expose VSN_WEBHOOK_SECRET or any API key to the frontend.
 */
export const handleVirtualSMSNumbersWebhook = async (
  req: express.Request,
  res: express.Response,
  db: Firestore | null
) => {
  try {
    const rawSignatureHeader = (
      req.headers['x-vsn-signature'] ||
      req.headers['x-signature'] ||
      req.get('X-VSN-Signature') ||
      req.get('x-vsn-signature') ||
      ''
    ).toString().trim();

    // 1. Signature presence check: Reject missing signature with 401
    if (!rawSignatureHeader) {
      console.warn('[VirtualSMSNumbers Webhook] Rejected: Missing X-VSN-Signature header.');
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Missing X-VSN-Signature header.'
      });
    }

    // 2. Secret presence check: Verify using server environment variable VSN_WEBHOOK_SECRET
    const webhookSecret = (process.env.VSN_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      console.warn('[VirtualSMSNumbers Webhook] Rejected: VSN_WEBHOOK_SECRET is not configured on server.');
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Webhook verification secret not configured on server.'
      });
    }

    // 3. Preserve raw request body for HMAC-SHA256 signature verification
    const rawBodyBuffer: Buffer = (req as any).rawBody || Buffer.from(
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {})
    );
    const rawBodyStr = rawBodyBuffer.toString('utf8');

    // 4. Extract timestamp and signature hash
    // Standard formats: "t=1727900000,v1=abcdef..." or "t=1727900000,s=..." or raw hex "abcdef..."
    let timestampValue: string | null = null;
    let signatureHash = rawSignatureHeader;

    if (rawSignatureHeader.includes('t=') || rawSignatureHeader.includes('v1=') || rawSignatureHeader.includes('s=')) {
      const parts = rawSignatureHeader.split(/[,;]\s*/);
      for (const part of parts) {
        const [k, ...vArr] = part.split('=');
        const key = k.trim().toLowerCase();
        const val = vArr.join('=').trim();
        if (key === 't') {
          timestampValue = val;
        } else if (key === 'v1' || key === 's' || key === 'sha256') {
          signatureHash = val;
        }
      }
    } else {
      signatureHash = rawSignatureHeader.replace(/^sha256=/i, '').trim();
    }

    // Fallback timestamp extraction from headers or payload
    if (!timestampValue) {
      const tsHeader = (
        req.headers['x-vsn-timestamp'] ||
        req.headers['x-timestamp'] ||
        req.headers['x-webhook-timestamp'] ||
        req.get('X-VSN-Timestamp') ||
        ''
      ).toString().trim();
      if (tsHeader) {
        timestampValue = tsHeader;
      } else if (req.body && (req.body.timestamp || req.body.created_at || req.body.event_timestamp || req.body.time)) {
        timestampValue = String(req.body.timestamp || req.body.created_at || req.body.event_timestamp || req.body.time).trim();
      }
    }

    // 5. Reject webhook timestamps older than 5 minutes (300 seconds)
    if (timestampValue) {
      let eventTimeMs = 0;
      const numTs = Number(timestampValue);
      if (!isNaN(numTs) && numTs > 0) {
        eventTimeMs = numTs < 1e11 ? numTs * 1000 : numTs;
      } else {
        const parsed = Date.parse(timestampValue);
        if (!isNaN(parsed) && parsed > 0) {
          eventTimeMs = parsed;
        }
      }

      if (eventTimeMs > 0) {
        const ageMs = Date.now() - eventTimeMs;
        const maxAgeMs = 5 * 60 * 1000; // 5 minutes
        if (ageMs > maxAgeMs || ageMs < -maxAgeMs) {
          console.warn(`[VirtualSMSNumbers Webhook] Rejected: Timestamp older than 5 minutes (age: ${Math.round(ageMs / 1000)}s).`);
          return res.status(401).json({
            success: false,
            error: 'Unauthorized: Webhook timestamp older than 5 minutes.'
          });
        }
      }
    }

    // 6. Compute HMAC-SHA256 signature verification
    const cleanSig = signatureHash.trim().toLowerCase();
    const candidatePayloads: string[] = [];
    if (timestampValue) {
      candidatePayloads.push(`${timestampValue}.${rawBodyStr}`);
      candidatePayloads.push(`${timestampValue}${rawBodyStr}`);
    }
    candidatePayloads.push(rawBodyStr);

    let signatureValid = false;
    for (const testPayload of candidatePayloads) {
      const computedHex = crypto.createHmac('sha256', webhookSecret).update(testPayload).digest('hex').toLowerCase();
      if (computedHex.length === cleanSig.length) {
        try {
          if (crypto.timingSafeEqual(Buffer.from(computedHex), Buffer.from(cleanSig))) {
            signatureValid = true;
            break;
          }
        } catch {
          // continue
        }
      }
    }

    if (!signatureValid) {
      console.warn('[VirtualSMSNumbers Webhook] Rejected: Invalid HMAC-SHA256 signature.');
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid signature.'
      });
    }

    // 7. Parse valid webhook event
    let payload: any = {};
    try {
      payload = typeof req.body === 'object' && req.body !== null ? req.body : JSON.parse(rawBodyStr || '{}');
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid JSON payload.' });
    }

    const eventName = (payload.event || payload.type || payload.action || payload.status || '').toString().toLowerCase();
    console.log(`[VirtualSMSNumbers Webhook] Verified event received: "${eventName}"`);

    // 8. Process valid webhook event in Firestore
    if (db) {
      const dataObj = (payload.data && typeof payload.data === 'object') ? payload.data : payload;
      const providerActivationId = (
        dataObj.activation_id ||
        dataObj.activationId ||
        dataObj.id ||
        dataObj.order_id ||
        dataObj.orderId ||
        payload.activation_id ||
        payload.id ||
        ''
      ).toString().trim();

      const code = (dataObj.code || dataObj.otp || dataObj.sms_code || dataObj.smsCode || payload.code || '').toString().trim();
      const smsText = (dataObj.text || dataObj.sms || dataObj.message || payload.text || payload.sms || '').toString().trim();
      const statusUpper = (dataObj.status || payload.status || '').toString().toUpperCase();

      if (providerActivationId) {
        let orderDocId = '';
        let orderData: any = null;

        const qSnap1 = await getDocs(query(collection(db, 'virtual_number_orders'), where('providerOrderId', '==', providerActivationId)));
        if (!qSnap1.empty) {
          orderDocId = qSnap1.docs[0].id;
          orderData = qSnap1.docs[0].data();
        } else {
          const qSnap2 = await getDocs(query(collection(db, 'virtual_number_orders'), where('providerActivationId', '==', providerActivationId)));
          if (!qSnap2.empty) {
            orderDocId = qSnap2.docs[0].id;
            orderData = qSnap2.docs[0].data();
          } else {
            const directSnap = await getDoc(doc(db, 'virtual_number_orders', providerActivationId));
            if (directSnap.exists()) {
              orderDocId = directSnap.id;
              orderData = directSnap.data();
            }
          }
        }

        if (orderDocId && orderData) {
          const nowIso = new Date().toISOString();
          const isSmsReceived = Boolean(code) || eventName.includes('received') || statusUpper === 'RECEIVED' || statusUpper === 'SMS_RECEIVED' || statusUpper === 'SUCCESS' || statusUpper === 'COMPLETED';

          if (isSmsReceived) {
            const updates: Record<string, any> = {
              status: 'RECEIVED',
              receivedAt: nowIso,
              updatedAt: nowIso
            };
            if (code) updates.code = code;
            if (smsText) updates.smsText = smsText;

            await updateDoc(doc(db, 'virtual_number_orders', orderDocId), updates);

            try {
              const pRef = doc(db, 'purchases', orderDocId);
              const pSnap = await getDoc(pRef);
              if (pSnap.exists()) {
                await updateDoc(pRef, {
                  status: 'completed',
                  fulfillmentData: {
                    ...(pSnap.data().fulfillmentData || {}),
                    code: code || pSnap.data().fulfillmentData?.code,
                    smsText: smsText || pSnap.data().fulfillmentData?.smsText,
                    completedAt: nowIso
                  }
                });
              }
            } catch (err: any) {
              console.warn('[VirtualSMSNumbers Webhook] Purchases sync notice:', err.message);
            }

            console.log(`[VirtualSMSNumbers Webhook] Order ${orderDocId} updated with received SMS code.`);

            // Dispatch safe email notification: OTP is ready in dashboard (without exposing the raw code in the email)
            if (orderData.userEmail) {
              sendOtpAvailableNotificationEmail({
                to: orderData.userEmail,
                serviceName: orderData.service || orderData.serviceSlug || 'Virtual Number',
                country: orderData.country || orderData.countryCode || 'Global',
                phoneNumber: orderData.phoneNumber || '',
                orderId: orderDocId,
                db
              }).catch((e) => console.warn('[EmailService] Webhook OTP available email notice:', e?.message));
            }
          } else if (eventName.includes('expired') || eventName.includes('timeout') || statusUpper === 'EXPIRED') {
            if (!orderData.refunded && orderData.status !== 'RECEIVED' && !orderData.code) {
              const refundAmount = Number(orderData.price || orderData.totalCharge || 0);
              const userRef = doc(db, 'users', orderData.userId);
              const refundTxId = `REF-VSN-${Date.now()}`;

              await runTransaction(db, async (tx) => {
                const uSnap = await tx.get(userRef);
                if (uSnap.exists()) {
                  const curBal = Number(uSnap.data().walletBalance || 0);
                  tx.update(userRef, { walletBalance: curBal + refundAmount });
                }
                tx.update(doc(db, 'virtual_number_orders', orderDocId), {
                  status: 'EXPIRED',
                  refunded: true,
                  refundedAt: nowIso,
                  updatedAt: nowIso
                });
                tx.set(doc(db, 'transactions', refundTxId), {
                  id: refundTxId,
                  userId: orderData.userId,
                  userEmail: orderData.userEmail || '',
                  type: 'refund',
                  amount: refundAmount,
                  currency: 'NGN',
                  status: 'completed',
                  description: `Automatic Refund: Expired Virtual Number activation (${orderDocId})`,
                  metadata: { orderId: orderDocId, providerActivationId, provider: 'VirtualSMSNumbers' },
                  createdAt: nowIso
                });
              });

              if (orderData.userEmail) {
                sendRefundSuccessEmail({
                  to: orderData.userEmail,
                  amount: refundAmount,
                  reason: 'Activation expired without receiving an SMS code (Webhook)',
                  orderId: orderDocId,
                  db
                }).catch((e) => console.warn('[EmailService] Webhook refund email notice:', e?.message));
              }

              console.log(`[VirtualSMSNumbers Webhook] Order ${orderDocId} expired; refunded ₦${refundAmount} to user ${orderData.userId}`);
            } else {
              await updateDoc(doc(db, 'virtual_number_orders', orderDocId), {
                status: 'EXPIRED',
                updatedAt: nowIso
              });
            }
          } else if (eventName.includes('cancel') || statusUpper === 'CANCELLED') {
            await updateDoc(doc(db, 'virtual_number_orders', orderDocId), {
              status: 'CANCELLED',
              updatedAt: nowIso
            });
          }
        }
      }
    }

    // 9. Return HTTP 200 for successfully processed events
    return res.status(200).json({
      success: true,
      received: true,
      event: eventName || 'processed'
    });

  } catch (err: any) {
    console.error('[VirtualSMSNumbers Webhook] Processing error:', err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error processing webhook'
    });
  }
};

// Express handler adapter
export const handleVirtualSMSNumbersGateway = async (
  req: express.Request,
  res: express.Response,
  db: Firestore | null,
  firebaseProjectId: string,
  verifyFirebaseIdToken: (authHeader: string | undefined, projectId: string) => Promise<string | null> | string | null,
  explicitAction?: string
) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const method = req.method;
    const action = (explicitAction || req.query.action || req.body.action || '').toString().toLowerCase();

    if (!action) {
      return res.status(400).json({ success: false, error: 'Action parameter or subpath is required (e.g. servers, countries, services, price, buy, status, cancel, orders, balance, webhook).' });
    }

    const { apiKey, hasApiKey, eurToNgnRate } = getVirtualSMSNumbersConfig();

    const isOwnerRequest = async (): Promise<boolean> => {
      try {
        const authHeader = req.headers.authorization;
        const authUid = authHeader ? await verifyFirebaseIdToken(authHeader, firebaseProjectId) : null;
        if (!authUid) {
          return false;
        }
        if (isAuthorizedOwnerUid(authUid)) {
          return true;
        }
        if (db) {
          const userRef = doc(db, 'users', authUid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const udata = userSnap.data();
            const uemail = (udata.email || '').toString().toLowerCase().trim();
            if (isAuthorizedOwnerEmail(uemail) || isAuthorizedOwnerUid(udata.uid) || udata.role === 'owner' || udata.role === 'admin') {
              return true;
            }
          }
        }
      } catch (err) {
        console.error('[VirtualSMSNumbers] isOwnerRequest notice:', err);
      }
      return false;
    };

    // Enforce auth strictly via cryptographically verified Firebase token on stateful actions
    const statefulActions = ['buy', 'cancel', 'status', 'orders', 'complete'];
    if (statefulActions.includes(action)) {
      const authHeader = req.headers.authorization;
      const authUid = authHeader ? await verifyFirebaseIdToken(authHeader, firebaseProjectId) : null;
      if (!authUid) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Valid user authentication is required.' });
      }
      (req as any).authUid = authUid;
    }

    // --- 1. WEBHOOK ENDPOINT (POST /hooks/virtualsmsnumbers) ---
    if (action === 'webhook') {
      return handleVirtualSMSNumbersWebhook(req, res, db);
    }

    // --- 2. GET REQUESTS ---
    if (method === 'GET') {
      // 2a. SERVERS
      if (action === 'servers') {
        const servers = [
          { id: 'all1', name: 'Global Direct Pool (225 Countries)', region: 'Global' },
          { id: 'usa1', name: 'USA & North America Dedicated Pool', region: 'USA' }
        ];
        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          hasApiKey,
          servers
        });
      }

      // 2b. COUNTRIES
      if (action === 'countries') {
        const server = (req.query.server || '').toString().toLowerCase();
        const vsnCountries = await getVsnCountriesList();

        let filtered = vsnCountries;
        if (server === 'usa1' || server === 'usa') {
          filtered = vsnCountries.filter((c: any) => c.code === 'US' || c.code === 'CA' || c.region === 'North America');
        }

        const mapped = filtered.map((c: any) => ({
          id: (c.id || c.code || 'US').toUpperCase(),
          code: c.dial_code || c.code || '+1',
          dial_code: c.dial_code || c.code || '+1',
          name: c.name,
          flag: c.flag || '🌐',
          region: c.region || 'Global'
        }));

        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          hasApiKey,
          countries: mapped
        });
      }

      // 2c. SERVICES
      if (action === 'services') {
        const vsnServices = await getVsnServicesList();
        const mapped = vsnServices.map((s: any) => ({
          id: s.slug || s.code,
          code: s.code,
          slug: s.slug,
          name: s.name,
          category: s.category || 'general'
        }));

        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          hasApiKey,
          services: mapped
        });
      }

      // 2d. PRICE
      if (action === 'price') {
        const rawCountry = (req.query.country || '').toString();
        const rawService = (req.query.service || '').toString();

        if (!rawService) {
          return res.status(400).json({ success: false, error: 'Service parameter is required.' });
        }

        await loadPricingSettingsFromDb(db);
        const vsnCountries = await getVsnCountriesList();
        const vsnServices = await getVsnServicesList();
        const cleanService = resolveToVsnServiceSlug(rawService, vsnServices);
        const isCheapestQuery = !rawCountry || rawCountry.toLowerCase() === 'cheapest' || rawCountry.toLowerCase() === 'cheapest_available' || rawCountry.toLowerCase() === 'any';
        const countryIso = isCheapestQuery ? '' : resolveToVsnCountryCode(rawCountry, vsnCountries);

        let resolvedCountry = countryIso || 'GB';
        const initialMatched = vsnCountries.find((c: any) => c.code?.toUpperCase() === resolvedCountry || String(c.id) === resolvedCountry);
        let resolvedCountryName = initialMatched?.name || (resolvedCountry === 'GB' ? 'United Kingdom' : (resolvedCountry === 'US' ? 'United States' : resolvedCountry));
        let resolvedFlag = initialMatched?.flag || '🌐';
        let resolvedDialCode = initialMatched?.dial_code || '+44';

        let providerCostNgn = 0;
        let providerCostUsd = 0;
        let stock = 0;
        let successRate = 0.95;
        let isAvailable = false;
        let providerErrorMessage = '';

        const usdToNgnRate = Number(process.env.USD_TO_NGN_RATE) || 1650;

        if (isCheapestQuery) {
          const candidateCountries = ['GB', 'CA', 'ID', 'PH', 'IN', 'PL', 'DE', 'NL', 'US', 'FR', 'BR'];
          let lowestPriceUsd = Infinity;
          let bestCountryData: any = null;

          const lookups = candidateCountries.map(async (cCode) => {
            try {
              const pRes = await queryVirtualSMSNumbers('/price', {
                service: cleanService,
                country: cCode,
                include_voip: true
              });
              if (pRes?.success && pRes.price > 0) {
                return pRes;
              }
            } catch {}
            return null;
          });

          const settled = await Promise.all(lookups);
          for (const item of settled) {
            if (item && Number(item.price) < lowestPriceUsd) {
              lowestPriceUsd = Number(item.price);
              bestCountryData = item;
            }
          }

          if (bestCountryData && lowestPriceUsd < Infinity) {
            providerCostUsd = lowestPriceUsd;
            providerCostNgn = Math.round(providerCostUsd * usdToNgnRate);
            stock = 50;
            isAvailable = true;
            resolvedCountry = (bestCountryData.country || 'GB').toUpperCase();
            const matched = vsnCountries.find((c: any) => c.code?.toUpperCase() === resolvedCountry || String(c.id) === resolvedCountry);
            resolvedCountryName = matched?.name || bestCountryData.country_name || resolvedCountry;
            resolvedFlag = matched?.flag || resolvedFlag;
            resolvedDialCode = matched?.dial_code || resolvedDialCode;
          } else {
            stock = 0;
            isAvailable = false;
            providerErrorMessage = `Service ${cleanService} is currently not available in candidate countries.`;
          }
        } else {
          try {
            const priceRes = await queryVirtualSMSNumbers('/price', {
              service: cleanService,
              country: countryIso,
              include_voip: true
            });

            if (priceRes?.success && priceRes.price > 0) {
              providerCostUsd = Number(priceRes.price);
              providerCostNgn = Math.round(providerCostUsd * usdToNgnRate);
              stock = 50;
              isAvailable = true;
              resolvedCountry = (priceRes.country || countryIso).toUpperCase();
              const matched = vsnCountries.find((c: any) => c.code?.toUpperCase() === resolvedCountry || String(c.id) === resolvedCountry);
              resolvedCountryName = matched?.name || priceRes.country_name || resolvedCountryName;
              resolvedFlag = matched?.flag || resolvedFlag;
              resolvedDialCode = matched?.dial_code || resolvedDialCode;
            } else {
              stock = 0;
              isAvailable = false;
              const sName = vsnServices.find((s: any) => s.id === cleanService || s.code === cleanService || s.slug === cleanService)?.name || cleanService;
              providerErrorMessage = `No numbers currently in stock for ${sName} in ${resolvedCountryName}. Try selecting Cheapest available or another country (e.g. United Kingdom, Canada, Poland).`;
            }
          } catch (err: any) {
            stock = 0;
            isAvailable = false;
            const sName = vsnServices.find((s: any) => s.id === cleanService || s.code === cleanService || s.slug === cleanService)?.name || cleanService;
            providerErrorMessage = `No numbers currently in stock for ${sName} in ${resolvedCountryName}. Try selecting Cheapest available or another country (e.g. United Kingdom, Canada, Poland).`;
          }
        }

        const isOwner = await isOwnerRequest();
        
        // Check if owner configured custom selling price for this service and country
        const { hasCustomPrice, customPrice } = getCustomPriceForServiceCountry(cleanService, resolvedCountry, cachedPricingSettings.customPrices);
        const effectiveSellingPrice = (hasCustomPrice && customPrice !== null && customPrice > 0)
          ? customPrice
          : providerCostNgn;
        const profitNgn = Math.max(0, effectiveSellingPrice - providerCostNgn);

        const options = (isAvailable || (hasCustomPrice && effectiveSellingPrice > 0))
          ? generateVsnPriceOptions(effectiveSellingPrice, cachedPricingSettings, isOwner).map(opt => ({
              ...opt,
              customerPrice: effectiveSellingPrice,
              markup: isOwner ? profitNgn : opt.markup,
              profit: isOwner ? profitNgn : opt.profit
            }))
          : [];

        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          hasApiKey,
          available: isAvailable,
          resolvedCountry,
          resolvedCountryName,
          resolvedFlag,
          resolvedDialCode,
          isCheapest: isCheapestQuery,
          options,
          priceOptions: options,
          customerPrice: effectiveSellingPrice,
          totalPrice: effectiveSellingPrice,
          price: effectiveSellingPrice,
          effectiveSellingPrice,
          providerCost: providerCostNgn,
          providerCostEur: providerCostUsd,
          providerCostUsd,
          availableStock: stock,
          successRate,
          currency: 'NGN',
          markup: profitNgn,
          profit: profitNgn,
          hasCustomPrice,
          customPrice: hasCustomPrice ? effectiveSellingPrice : null,
          minSellingPrice: providerCostNgn,
          error: isAvailable ? null : providerErrorMessage
        });
      }

      // 2e. PRICING SETTINGS (Owner)
      if (action === 'pricing-settings') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }
        await loadPricingSettingsFromDb(db, true);
        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          settings: {
            ...cachedPricingSettings,
            eurToNgnRate: cachedPricingSettings.eurToNgnRate || eurToNgnRate
          }
        });
      }

      // 2e2. CUSTOM PRICES LIST (Owner)
      if (action === 'custom-prices' || action === 'get-custom-prices') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }
        await loadPricingSettingsFromDb(db, true);
        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          customPrices: cachedPricingSettings.customPrices || {},
          customPriceDetails: cachedPricingSettings.customPriceDetails || {}
        });
      }

      // 2f. PROVIDER BALANCE (Owner)
      if (action === 'balance') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }

        if (!hasApiKey) {
          return res.json({
            success: true,
            provider: 'VirtualSMSNumbers',
            hasApiKey: false,
            message: 'VSN_API_KEY is not configured yet. Add VSN_API_KEY to server environment.'
          });
        }

        try {
          const balanceRes = await queryVirtualSMSNumbers('/customer/balance').catch(async () => {
            return await queryVirtualSMSNumbers('/balance');
          });
          const accountRes = await queryVirtualSMSNumbers('/me').catch(() => null);
          return res.json({
            success: true,
            provider: 'VirtualSMSNumbers',
            hasApiKey: true,
            balanceEur: balanceRes.balance || (balanceRes.balance_cents ? balanceRes.balance_cents / 100 : 0),
            balanceUsd: balanceRes.balance || (balanceRes.balance_cents ? balanceRes.balance_cents / 100 : 0),
            balanceCents: balanceRes.balance_cents,
            canPurchase: balanceRes.can_purchase !== false,
            requiresTopUp: Boolean(balanceRes.requires_top_up),
            accountEmail: accountRes?.email || 'zenethubofficial@gmail.com'
          });
        } catch (err: any) {
          return res.status(500).json({ success: false, error: err.message });
        }
      }

      // 2g. STATUS CHECK / LONG POLL
      if (action === 'status') {
        const orderId = (req.query.order_id || req.query.orderId || req.query.id || req.body?.order_id || req.body?.orderId || req.body?.id || '').toString();
        const authUid = (req as any).authUid;

        if (!orderId || !db) {
          return res.status(400).json({ success: false, error: 'Order ID is required.' });
        }

        const orderRef = doc(db, 'virtual_number_orders', orderId);
        const orderSnap = await getDoc(orderRef);

        if (!orderSnap.exists()) {
          return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        const orderData = orderSnap.data();
        if (orderData.userId !== authUid && !(await isOwnerRequest())) {
          return res.status(403).json({ success: false, error: 'Forbidden' });
        }

        const createdAtMs = orderData.createdAtMs || (orderData.createdAt ? new Date(orderData.createdAt).getTime() : Date.now());
        const refundAvailableAtMs = orderData.refundAvailableAtMs || (createdAtMs + 15 * 60 * 1000);
        const nowMs = Date.now();
        const remainingRefundMs = Math.max(0, refundAvailableAtMs - nowMs);
        const remainingRefundSeconds = Math.ceil(remainingRefundMs / 1000);
        const isRefundEligible = orderData.status === 'WAITING' && !orderData.code && !orderData.refunded && remainingRefundSeconds === 0;
        const cleanPhone = String(orderData.phoneNumber || '').replace(/[^\d]/g, '');

        // 1. If already code received / completed
        if (orderData.status === 'RECEIVED' || orderData.status === 'COMPLETED' || orderData.code) {
          return res.json({
            success: true,
            status: 'RECEIVED',
            code: orderData.code || '',
            smsText: orderData.smsText || '',
            refundAvailableAtMs,
            remainingRefundSeconds: 0,
            isRefundEligible: false,
            order: {
              ...orderData,
              phoneNumber: cleanPhone,
              refundAvailableAtMs,
              remainingRefundSeconds: 0,
              isRefundEligible: false
            }
          });
        }

        // 2. If already cancelled / refunded
        if (orderData.status === 'CANCELLED' || orderData.status === 'EXPIRED' || orderData.refunded) {
          return res.json({
            success: true,
            status: orderData.status || 'CANCELLED',
            code: '',
            smsText: '',
            refunded: true,
            refundAvailableAtMs,
            remainingRefundSeconds: 0,
            isRefundEligible: false,
            order: {
              ...orderData,
              phoneNumber: cleanPhone,
              refundAvailableAtMs,
              remainingRefundSeconds: 0,
              isRefundEligible: false
            }
          });
        }

        // 3. For WAITING orders: check upstream provider API
        if (orderData.status === 'WAITING' && orderData.providerOrderId && hasApiKey) {
          const orderAgeMs = nowMs - createdAtMs;
          const isPast20Min = orderAgeMs >= 20 * 60 * 1000;

          try {
            const waitSeconds = Math.min(Math.max(Number(req.query.wait) || 0, 0), 20);
            const upstreamStatus = await queryVirtualSMSNumbers(`/customer/order/${orderData.providerOrderId}`, {
              wait: waitSeconds
            }, 'GET', (waitSeconds + 5) * 1000).catch(async () => {
              return await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}`, {
                wait: waitSeconds
              }, 'GET', (waitSeconds + 5) * 1000);
            });

            if (upstreamStatus) {
              const dataObj = upstreamStatus.data || upstreamStatus;
              const uStatus = String(dataObj.status || upstreamStatus.status || '').toLowerCase();
              let extractedCode = dataObj.code || upstreamStatus.code || null;
              let extractedText = dataObj.smsText || dataObj.sms_text || dataObj.text || upstreamStatus.smsText || '';

              const messagesList = Array.isArray(dataObj.messages)
                ? dataObj.messages
                : (Array.isArray(upstreamStatus.messages) ? upstreamStatus.messages : []);

              if (!extractedCode && messagesList.length > 0) {
                extractedCode = messagesList[0].code || null;
                extractedText = messagesList[0].content || messagesList[0].text || messagesList[0].message || '';
              }

              if (!extractedCode && extractedText) {
                const match = extractedText.match(/\b\d{4,8}\b/);
                if (match) {
                  extractedCode = match[0];
                }
              }

              const isReceived = uStatus === 'completed' || Boolean(upstreamStatus.sms_received) || uStatus === 'code_received' || uStatus === 'received' || uStatus === 'success' || uStatus === '2' || Boolean(extractedCode);

              // Code received = successful order = cancellation and refund permanently disabled!
              if (isReceived && extractedCode) {
                const nowIso = new Date().toISOString();
                await updateDoc(orderRef, {
                  status: 'RECEIVED',
                  code: extractedCode,
                  smsText: extractedText || `Verification code: ${extractedCode}`,
                  receivedAt: nowIso,
                  updatedAt: nowIso
                });

                // Dispatch safe email notification: OTP is ready in dashboard (without exposing the raw code in the email)
                const targetEmail = (orderData.userEmail || '').trim();
                if (targetEmail) {
                  sendOtpAvailableNotificationEmail({
                    to: targetEmail,
                    serviceName: orderData.service || orderData.serviceSlug || 'Virtual Number',
                    country: orderData.country || orderData.countryCode || 'Global',
                    phoneNumber: cleanPhone,
                    orderId: orderData.orderId || orderId,
                    db
                  }).catch((e) => console.warn('[EmailService] OTP available email notice:', e?.message));
                }

                return res.json({
                  success: true,
                  status: 'RECEIVED',
                  code: extractedCode,
                  smsText: extractedText || `Verification code: ${extractedCode}`,
                  refundAvailableAtMs,
                  remainingRefundSeconds: 0,
                  isRefundEligible: false,
                  order: {
                    ...orderData,
                    phoneNumber: cleanPhone,
                    status: 'RECEIVED',
                    code: extractedCode,
                    smsText: extractedText,
                    refundAvailableAtMs,
                    remainingRefundSeconds: 0,
                    isRefundEligible: false
                  }
                });
              }

              // Automatic 20-minute timeout:
              // If no code is received after 20 minutes, automatically attempt provider cancellation and refund
              if (isPast20Min) {
                let providerCancelConfirmed = false;
                try {
                  const cancelRes = await queryVirtualSMSNumbers(`/customer/cancel/${orderData.providerOrderId}`, {}, 'POST').catch(async () => {
                    return await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}/cancel`, {}, 'POST');
                  });
                  if (cancelRes && (cancelRes.success !== false && !cancelRes.error)) {
                    providerCancelConfirmed = true;
                  }
                } catch (cancelErr: any) {
                  const msg = (cancelErr.message || '').toLowerCase();
                  if (msg.includes('expired') || msg.includes('cancel') || msg.includes('not found') || cancelErr.status === 404 || cancelErr.status === 400) {
                    providerCancelConfirmed = true;
                  }
                }

                if (providerCancelConfirmed) {
                  const nowIso = new Date().toISOString();
                  const refundAmount = Number(orderData.price || orderData.customerPrice || 0);
                  const userRef = doc(db, 'users', orderData.userId);
                  const refundTxId = `REF-VSN-${orderData.orderId || orderId}`;

                  await runTransaction(db, async (tx) => {
                    const oSnap = await tx.get(orderRef);
                    if (!oSnap.exists()) return;
                    const oData = oSnap.data();
                    // Race-condition guard: never refund if code arrived or already refunded!
                    if (oData.refunded || oData.status === 'RECEIVED' || oData.code) {
                      return;
                    }
                    const uSnap = await tx.get(userRef);
                    if (uSnap.exists()) {
                      const uD = uSnap.data();
                      const cur = Math.max(Number(uD.walletBalance || 0), Number(uD.balance || 0));
                      const newBal = cur + refundAmount;
                      tx.update(userRef, { walletBalance: newBal, balance: newBal, updatedAt: nowIso });
                      tx.set(doc(db, 'wallets', orderData.userId), { userId: orderData.userId, walletBalance: newBal, balance: newBal, updatedAt: nowIso }, { merge: true });
                    }
                    tx.update(orderRef, {
                      status: 'EXPIRED',
                      refunded: true,
                      refundedAt: nowIso,
                      cancelReason: '20_minute_timeout',
                      updatedAt: nowIso
                    });
                    tx.set(doc(db, 'transactions', refundTxId), {
                      id: refundTxId,
                      userId: orderData.userId,
                      userEmail: orderData.userEmail || '',
                      type: 'refund',
                      amount: refundAmount,
                      currency: 'NGN',
                      status: 'completed',
                      description: `Automatic 20-Minute Timeout Refund: Virtual Number ${orderData.phoneNumber || orderId}`,
                      metadata: { orderId, providerActivationId: orderData.providerOrderId, provider: 'VirtualSMSNumbers' },
                      createdAt: nowIso
                    });
                  });

                  if (orderData.userEmail) {
                    sendRefundSuccessEmail({
                      to: orderData.userEmail,
                      amount: refundAmount,
                      reason: '20-Minute Waiting Timeout Elapsed (No SMS received)',
                      orderId: orderData.orderId || orderId,
                      db
                    }).catch((e) => console.warn('[EmailService] Timeout refund email notice:', e?.message));
                  }

                  return res.json({
                    success: true,
                    status: 'EXPIRED',
                    message: '20-minute waiting period elapsed without receiving an SMS code. Order cancelled and full refund credited to your wallet.',
                    refunded: true,
                    order: { ...orderData, status: 'EXPIRED', refunded: true }
                  });
                }
              }

              // Upstream reported expired or cancelled before 20 minutes
              if (uStatus === 'expired' || uStatus === 'refunded' || uStatus === 'canceled' || uStatus === 'cancelled' || uStatus === 'timeout' || uStatus === '3' || uStatus === '4') {
                const nowIso = new Date().toISOString();
                const refundAmount = Number(orderData.price || orderData.customerPrice || 0);
                const userRef = doc(db, 'users', orderData.userId);
                const refundTxId = `REF-VSN-${orderData.orderId || orderId}`;

                await runTransaction(db, async (tx) => {
                  const oSnap = await tx.get(orderRef);
                  if (!oSnap.exists()) return;
                  const oData = oSnap.data();
                  if (oData.refunded || oData.status === 'RECEIVED' || oData.code) {
                    return;
                  }
                  const uSnap = await tx.get(userRef);
                  if (uSnap.exists()) {
                    const uD = uSnap.data();
                    const cur = Math.max(Number(uD.walletBalance || 0), Number(uD.balance || 0));
                    const newBal = cur + refundAmount;
                    tx.update(userRef, { walletBalance: newBal, balance: newBal, updatedAt: nowIso });
                    tx.set(doc(db, 'wallets', orderData.userId), { userId: orderData.userId, walletBalance: newBal, balance: newBal, updatedAt: nowIso }, { merge: true });
                  }
                  tx.update(orderRef, {
                    status: 'CANCELLED',
                    refunded: true,
                    refundedAt: nowIso,
                    cancelReason: 'carrier_cancelled',
                    updatedAt: nowIso
                  });
                  tx.set(doc(db, 'transactions', refundTxId), {
                    id: refundTxId,
                    userId: orderData.userId,
                    userEmail: orderData.userEmail || '',
                    type: 'refund',
                    amount: refundAmount,
                    currency: 'NGN',
                    status: 'completed',
                    description: `Carrier Cancellation Refund: Virtual Number ${orderData.phoneNumber || orderId}`,
                    metadata: { orderId, providerActivationId: orderData.providerOrderId, provider: 'VirtualSMSNumbers' },
                    createdAt: nowIso
                  });
                });

                if (orderData.userEmail) {
                  sendRefundSuccessEmail({
                    to: orderData.userEmail,
                    amount: refundAmount,
                    reason: 'Carrier cancelled number activation (no SMS received)',
                    orderId: orderData.orderId || orderId,
                    db
                  }).catch((e) => console.warn('[EmailService] Carrier cancellation refund email notice:', e?.message));
                }

                return res.json({
                  success: true,
                  status: 'CANCELLED',
                  message: 'Activation expired without receiving an SMS code. Full refund credited to your wallet.',
                  refunded: true,
                  order: { ...orderData, status: 'CANCELLED', refunded: true }
                });
              }
            }
          } catch (pollErr: any) {
            console.warn('[VirtualSMSNumbers Status Poll Notice]:', pollErr.message);
          }
        }

        return res.json({
          success: true,
          status: orderData.status || 'WAITING',
          code: orderData.code || '',
          smsText: orderData.smsText || '',
          refundAvailableAtMs,
          remainingRefundSeconds,
          isRefundEligible,
          order: {
            ...orderData,
            phoneNumber: cleanPhone,
            refundAvailableAtMs,
            remainingRefundSeconds,
            isRefundEligible
          }
        });
      }

      // 2h. ORDERS HISTORY
      if (action === 'orders') {
        const authUid = (req as any).authUid;
        if (!db) return res.status(500).json({ success: false, error: 'Database not initialized' });

        const isOwner = await isOwnerRequest();
        let ordersQuery;
        if (isOwner && req.query.all === 'true') {
          ordersQuery = query(collection(db, 'virtual_number_orders'));
        } else {
          ordersQuery = query(collection(db, 'virtual_number_orders'), where('userId', '==', authUid));
        }

        const snap = await getDocs(ordersQuery);
        const nowMs = Date.now();
        const ordersList = snap.docs.map(d => {
          const data = d.data() as Record<string, any>;
          const cMs = data.createdAtMs || (data.createdAt ? new Date(data.createdAt).getTime() : 0);
          const rMs = data.refundAvailableAtMs || (cMs ? cMs + 15 * 60 * 1000 : 0);
          const remMs = Math.max(0, rMs - nowMs);
          const remSec = Math.ceil(remMs / 1000);
          const eligible = data.status === 'WAITING' && !data.code && !data.refunded && remSec === 0;
          const cleanPhone = String(data.phoneNumber || '').replace(/[^\d]/g, '');

          return {
            id: d.id,
            ...data,
            phoneNumber: cleanPhone,
            createdAtMs: cMs,
            refundAvailableAtMs: rMs,
            remainingRefundSeconds: remSec,
            isRefundEligible: eligible
          };
        });
        ordersList.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

        return res.json({
          success: true,
          provider: 'VirtualSMSNumbers',
          orders: ordersList
        });
      }
    }

    // --- 3. POST REQUESTS ---
    if (method === 'POST') {
      // 3a. PRICING SETTINGS UPDATE (Owner)
      if (action === 'pricing-settings') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }
        if (!db) return res.status(500).json({ success: false, error: 'Database not ready' });

        const { optionsCount, minMarkup, maxMarkup, pricingStyle, eurToNgnRate: newRate } = req.body;
        const newSettings: VirtualNumberPricingSettings = {
          optionsCount: Math.min(Math.max(Number(optionsCount) || 4, 2), 6),
          minMarkup: Math.max(Number(minMarkup) || 500, 100),
          maxMarkup: Math.max(Number(maxMarkup) || 4500, 500),
          pricingStyle: ['natural', 'clean', 'tiered'].includes(pricingStyle) ? pricingStyle : 'natural',
          eurToNgnRate: Number(newRate) || eurToNgnRate
        };

        await setDoc(doc(db, 'system_settings', 'virtual_number_pricing'), newSettings, { merge: true });
        cachedPricingSettings = newSettings;

        return res.json({
          success: true,
          message: 'Virtual number pricing settings updated successfully.',
          settings: newSettings
        });
      }

      // 3a2. SET CUSTOM SELLING PRICE (Owner Only, with Strict Minimum Enforced)
      if (action === 'set-custom-price') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }
        if (!db) return res.status(500).json({ success: false, error: 'Database not ready' });

        const {
          service,
          country,
          sellingPrice,
          serviceName: inputServiceName,
          serviceId: inputServiceId,
          countryName: inputCountryName,
          countryId: inputCountryId,
          callerEmail: inputCallerEmail
        } = req.body;

        if (!service) {
          return res.status(400).json({ success: false, error: 'Service parameter is required.' });
        }

        const vsnServices = await getVsnServicesList();
        const vsnCountries = await getVsnCountriesList();
        const cleanService = resolveToVsnServiceSlug(service, vsnServices);
        const countryIso = resolveToVsnCountryCode(country, vsnCountries) || 'US';
        const priceKey = `${cleanService}_${countryIso.toLowerCase()}`;

        const matchedService = vsnServices.find((s: any) => s.slug === cleanService || s.code === cleanService || s.name?.toLowerCase() === cleanService);
        const serviceName = inputServiceName || matchedService?.name || cleanService;
        const serviceId = inputServiceId || matchedService?.id || cleanService;

        const matchedCountry = vsnCountries.find((c: any) => c.code?.toUpperCase() === countryIso || String(c.id) === countryIso);
        const countryName = inputCountryName || matchedCountry?.name || countryIso;
        const countryId = inputCountryId || matchedCountry?.id || countryIso;

        // Fetch live provider cost to enforce the minimum price restriction
        let providerCostNgn = 0;
        let providerCostUsd = 0;
        try {
          const priceRes = await queryVirtualSMSNumbers('/price', {
            service: cleanService,
            country: countryIso,
            include_voip: true
          });
          if (priceRes?.success && priceRes.price > 0) {
            providerCostUsd = Number(priceRes.price);
            const usdToNgnRate = Number(process.env.USD_TO_NGN_RATE) || 1650;
            providerCostNgn = Math.round(providerCostUsd * usdToNgnRate);
          }
        } catch (e: any) {
          console.warn('[VirtualSMS] Price check for set-custom-price notice:', e.message);
        }

        const numSellingPrice = Math.round(Number(sellingPrice) || 0);
        if (providerCostNgn > 0 && numSellingPrice < providerCostNgn) {
          return res.status(400).json({
            success: false,
            error: `Selling price (₦${numSellingPrice.toLocaleString()}) cannot be lower than the actual provider cost of ₦${providerCostNgn.toLocaleString()} for this service and country.`
          });
        }

        const profitNgn = Math.max(0, numSellingPrice - providerCostNgn);
        const marginPercent = providerCostNgn > 0 ? Math.round((profitNgn / providerCostNgn) * 10000) / 100 : 0;
        const nowIso = new Date().toISOString();
        const updatedBy = inputCallerEmail || 'owner';

        const priceDetailRecord = {
          id: priceKey,
          priceKey,
          serviceId,
          serviceName,
          serviceSlug: cleanService,
          countryId,
          countryName,
          countryCode: countryIso,
          providerCostNgn,
          providerCostUsd,
          providerCostEur: providerCostUsd,
          sellingPrice: numSellingPrice,
          profitNgn,
          marginPercent,
          currency: 'NGN',
          isCustomPrice: true,
          updatedAt: nowIso,
          updatedBy
        };

        // Always reload fresh pricing from Firestore first
        await loadPricingSettingsFromDb(db, true);
        const updatedCustomPrices = {
          ...(cachedPricingSettings.customPrices || {}),
          [priceKey]: numSellingPrice
        };
        const updatedCustomPriceDetails = {
          ...(cachedPricingSettings.customPriceDetails || {}),
          [priceKey]: priceDetailRecord
        };

        const sRef = doc(db, 'system_settings', 'virtual_number_pricing');
        await setDoc(sRef, {
          customPrices: updatedCustomPrices,
          customPriceDetails: updatedCustomPriceDetails,
          updatedAt: nowIso
        }, { merge: true });

        try {
          const pRef = doc(db, 'service_prices', priceKey);
          await setDoc(pRef, priceDetailRecord, { merge: true });
        } catch (pErr: any) {
          console.warn('[VirtualSMSNumbers] Save to service_prices collection notice:', pErr.message);
        }

        cachedPricingSettings.customPrices = updatedCustomPrices;
        cachedPricingSettings.customPriceDetails = updatedCustomPriceDetails;
        lastPricingSettingsFetch = Date.now();

        return res.json({
          success: true,
          message: `Selling price for ${serviceName} (${countryName}) successfully saved at ₦${numSellingPrice.toLocaleString()}.`,
          priceKey,
          service: cleanService,
          serviceName,
          serviceId,
          country: countryIso,
          countryName,
          countryId,
          providerCostNgn,
          sellingPrice: numSellingPrice,
          profitNgn,
          marginPercent,
          priceDetail: priceDetailRecord
        });
      }

      // 3a3. RESET CUSTOM SELLING PRICE (Owner Only)
      if (action === 'reset-custom-price') {
        const isOwner = await isOwnerRequest();
        if (!isOwner) {
          return res.status(403).json({ success: false, error: 'Forbidden: Owner permission required.' });
        }
        if (!db) return res.status(500).json({ success: false, error: 'Database not ready' });

        const { service, country } = req.body;
        const vsnServices = await getVsnServicesList();
        const vsnCountries = await getVsnCountriesList();
        const cleanService = resolveToVsnServiceSlug(service, vsnServices);
        const countryIso = resolveToVsnCountryCode(country, vsnCountries) || 'US';
        const priceKey = `${cleanService}_${countryIso.toLowerCase()}`;

        await loadPricingSettingsFromDb(db, true);
        const updatedCustomPrices = { ...(cachedPricingSettings.customPrices || {}) };
        delete updatedCustomPrices[priceKey];

        // Also clean up any legacy dial-code aliases
        const dialMap: Record<string, string[]> = {
          'us': ['+1', '1'],
          'ca': ['+1', '1'],
          'gb': ['+44', '+4', '44', '4'],
          'ru': ['+7', '7'],
          'au': ['+61', '+6', '61'],
          'ng': ['+234', '+2', '234']
        };
        if (dialMap[countryIso.toLowerCase()]) {
          for (const d of dialMap[countryIso.toLowerCase()]) {
            delete updatedCustomPrices[`${cleanService}_${d}`];
          }
        }

        const updatedCustomPriceDetails = { ...(cachedPricingSettings.customPriceDetails || {}) };
        delete updatedCustomPriceDetails[priceKey];

        const sRef = doc(db, 'system_settings', 'virtual_number_pricing');
        await setDoc(sRef, {
          customPrices: updatedCustomPrices,
          customPriceDetails: updatedCustomPriceDetails,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        try {
          const pRef = doc(db, 'service_prices', priceKey);
          await deleteDoc(pRef);
        } catch (delErr: any) {
          console.warn('[VirtualSMSNumbers] Delete service_prices notice:', delErr.message);
        }

        cachedPricingSettings.customPrices = updatedCustomPrices;
        cachedPricingSettings.customPriceDetails = updatedCustomPriceDetails;
        lastPricingSettingsFetch = Date.now();

        return res.json({
          success: true,
          message: `Custom price for ${cleanService} (${countryIso}) reset to provider cost.`,
          priceKey
        });
      }

      // 3b. BUY NUMBER
      if (action === 'buy') {
        const authUid = (req as any).authUid;
        if (!authUid) {
          return res.status(401).json({ success: false, error: 'Unauthorized: Please sign in.' });
        }
        if (!db) {
          return res.status(500).json({ success: false, error: 'Firestore database is not initialized.' });
        }

        const { country, service, optionId, selectedPrice } = req.body;
        if (!service) {
          return res.status(400).json({ success: false, error: 'Service parameter is required.' });
        }

        // Idempotency lock on user buy requests (5 seconds window)
        const now = Date.now();
        const userBuyLockKey = `buy_${authUid}`;
        const lastBuyAttempt = userOrderLocks.get(userBuyLockKey);
        if (lastBuyAttempt && (now - lastBuyAttempt < 5000)) {
          return res.status(429).json({ success: false, error: 'An allocation transaction is already processing. Please wait.' });
        }
        userOrderLocks.set(userBuyLockKey, now);

        try {
          // 1. Resolve canonical service and country
          await loadPricingSettingsFromDb(db);
          const vsnCountries = await getVsnCountriesList();
          const vsnServices = await getVsnServicesList();
          const cleanService = resolveToVsnServiceSlug(service, vsnServices);
          const isCheapestQuery = !country || country.toLowerCase() === 'cheapest' || country.toLowerCase() === 'any';
          let countryIso = isCheapestQuery ? '' : resolveToVsnCountryCode(country, vsnCountries);

          // 2. Resolve price in USD from upstream provider API
          let providerUsdCost = 0.50; // default baseline USD
          try {
            const priceRes = await queryVirtualSMSNumbers('/price', {
              country: countryIso || undefined,
              service: cleanService,
              include_voip: true
            });
            if (priceRes?.success && priceRes.price > 0) {
              providerUsdCost = Number(priceRes.price);
              if (!countryIso && priceRes.country) countryIso = priceRes.country;
            }
          } catch (pErr: any) {
            console.warn('[VirtualSMS Buy] Price lookup note:', pErr.message);
          }

          if (!countryIso) countryIso = 'GB'; // default canonical fallback country

          // Check if owner configured custom selling price for this service and country; never accept client-supplied price
          const { hasCustomPrice, customPrice: ownerCustomPrice } = getCustomPriceForServiceCountry(cleanService, countryIso, cachedPricingSettings.customPrices);
          const usdToNgnRate = Number(process.env.USD_TO_NGN_RATE) || 1650;
          let customerPrice = Math.max(1, Math.round(providerUsdCost * usdToNgnRate));
          if (hasCustomPrice && ownerCustomPrice !== null && ownerCustomPrice > 0) {
            customerPrice = ownerCustomPrice;
          }

          // 3. User Wallet Balance Pre-Check (Reject immediately if balance insufficient)
          const userRef = doc(db, 'users', authUid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            return res.status(404).json({ success: false, error: 'User profile not found.' });
          }
          const userData = userSnap.data();
          const currentBal = Math.max(Number(userData.walletBalance || 0), Number(userData.balance || 0));

          if (currentBal < customerPrice) {
            return res.status(400).json({
              success: false,
              code: 'INSUFFICIENT_BALANCE',
              error: `Insufficient wallet balance. This number requires ₦${customerPrice.toLocaleString()}, but your balance is ₦${currentBal.toLocaleString()}. Please top up your wallet.`
            });
          }

          // 4. Provider Account & Key Verification
          if (!hasApiKey) {
            return res.status(503).json({
              success: false,
              code: 'PROVIDER_KEY_MISSING',
              error: 'Virtual SMS provider API key is not configured in the server environment.'
            });
          }

          // 5. CALL PROVIDER ACTIVATION API (POST /customer/purchase with fallback to /activations)
          // Note: If provider account is unfunded or fails, catch and handle error cleanly.
          // The customer wallet is NOT charged for failed creations!
          let activationResult: any = null;
          try {
            activationResult = await queryVirtualSMSNumbers('/customer/purchase', {
              country: countryIso,
              service: cleanService,
              include_voip: true
            }, 'POST').catch(async () => {
              return await queryVirtualSMSNumbers('/activations', {
                country: countryIso,
                service: cleanService
              }, 'POST');
            });
          } catch (supplierError: any) {
            console.warn('[VirtualSMS Buy] Provider activation declined:', supplierError.message);
            const errCode = supplierError.code || supplierError.data?.error?.code || 'PROVIDER_DECLINED';
            const errMsg = supplierError.message || supplierError.data?.error?.message || 'Provider reported insufficient provider balance or allocation error.';
            const isTopUpReq = String(errCode).toLowerCase().includes('top_up') || String(errMsg).toLowerCase().includes('balance') || supplierError.status === 402;
            return res.status(422).json({
              success: false,
              code: errCode,
              error: isTopUpReq
                ? 'Virtual SMS / Service Numbers requires provider account balance top-up. Your wallet balance was not charged.'
                : `Provider notice: ${errMsg}. Your wallet balance was not charged.`
            });
          }

          if (!activationResult || activationResult.error || (!activationResult.order_id && !activationResult.id && !activationResult.phone_number && !activationResult.phone)) {
            const errCode = activationResult?.error?.code || 'PROVIDER_DECLINED';
            const errMsg = activationResult?.error?.message || activationResult?.message || activationResult?.error || 'Provider reported no available numbers.';
            const isTopUpReq = String(errCode).toLowerCase().includes('top_up') || String(errMsg).toLowerCase().includes('balance');
            return res.status(422).json({
              success: false,
              code: errCode,
              error: isTopUpReq
                ? 'Virtual SMS / Service Numbers requires provider account balance top-up. Your wallet balance was not charged.'
                : `Provider notice: ${errMsg}. Your wallet balance was not charged.`
            });
          }

          // 6. PROVIDER CONFIRMED ALLOCATION -> ATOMICALLY DEBIT USER WALLET & SAVE ORDER
          const providerActivationId = String(activationResult.order_id || activationResult.id || activationResult.activation_id || '');
          const rawPhone = String(activationResult.phone_number || activationResult.phoneNumber || activationResult.phone || '');
          const cleanPhone = rawPhone.replace(/[^\d]/g, '');
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const refundAvailableAtMs = nowMs + 15 * 60 * 1000; // 15-minute carrier waiting window
          const refundAvailableAt = new Date(refundAvailableAtMs).toISOString();
          const expiresAtIso = new Date(nowMs + 20 * 60 * 1000).toISOString(); // 20-minute maximum waiting period
          const orderId = `ORD-VSN-${nowMs}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
          const txId = `TX-NUM-${nowMs}`;

          await runTransaction(db, async (tx) => {
            const uSnap = await tx.get(userRef);
            if (!uSnap.exists()) throw new Error('User profile not found');
            const uData = uSnap.data();
            const cur = Math.max(Number(uData.walletBalance || 0), Number(uData.balance || 0));
            if (cur < customerPrice) {
              throw new Error(`Insufficient wallet balance. Order requires ₦${customerPrice.toLocaleString()}`);
            }

            const newBal = cur - customerPrice;
            tx.update(userRef, {
              walletBalance: newBal,
              balance: newBal,
              updatedAt: nowIso
            });
            tx.set(doc(db, 'wallets', authUid), {
              userId: authUid,
              userEmail: userData.email || '',
              walletBalance: newBal,
              balance: newBal,
              updatedAt: nowIso
            }, { merge: true });

            tx.set(doc(db, 'transactions', txId), {
              id: txId,
              userId: authUid,
              userEmail: userData.email || '',
              type: 'purchase',
              amount: customerPrice,
              currency: 'NGN',
              status: 'completed',
              description: `Virtual Number: ${cleanService.toUpperCase()} (${countryIso}) - +${cleanPhone}`,
              metadata: {
                orderId,
                providerActivationId,
                phoneNumber: cleanPhone,
                provider: 'VirtualSMSNumbers'
              },
              createdAt: nowIso
            });

            tx.set(doc(db, 'virtual_number_orders', orderId), {
              id: orderId,
              orderId,
              transactionId: txId,
              userId: authUid,
              userEmail: userData.email || '',
              provider: 'VirtualSMSNumbers',
              providerOrderId: providerActivationId,
              providerActivationId,
              phoneNumber: cleanPhone,
              country: countryIso,
              countryCode: countryIso,
              service: cleanService,
              serviceSlug: cleanService,
              price: customerPrice,
              customerPrice,
              providerCost: Math.round(providerUsdCost * (Number(process.env.USD_TO_NGN_RATE) || 1650)),
              currency: 'NGN',
              status: 'WAITING',
              code: null,
              smsText: null,
              refunded: false,
              createdAt: nowIso,
              createdAtMs: nowMs,
              refundAvailableAt,
              refundAvailableAtMs,
              expiresAt: expiresAtIso,
              timeoutAt: nowMs + 20 * 60 * 1000,
              updatedAt: nowIso
            });
          });

          // Dispatch real email purchase confirmation directly to user's registered Gmail
          const recipientEmail = (userData.email || (req as any).authEmail || '').trim();
          if (recipientEmail) {
            sendVirtualNumberPurchaseEmail({
              to: recipientEmail,
              name: userData.displayName || userData.fullName || undefined,
              serviceName: cleanService,
              country: countryIso,
              phoneNumber: cleanPhone,
              amount: customerPrice,
              orderId,
              db
            }).catch((e) => console.warn('[EmailService] Virtual number purchase email notice:', e?.message));
          }

          return res.json({
            success: true,
            message: `Allocated +${cleanPhone} successfully. Waiting for carrier verification code.`,
            orderId,
            order: {
              id: orderId,
              orderId,
              providerOrderId: providerActivationId,
              providerActivationId,
              phoneNumber: cleanPhone,
              country: countryIso,
              service: cleanService,
              status: 'WAITING',
              price: customerPrice,
              customerPrice,
              expiresAt: expiresAtIso,
              createdAt: nowIso,
              createdAtMs: nowMs,
              refundAvailableAt,
              refundAvailableAtMs,
              remainingRefundSeconds: 15 * 60,
              isRefundEligible: false
            }
          });

        } catch (buyErr: any) {
          console.error('[VirtualSMSNumbers Buy Error]:', buyErr);
          return res.status(500).json({ success: false, error: buyErr.message || 'Purchase transaction failed.' });
        }
      }

      // 3c. CANCEL AND REFUND ORDER (With race-condition protection & provider verification)
      if (action === 'cancel') {
        const orderId = (req.body?.order_id || req.body?.orderId || req.body?.id || req.query?.order_id || req.query?.orderId || req.query?.id || '').toString();
        const authUid = (req as any).authUid;

        if (!orderId || !db) {
          return res.status(400).json({ success: false, error: 'Order ID is required.' });
        }

        const orderRef = doc(db, 'virtual_number_orders', orderId);
        const orderSnap = await getDoc(orderRef);

        if (!orderSnap.exists()) {
          return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        const orderData = orderSnap.data();
        if (orderData.userId !== authUid && !(await isOwnerRequest())) {
          return res.status(403).json({ success: false, error: 'Forbidden: You do not own this order.' });
        }

        // 1. If code already received locally: REJECT CANCELLATION PERMANENTLY
        if (orderData.status === 'RECEIVED' || orderData.status === 'COMPLETED' || orderData.code) {
          return res.status(400).json({
            success: false,
            code: 'CODE_ALREADY_RECEIVED',
            error: 'Cannot cancel order: An SMS verification code has already arrived for this activation. Activations that receive an OTP are permanently non-refundable.'
          });
        }

        // 2. If already refunded/cancelled: REJECT DUPLICATE CANCELLATION
        if (orderData.status === 'CANCELLED' || orderData.status === 'EXPIRED' || orderData.refunded) {
          return res.status(400).json({
            success: false,
            code: 'ALREADY_CANCELLED',
            error: 'Order has already been cancelled and refunded.'
          });
        }

        // 3. ENFORCE 15-MINUTE WAITING PERIOD BEFORE REFUND IS PERMITTED
        const createdAtMs = orderData.createdAtMs || (orderData.createdAt ? new Date(orderData.createdAt).getTime() : 0);
        const refundAvailableAtMs = orderData.refundAvailableAtMs || (createdAtMs ? createdAtMs + 15 * 60 * 1000 : 0);
        const nowMs = Date.now();
        const remainingMs = Math.max(0, refundAvailableAtMs - nowMs);
        const isOwner = await isOwnerRequest();

        if (!isOwner && remainingMs > 0) {
          const remMinutes = Math.floor(remainingMs / 60000);
          const remSeconds = Math.ceil((remainingMs % 60000) / 1000);
          return res.status(400).json({
            success: false,
            code: 'WAITING_PERIOD_ACTIVE',
            error: `Refund requests become available after 15 minutes of carrier waiting. Please wait ${remMinutes}m ${remSeconds}s before requesting a refund.`,
            remainingSeconds: Math.ceil(remainingMs / 1000)
          });
        }

        // 4. Race Condition Protection: Verify provider state before cancelling or refunding!
        // If code arrived at the same time customer pressed Cancel, verify provider state first.
        if (orderData.providerOrderId && hasApiKey) {
          try {
            const providerCheck = await queryVirtualSMSNumbers(`/customer/order/${orderData.providerOrderId}`).catch(async () => {
              return await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}`);
            });
            if (providerCheck) {
              const dataObj = providerCheck.data || providerCheck;
              const uStatus = String(dataObj.status || providerCheck.status || '').toLowerCase();
              let extractedCode = dataObj.code || providerCheck.code || null;
              if (!extractedCode && Array.isArray(dataObj.messages) && dataObj.messages.length > 0) {
                extractedCode = dataObj.messages[0].code || null;
              }

              // Code received from provider API -> Save code, mark received, PERMANENTLY REJECT cancellation and refund!
              if (extractedCode || uStatus === 'code_received' || uStatus === 'received' || uStatus === 'completed') {
                const nowIso = new Date().toISOString();
                await updateDoc(orderRef, {
                  status: 'RECEIVED',
                  code: extractedCode,
                  smsText: dataObj.smsText || dataObj.text || `Verification code: ${extractedCode}`,
                  receivedAt: nowIso,
                  updatedAt: nowIso
                });

                return res.status(400).json({
                  success: false,
                  code: 'CODE_ALREADY_RECEIVED',
                  error: 'Cannot cancel order: The verification code arrived from the carrier. Cancellation and refund are permanently disabled.',
                  receivedCode: extractedCode
                });
              }
            }
          } catch (checkErr: any) {
            console.warn('[VirtualSMSNumbers Cancel Pre-Check Notice]:', checkErr.message);
          }

          // 5. Provider confirmed NO code has arrived. Now attempt provider cancellation/release:
          try {
            const cancelResult = await queryVirtualSMSNumbers(`/customer/cancel/${orderData.providerOrderId}`, {}, 'POST').catch(async () => {
              return await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}/cancel`, {}, 'POST');
            });
            if (cancelResult && cancelResult.error) {
              return res.status(400).json({
                success: false,
                code: cancelResult.error.code || 'PROVIDER_DECLINED',
                error: `Provider declined cancellation: ${cancelResult.error.message || 'Carrier release failed'}. Refund cannot be processed yet.`
              });
            }
          } catch (cancelErr: any) {
            const msg = (cancelErr.message || '').toLowerCase();
            // If already canceled upstream or 404, proceed to refund; otherwise if provider rejected, abort refund
            if (!msg.includes('already') && !msg.includes('canceled') && !msg.includes('cancelled') && !msg.includes('expired') && cancelErr.status !== 404) {
              return res.status(400).json({
                success: false,
                code: cancelErr.code || 'PROVIDER_DECLINED',
                error: `Provider declined cancellation: ${cancelErr.message || 'Unable to release number from carrier'}. Refund cannot be processed yet.`
              });
            }
          }
        }

        // 5. Provider cancellation confirmed -> Atomic refund to customer in Firestore transaction
        // Prevents duplicate cancellations and duplicate refunds atomically.
        const refundPrice = Number(orderData.price || orderData.customerPrice || 0);
        const userRef = doc(db, 'users', orderData.userId);
        const nowIso = new Date().toISOString();
        const refundTxId = `REF-VSN-${orderData.orderId || orderId}`;

        await runTransaction(db, async (tx) => {
          const oSnap = await tx.get(orderRef);
          if (!oSnap.exists()) throw new Error('Order not found');
          const oData = oSnap.data();

          if (oData.refunded || oData.status === 'RECEIVED' || oData.code) {
            throw new Error('Order was already processed, refunded, or code received.');
          }

          const uSnap = await tx.get(userRef);
          if (uSnap.exists()) {
            const uD = uSnap.data();
            const curBal = Math.max(Number(uD.walletBalance || 0), Number(uD.balance || 0));
            tx.update(userRef, {
              walletBalance: curBal + refundPrice,
              balance: curBal + refundPrice,
              updatedAt: nowIso
            });
            tx.set(doc(db, 'wallets', orderData.userId), {
              userId: orderData.userId,
              userEmail: orderData.userEmail || '',
              walletBalance: curBal + refundPrice,
              balance: curBal + refundPrice,
              updatedAt: nowIso
            }, { merge: true });
          }

          tx.update(orderRef, {
            status: 'CANCELLED',
            refunded: true,
            refundedAt: nowIso,
            cancelReason: 'customer_cancelled',
            updatedAt: nowIso
          });

          tx.set(doc(db, 'transactions', refundTxId), {
            id: refundTxId,
            userId: orderData.userId,
            userEmail: orderData.userEmail || '',
            type: 'refund',
            amount: refundPrice,
            currency: 'NGN',
            status: 'completed',
            description: `Manual Refund: Cancelled Virtual Number ${orderData.phoneNumber || orderId}`,
            metadata: {
              orderId,
              providerActivationId: orderData.providerOrderId,
              provider: 'VirtualSMSNumbers'
            },
            createdAt: nowIso
          });
        });

        // Dispatch real refund email notification directly to user's registered Gmail
        if (orderData.userEmail) {
          sendRefundSuccessEmail({
            to: orderData.userEmail,
            amount: refundPrice,
            reason: 'Order cancelled by customer after carrier waiting window',
            orderId: orderData.orderId || orderId,
            db
          }).catch((e) => console.warn('[EmailService] Manual cancel refund email notice:', e?.message));
        }

        return res.json({
          success: true,
          status: 'CANCELLED',
          message: `Order cancelled successfully. ₦${refundPrice.toLocaleString()} has been refunded to your wallet.`,
          refunded: true,
          refundAmount: refundPrice
        });
      }

      // 3d. COMPLETE ORDER
      if (action === 'complete') {
        const orderId = (req.body?.order_id || req.body?.orderId || req.body?.id || req.query?.order_id || req.query?.orderId || req.query?.id || '').toString();
        const authUid = (req as any).authUid;

        if (!orderId || !db) {
          return res.status(400).json({ success: false, error: 'Order ID is required.' });
        }

        const orderRef = doc(db, 'virtual_number_orders', orderId);
        const orderSnap = await getDoc(orderRef);
        if (!orderSnap.exists()) {
          return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        const orderData = orderSnap.data();
        if (orderData.userId !== authUid && !(await isOwnerRequest())) {
          return res.status(403).json({ success: false, error: 'Forbidden' });
        }

        if (orderData.providerOrderId && !orderData.providerOrderId.startsWith('SIM-') && hasApiKey) {
          try {
            await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}/complete`, {}, 'POST');
          } catch (e: any) {
            try {
              await queryVirtualSMSNumbers(`/activations/${orderData.providerOrderId}/finish`, {}, 'POST');
            } catch (e2: any) {
              console.warn('[VirtualSMSNumbers Complete Notice]:', e?.message || e2?.message);
            }
          }
        }

        await updateDoc(orderRef, {
          status: 'COMPLETED',
          completedAt: new Date().toISOString()
        });

        return res.json({ success: true, message: 'Order completed.' });
      }

      return res.status(400).json({ success: false, error: `Unsupported action: ${action}` });
    }

    return res.status(405).json({ success: false, error: `Method ${method} not allowed.` });

  } catch (err: any) {
    console.error('VirtualSMSNumbers API Proxy Error:', err);
    res.status(500).json({ success: false, error: err.message || 'VirtualSMSNumbers Proxy Gateway service error' });
  }
};
