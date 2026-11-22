import { CategoryType } from '../types';

export const ALL_CATEGORIES: CategoryType[] = [
  'All',
  'Facebook',
  'Instagram',
  'TikTok',
  'YouTube',
  'Gmail',
  'Twitter/X',
  'Telegram',
  'WhatsApp',
  'Discord',
  'Reddit',
  'Snapchat',
  'LinkedIn',
  'Pinterest',
  'Threads',
  'Other'
];

const matchCoreCategory = (raw: string): CategoryType | null => {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;

  if (lower.includes('facebook') || /\bfb\b/.test(lower)) return 'Facebook';
  if (lower.includes('instagram') || lower.includes('insta') || /\big\b/.test(lower)) return 'Instagram';
  if (lower.includes('tiktok') || lower.includes('tik tok') || lower.includes('douyin') || /\btt\b/.test(lower)) return 'TikTok';
  if (lower.includes('youtube') || /\byt\b/.test(lower)) return 'YouTube';
  if (lower.includes('twitter') || lower.includes('twitter/x') || /^x$/.test(lower) || /\bx\.com\b/.test(lower) || /\bx\s+account/.test(lower)) return 'Twitter/X';
  if (lower.includes('telegram') || /\btg\b/.test(lower)) return 'Telegram';
  if (lower.includes('whatsapp') || /\bwa\b/.test(lower)) return 'WhatsApp';
  if (lower.includes('discord')) return 'Discord';
  if (lower.includes('reddit')) return 'Reddit';
  if (lower.includes('snapchat') || /\bsnap\b/.test(lower)) return 'Snapchat';
  if (lower.includes('linkedin')) return 'LinkedIn';
  if (lower.includes('pinterest')) return 'Pinterest';
  if (lower.includes('threads')) return 'Threads';
  if (lower.includes('gmail') || lower.includes('google') || /\bpva\b/.test(lower)) return 'Gmail';
  return null;
};

export const normalizeCategory = (catStr: string, titleStr?: string): CategoryType => {
  const fromCat = catStr ? matchCoreCategory(catStr) : null;
  if (fromCat) return fromCat;

  if (titleStr) {
    const fromTitle = matchCoreCategory(titleStr);
    if (fromTitle) return fromTitle;
  }

  return 'Other';
};

const matchExtendedPlatform = (raw: string): string | null => {
  const core = matchCoreCategory(raw);
  if (core) return core;

  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('netflix')) return 'Netflix';
  if (lower.includes('twitch')) return 'Twitch';
  if (lower.includes('apple') || lower.includes('icloud')) return 'Apple';
  if (lower.includes('paypal')) return 'PayPal';
  if (lower.includes('github')) return 'GitHub';
  if (lower.includes('steam')) return 'Steam';
  if (lower.includes('yahoo')) return 'Yahoo';
  if (lower.includes('outlook') || lower.includes('hotmail') || lower.includes('microsoft')) return 'Outlook';
  if (lower.includes('wechat')) return 'WeChat';
  if (lower.includes('signal')) return 'Signal';
  if (lower.includes('viber')) return 'Viber';
  if (/\bvk\b/.test(lower) || lower.includes('vkontakte')) return 'VK';
  return null;
};

export const detectPlatformIdentifier = (catStr?: string, titleStr?: string): string => {
  if (catStr) {
    const fromCat = matchExtendedPlatform(catStr);
    if (fromCat) return fromCat;
  }
  if (titleStr) {
    const fromTitle = matchExtendedPlatform(titleStr);
    if (fromTitle) return fromTitle;
  }
  return 'Other';
};

export const isCategoryMatch = (itemCategory: string | undefined | null, selectedCategory: CategoryType): boolean => {
  if (!selectedCategory || selectedCategory === 'All') return true;
  if (!itemCategory) return selectedCategory === 'Other';
  
  if (itemCategory === selectedCategory) return true;
  if (itemCategory.trim().toLowerCase() === selectedCategory.trim().toLowerCase()) return true;

  const normItem = normalizeCategory(itemCategory);
  const normSelected = normalizeCategory(selectedCategory);
  return normItem === normSelected;
};
