#!/usr/bin/env node
/**
 * Daily UPFSDA / UP Pharmacy News -> Hindi 1200x1200 Banner -> Facebook Page Post
 *
 * Usage:
 *   node scripts/daily-upfsda-post.mjs --dry-run
 *   node scripts/daily-upfsda-post.mjs --dry-run --force-evergreen
 *   node scripts/daily-upfsda-post.mjs --live
 *
 * Environment / Secrets:
 *   FB_PAGE_ID             (default: 1452178051321867; also read from .env.fb)
 *   FB_PAGE_ACCESS_TOKEN   (never-expiring Page token; also read from .env.fb)
 *   GROQ_API_KEY           (optional; 1st AI rewriter — qwen/qwen3.8-27b)
 *   AGNES_API_KEY          (optional; 2nd AI fallback — agnes-3.0-flash)
 *   NVIDIA_API_KEY         (optional; 3rd AI fallback — nvidia/nemotron-3.5-bolt-e4b)
 *   CHROME_PATH            (optional; auto-detected)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT, '.env.fb');
const DEFAULT_STATE_PATH = path.join(ROOT, 'data', 'fb-news-state.json');
const DEFAULT_OUT_DIR = path.join(ROOT, 'tmp-daily-post');
const DEFAULT_PAGE_ID = '1452178051321867';
const PORTAL_URL = 'https://pharmasoft.pages.dev';
const GRAPH_VERSION = 'v21.0';

const BING_RSS_FEEDS = [
  {
    lang: 'en',
    url: 'https://www.bing.com/news/search?q=UP+FSDA+medicine+OR+drug+OR+pharmacy&format=rss'
  },
  {
    lang: 'en',
    url: 'https://www.bing.com/news/search?q=%22medical+store%22+raid+%22Uttar+Pradesh%22&format=rss'
  },
  {
    lang: 'en',
    url: 'https://www.bing.com/news/search?q=%22fake+medicine%22+%22Uttar+Pradesh%22&format=rss'
  },
  {
    lang: 'hi',
    url: 'https://www.bing.com/news/search?q=%E0%A4%A8%E0%A4%95%E0%A4%B2%E0%A5%80+%E0%A4%A6%E0%A4%B5%E0%A4%BE+%E0%A4%89%E0%A4%A4%E0%A5%8D%E0%A4%A4%E0%A4%B0+%E0%A4%AA%E0%A5%8D%E0%A4%B0%E0%A4%A6%E0%A5%87%E0%A4%B6&format=rss'
  }
];

const RSS_FEEDS = [
  {
    lang: 'hi',
    url: 'https://news.google.com/rss/search?q=UPFSDA+OR+%22%E0%A4%AE%E0%A5%87%E0%A4%A1%E0%A4%BF%E0%A4%95%E0%A4%B2+%E0%A4%B8%E0%A5%8D%E0%A4%9F%E0%A5%8B%E0%A4%B0%22+%E0%A4%89%E0%A4%A4%E0%A5%8D%E0%A4%A4%E0%A4%B0+%E0%A4%AA%E0%A5%8D%E0%A4%B0%E0%A4%A6%E0%A5%87%E0%A4%B6+when:7d&hl=hi&gl=IN&ceid=IN:hi'
  },
  {
    lang: 'hi',
    url: 'https://news.google.com/rss/search?q=%22%E0%A4%A8%E0%A4%95%E0%A4%B2%E0%A5%80+%E0%A4%A6%E0%A4%B5%E0%A4%BE%22+OR+%22%E0%A4%94%E0%A4%B7%E0%A4%A7%E0%A4%BF+%E0%A4%B5%E0%A4%BF%E0%A4%AD%E0%A4%BE%E0%A4%97%22+UP+when:7d&hl=hi&gl=IN&ceid=IN:hi'
  },
  {
    lang: 'en',
    url: 'https://news.google.com/rss/search?q=(UPFSDA+OR+%22drug+department%22+OR+%22fake+medicine%22+OR+pharmacy)+%22Uttar+Pradesh%22+when:7d&hl=en-IN&gl=IN&ceid=IN:en'
  }
];

// Only verified UPFSDA circulars / DPCO-2013 rules — zero fabricated news.
export const EVERGREEN_POSTS = [
  {
    id: 'ev-01-circular-838',
    badge: '⚠️ UPFSDA ज़रूरी नियम',
    headline: 'हर मेडिकल स्टोर को अब वेबसाइट + QR लगाना ज़रूरी!',
    subline: 'आदेश सं. FSDA/IC/2026-27/838 व Drug/5846/3586',
    bullets: [
      'लाइसेंस नंबर, लाइसेंसधारी नाम और दुकान का पता सार्वजनिक दिखाएं',
      'नियुक्त फ़ार्मासिस्ट का नाम, रजिस्ट्रेशन नंबर व फ़ोटो अनिवार्य',
      'दवाइयों की साप्ताहिक स्टॉक और रेट लिस्ट (PTR/PTC) लाइव रखें'
    ],
    cta: 'सिर्फ़ 2 मिनट में ख़ुद सेटअप — पहले 100 स्टोर FREE',
    question: 'क्या आपके स्टोर पर काउंटर QR लग चुका है? कमेंट में बताएं!'
  },
  {
    id: 'ev-02-ptr-ptc',
    badge: '🏥 हॉस्पिटल फ़ार्मेसी अलर्ट',
    headline: 'PTR और PTC दोनों रेट दिखाना अनिवार्य है!',
    subline: 'Drug & Cosmetics Act 1940 • DPCO-2013 (Para 25)',
    bullets: [
      'PTR (Price to Retail) — ख़रीद रेट, हॉस्पिटल फ़ार्मेसी के लिए ज़रूरी',
      'PTC (Price to Consumer) — ग्राहक के लिए बिक्री रेट',
      'सही रेट न दिखाने पर इंस्पेक्शन में दिक़्क़त हो सकती है'
    ],
    cta: 'अपनी PTR/PTC लिस्ट 2 मिनट में ऑनलाइन करें (पहले 100 FREE)',
    question: 'आपका स्टोर रिटेल है या हॉस्पिटल फ़ार्मेसी? कमेंट करें!'
  },
  {
    id: 'ev-03-pharmacist-photo',
    badge: '📋 इंस्पेक्शन चेकलिस्ट',
    headline: 'फ़ार्मासिस्ट की ये 3 डिटेल्स ग़लत हैं तो कार्रवाई तय!',
    subline: 'UPFSDA ऑनलाइन पोर्टल मानक 2026',
    bullets: [
      'नियुक्त फ़ार्मासिस्ट का पूरा नाम (लाइसेंस से मिलान हो)',
      'सही स्टेट फ़ार्मेसी काउंसिल रजिस्ट्रेशन नंबर',
      'साफ़ पासपोर्ट फ़ोटो और नियमित अपडेट टाइमस्टैम्प'
    ],
    cta: 'अपनी UPFSDA प्रोफ़ाइल 2 मिनट में बनाएं — पहले 100 स्टोर FREE',
    question: 'आपके ज़िले में इंस्पेक्शन कब हुआ था? शहर का नाम लिखें!'
  },
  {
    id: 'ev-04-weekly-stock',
    badge: '🗓️ साप्ताहिक अपडेट नियम',
    headline: 'हफ़्ते में कम-से-कम 1 बार स्टॉक लिस्ट अपडेट करें',
    subline: 'पुराना डेटा होने पर इंस्पेक्शन में आपत्ति संभव',
    bullets: [
      'कंपनी (Manufacturer), ब्रांड नाम और जेनेरिक नाम साफ़ लिखें',
      'PTR, PTC और वर्तमान स्टॉक स्थिति (In Stock / Out of Stock)',
      'बड़ी लिस्ट को सीधे CSV से एक बार में अपडेट करें'
    ],
    cta: 'आसान स्टॉक मैनेजमेंट — पहले 100 रजिस्ट्रेशन ₹0',
    question: 'आप स्टॉक लिस्ट रोज़ अपडेट करते हैं या हफ़्ते में एक बार?'
  },
  {
    id: 'ev-05-counter-qr',
    badge: '📌 काउंटर डिस्प्ले नियम',
    headline: 'दुकान के काउंटर पर वेबसाइट URL व QR कोड कहां लगाएं?',
    subline: 'ग्राहक व ड्रग इंस्पेक्टर दोनों को साफ़ दिखना चाहिए',
    bullets: [
      'बिलिंग काउंटर पर आंखों की सीध में हाई-कॉन्ट्रास्ट QR पोस्टर लगाएं',
      'QR स्कैन होते ही बिना लॉगिन के स्टॉक व रेट खुलने चाहिए',
      'पोस्टर पर फ़ार्मेसी का नाम और लाइसेंस नंबर स्पष्ट हो'
    ],
    cta: 'प्रिंटेबल काउंटर QR पोस्टर तुरंत पाएं — पहले 100 FREE',
    question: 'क्या आपने काउंटर QR प्रिंट करके लगा लिया है?'
  },
  {
    id: 'ev-06-no-agents',
    badge: '🔥 ₹5,000+ बचत टिप',
    headline: 'एजेंट को हज़ारों रुपये और 1–30 दिन मत दें!',
    subline: 'UPFSDA वेबसाइट व काउंटर QR अब ख़ुद 2 मिनट में बनाएं',
    bullets: [
      'महंगे डेवलपर या बिचौलिए की कोई ज़रूरत नहीं',
      'मोबाइल या कंप्यूटर से सिर्फ़ 2 मिनट में तैयार',
      'अपना डेटा पूरी तरह आपके अपने कंट्रोल में रहेगा'
    ],
    cta: 'केवल पहले 100 रजिस्ट्रेशन ₹0 (FREE) — बाद में पेड प्लान',
    question: 'आप किस ज़िले से हैं? अपना शहर कमेंट में लिखें!'
  }
];

const THEMES = [
  { name: 'crimson-gold', bg: 'linear-gradient(155deg,#071936 0%,#0a2540 50%,#042b29 100%)', badgeBg: 'linear-gradient(90deg,#dc2626,#b91c1c)', badgeColor: '#fff', accent: '#ffd400', cardBg: 'linear-gradient(135deg,#ffd400,#ffb700)', cardText: '#0b192c', ctaBg: 'linear-gradient(90deg,#ea580c,#dc2626)' },
  { name: 'emerald-navy', bg: 'linear-gradient(155deg,#052e16 0%,#064e3b 48%,#0f172a 100%)', badgeBg: 'linear-gradient(90deg,#f59e0b,#d97706)', badgeColor: '#0f172a', accent: '#4ade80', cardBg: 'linear-gradient(135deg,#bbf7d0,#86efac)', cardText: '#052e16', ctaBg: 'linear-gradient(90deg,#16a34a,#047857)' },
  { name: 'royal-amber', bg: 'linear-gradient(155deg,#1e1b4b 0%,#172554 50%,#0f172a 100%)', badgeBg: 'linear-gradient(90deg,#e11d48,#be123c)', badgeColor: '#fff', accent: '#fde047', cardBg: 'linear-gradient(135deg,#fde047,#facc15)', cardText: '#1e1b4b', ctaBg: 'linear-gradient(90deg,#d97706,#ea580c)' },
  { name: 'slate-orange', bg: 'linear-gradient(155deg,#111827 0%,#1f2937 52%,#3b0764 100%)', badgeBg: 'linear-gradient(90deg,#ea580c,#c2410c)', badgeColor: '#fff', accent: '#fb923c', cardBg: 'linear-gradient(135deg,#fed7aa,#fdba74)', cardText: '#1c1917', ctaBg: 'linear-gradient(90deg,#dc2626,#9a3412)' },
  { name: 'teal-gold', bg: 'linear-gradient(155deg,#042f2e 0%,#134e4a 50%,#082f49 100%)', badgeBg: 'linear-gradient(90deg,#dc2626,#991b1b)', badgeColor: '#fff', accent: '#5eead4', cardBg: 'linear-gradient(135deg,#fef08a,#fcd34d)', cardText: '#042f2e', ctaBg: 'linear-gradient(90deg,#f97316,#dc2626)' }
];

const DISTRICT_GROUPS = [
  ['#Lucknow', '#Kanpur', '#Varanasi', '#Prayagraj'],
  ['#Agra', '#Noida', '#Ghaziabad', '#Meerut'],
  ['#Gorakhpur', '#Bareilly', '#Aligarh', '#Moradabad'],
  ['#Jhansi', '#Ayodhya', '#Mathura', '#Saharanpur']
];

const STRONG_TERMS = [
  'upfsda', 'fsda', 'drug department', 'drug inspector', 'drug license',
  'fake medicine', 'spurious', 'cough syrup', 'pharmacy', 'medical store',
  'chemist', 'hospital pharmacy', 'dpco', 'ptr', 'ptc', 'licence', 'license',
  'raid', 'seized', 'suspended', 'cancelled', 'circular', 'order', 'notice',
  'मेडिकल स्टोर', 'फ़ार्मेसी', 'फार्मेसी', 'नकली दवा', 'छापा', 'छापेमारी',
  'औषधि विभाग', 'ड्रग इंस्पेक्टर', 'लाइसेंस', 'निरस्त', 'रद्द', 'जुर्माना',
  'चेतावनी', 'आदेश', 'दवा', 'दवाइयों', 'जांच', 'सीज'
];

const REQUIRED_DOMAIN_TERMS = [
  'upfsda', 'pharmacy', 'medical store', 'chemist', 'drug', 'medicine',
  'pharma', 'syrup', 'tablet', 'injection', 'मेडिकल', 'फ़ार्मेसी', 'फार्मेसी',
  'औषधि', 'दवा', 'ड्रग', 'केमिस्ट'
];

const EXCLUDE_NOISE_TERMS = [
  'मिलावटी मिठाई', 'पनीर', 'दूध', 'रेस्टोरेंट', 'ढाबा', 'मिठाई', 'बेकरी',
  'paneer', 'sweets', 'mithai', 'restaurant', 'milk', 'adulterated food', 'khoya', 'oil sample'
];

const FORBIDDEN_COPY_TERMS = /google\s*drive|google\s*sheets|apps\s*script|cloudflare/i;

function loadEnvFile() {
  if (!fs.existsSync(ENV_PATH)) return;
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

export function decodeHtml(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractDirectPublisherUrl(link = '') {
  try {
    const u = new URL(link);
    const direct = u.searchParams.get('url');
    if (direct && /^https?:\/\//i.test(direct)) return direct;
  } catch {
    // ignore
  }
  return link;
}

export function parseRssItems(xml, lang = 'hi') {
  const items = [];
  const matches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of matches) {
    const get = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeHtml(m[1]) : '';
    };
    const rawTitle = get('title');
    const source = get('source') || get('News:Source');
    const title = source && rawTitle.endsWith(` - ${source}`)
      ? rawTitle.slice(0, -(` - ${source}`).length).trim()
      : rawTitle;
    const rawLink = get('link');
    const link = extractDirectPublisherUrl(rawLink);
    const pubDate = get('pubDate');
    const description = get('description');
    if (title && link) {
      items.push({ title, link, source, pubDate, description, lang, isDirectUrl: !/news\.google\.com/i.test(link) });
    }
  }
  return items;
}

export function scoreArticle(item, nowMs = Date.now()) {
  const haystack = `${item.title} ${item.description}`.toLowerCase();
  const hasDomain = REQUIRED_DOMAIN_TERMS.some((t) => haystack.includes(t));
  if (!hasDomain) return -1;
  const isFoodNoise = EXCLUDE_NOISE_TERMS.some((t) => haystack.includes(t));
  if (isFoodNoise && !/medicine|drug|pharmacy|दवा|मेडिकल/.test(haystack)) return -1;

  let score = 0;
  for (const t of STRONG_TERMS) {
    if (haystack.includes(t)) score += 10;
  }
  if (item.isDirectUrl) score += 18;
  if (item.lang === 'hi') score += 8;
  const hasUP = /उत्तर प्रदेश|\bup\b|uttar pradesh|lucknow|kanpur|varanasi|agra|noida|ghaziabad|meerut|prayagraj|gorakhpur|लखनऊ|कानपुर|वाराणसी|आगरा|नोएडा|गाजियाबाद|मेरठ|प्रयागराज|गोरखपुर/.test(haystack);
  if (hasUP) score += 12;

  const ts = Date.parse(item.pubDate || '');
  if (!Number.isNaN(ts)) {
    const ageHours = Math.max(0, (nowMs - ts) / 36e5);
    if (ageHours <= 24) score += 20;
    else if (ageHours <= 72) score += 12;
    else if (ageHours <= 168) score += 5;
  }
  return score;
}

export function loadState(statePath) {
  if (!fs.existsSync(statePath)) {
    return { postedLinks: [], postedTitles: [], evergreenIndex: 0, runCount: 0, lastRun: null };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    return {
      postedLinks: Array.isArray(raw.postedLinks) ? raw.postedLinks : [],
      postedTitles: Array.isArray(raw.postedTitles) ? raw.postedTitles : [],
      evergreenIndex: Number.isInteger(raw.evergreenIndex) ? raw.evergreenIndex : 0,
      runCount: Number.isInteger(raw.runCount) ? raw.runCount : 0,
      lastRun: raw.lastRun || null
    };
  } catch {
    return { postedLinks: [], postedTitles: [], evergreenIndex: 0, runCount: 0, lastRun: null };
  }
}

const TITLE_STOPWORDS = new Set([
  'में', 'की', 'का', 'के', 'को', 'से', 'पर', 'ने', 'है', 'हैं', 'था', 'थी', 'थे', 'और', 'या', 'भी', 'ही',
  'नहीं', 'गया', 'गई', 'गए', 'किया', 'हुआ', 'हुई', 'हुए', 'लिए', 'साथ', 'एक', 'तो', 'यह', 'वह',
  'in', 'on', 'at', 'of', 'to', 'for', 'the', 'and', 'or', 'with', 'from', 'by', 'is', 'are', 'was', 'were', 'a', 'an'
]);

const SKIP_SYNDICATORS = /\bmsn\.com\b/i;

export function tokenizeTitle(title = '') {
  return new Set(
    String(title)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 2 && !TITLE_STOPWORDS.has(w))
  );
}

export function isDuplicateStory(candidateTitle, postedTitles = []) {
  const cLower = String(candidateTitle || '').trim().toLowerCase();
  const cTokens = tokenizeTitle(candidateTitle);
  for (const prev of postedTitles.slice(0, 60)) {
    const pLower = String(prev || '').trim().toLowerCase();
    if (!pLower) continue;
    if (cLower === pLower) return true;
    const pTokens = tokenizeTitle(prev);
    if (cTokens.size === 0 || pTokens.size === 0) continue;
    let shared = 0;
    for (const t of cTokens) {
      if (pTokens.has(t)) shared += 1;
    }
    const minLen = Math.min(cTokens.size, pTokens.size);
    if (shared >= 3 && shared / minLen >= 0.45) return true;
  }
  return false;
}

export function rankNewsCandidates(items, state) {
  const seenLinks = new Set(state.postedLinks);
  const postedTitles = state.postedTitles || [];
  return items
    .filter((it) => !SKIP_SYNDICATORS.test(it.link || ''))
    .filter((it) => !seenLinks.has(it.link) && !isDuplicateStory(it.title, postedTitles))
    .map((it) => ({ ...it, score: scoreArticle(it) }))
    .filter((it) => it.score >= 20)
    .sort((a, b) => b.score - a.score);
}

export function pickBestNews(items, state) {
  return rankNewsCandidates(items, state)[0] || null;
}

async function fetchAllNews() {
  const all = [];
  for (const feed of [...BING_RSS_FEEDS, ...RSS_FEEDS]) {
    try {
      const res = await fetch(feed.url, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36' } });
      if (!res.ok) continue;
      const xml = await res.text();
      all.push(...parseRssItems(xml, feed.lang));
    } catch {
      // Skip failing feed and continue
    }
  }
  return all;
}

export function extractOgImageUrl(html = '', pageUrl = '') {
  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (!m?.[1]) continue;
    let img = decodeHtml(m[1]);
    if (/lh3\.googleusercontent\.com\/J6_coFbogxhRI9iM864/i.test(img)) continue;
    if (/logo|favicon|default-image|placeholder/i.test(img)) continue;
    if (img.startsWith('//')) img = `https:${img}`;
    else if (img.startsWith('/') && pageUrl) {
      try { img = new URL(img, pageUrl).toString(); } catch { continue; }
    }
    if (/^https?:\/\//i.test(img)) return img;
  }
  return null;
}

export function extractOgTitle(html = '') {
  const patterns = [
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (!m?.[1]) continue;
    const t = decodeHtml(m[1]).replace(/\s*[|\-–—]\s*(Times Now|Dainik|Amar Ujala|Hindustan|Live Hindustan|Medical Dialogues|NDTV|Jagran).*$/i, '').trim();
    if (t.length >= 15) return t;
  }
  return null;
}

async function fetchArticlePhoto(article, outDir) {
  if (!article?.link || /news\.google\.com/i.test(article.link)) return null;
  try {
    const res = await fetch(article.link, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36' }
    });
    if (!res.ok) return null;
    const html = await res.text();
    const fullTitle = extractOgTitle(html);
    if (fullTitle && /\.\.\.$|…$/.test(article.title)) {
      article.title = fullTitle;
    }
    const imgUrl = extractOgImageUrl(html, res.url);
    if (!imgUrl) return null;
    const ir = await fetch(imgUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': res.url }
    });
    if (!ir.ok) return null;
    const ctype = ir.headers.get('content-type') || '';
    if (!ctype.startsWith('image/')) return null;
    const buf = Buffer.from(await ir.arrayBuffer());
    if (buf.length < 10_000) return null; // skip tiny icons/tracking pixels
    const ext = ctype.includes('png') ? 'png' : ctype.includes('webp') ? 'webp' : 'jpg';
    const localPath = path.join(outDir, `source-photo.${ext}`);
    fs.writeFileSync(localPath, buf);
    return { localPath, imgUrl, bytes: buf.length };
  } catch {
    return null;
  }
}

async function callOpenAiCompatibleJson({ url, apiKey, model, prompt, useJsonMode = true }) {
  const body = {
    model,
    temperature: 0.3,
    messages: [
      { role: 'system', content: 'Output valid JSON only.' },
      { role: 'user', content: prompt }
    ]
  };
  if (useJsonMode) body.response_format = { type: 'json_object' };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body)
  });
  if (!res.ok) return null;
  const data = await res.json();
  let raw = data?.choices?.[0]?.message?.content || '';
  raw = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  const parsed = JSON.parse(raw);
  if (!parsed.headline || !Array.isArray(parsed.bullets) || parsed.bullets.length === 0) return null;
  if (FORBIDDEN_COPY_TERMS.test(JSON.stringify(parsed))) return null;
  return parsed;
}

async function rewriteNewsWithAi(article) {
  const prompt = [
    'You are writing a short, high-trust Hindi Facebook post for pharmacy/medical store owners in Uttar Pradesh.',
    'STRICT RULES:',
    '- Use ONLY facts explicitly present in the title/snippet below. Do NOT invent numbers, dates, locations, or raids.',
    '- Write primarily in clean, natural Hindi (Devanagari). Short English terms allowed: UPFSDA, QR, PTR/PTC, FREE.',
    '- NEVER mention Google Drive, Google Sheets, Apps Script, or Cloudflare.',
    '- Return STRICT JSON only with keys: badge, headline, subline, bullets (array of exactly 3 short Hindi strings), question.',
    `Title: ${article.title}`,
    `Source: ${article.source || 'News'}`,
    `Snippet: ${article.description || ''}`
  ].join('\n');

  const providers = [
    { name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', apiKey: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b', useJsonMode: true },
    { name: 'agnes', url: process.env.AGNES_URL || 'https://apihub.agnes-ai.com/v1/chat/completions', apiKey: process.env.AGNES_API_KEY || process.env.AGNES_KEY, model: process.env.AGNES_MODEL || 'agnes-3.0-flash', useJsonMode: false },
    { name: 'nvidia-nim', url: 'https://integrate.api.nvidia.com/v1/chat/completions', apiKey: process.env.NVIDIA_API_KEY, model: process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-bolt-e4b', useJsonMode: false }
  ];

  for (const p of providers) {
    if (!p.apiKey) continue;
    try {
      const result = await callOpenAiCompatibleJson({ ...p, prompt });
      if (result) return { ...result, _provider: p.name };
    } catch {
      // Fall through to next provider
    }
  }
  return null;
}

const SOURCE_HANDLES = [
  [/times now navbharat/i, '@TimesNowNavbharat'],
  [/dainik jagran/i, '@JagranNews'],
  [/amar ujala/i, '@AmarUjala'],
  [/live hindustan|hindustan/i, '@LiveHindustan'],
  [/aaj tak/i, '@aajtak'],
  [/abp news|abp ganga/i, '@abpnews'],
  [/ndtv/i, '@ndtvindia'],
  [/navbharat times/i, '@NavbharatTimes'],
  [/zee news|zee up/i, '@ZeeNews'],
  [/medical dialogues/i, '@medicaldialogues'],
  [/the statesman/i, '@TheStatesmanLtd']
];

function formatSourceTag(sourceName = '') {
  if (!sourceName) return '';
  const match = SOURCE_HANDLES.find(([re]) => re.test(sourceName));
  return match ? `${sourceName} (${match[1]})` : sourceName;
}

export function buildPostContent({ article, rewritten, evergreen, runCount }) {
  const districts = DISTRICT_GROUPS[runCount % DISTRICT_GROUPS.length];
  const tags = ['#UPFSDA', '#UPPharmacy', '#MedicalStoreUP', '#PharmaNewsUP', ...districts].join(' ');

  if (article) {
    const badge = rewritten?.badge || '📰 UP फ़ार्मेसी बड़ी ख़बर';
    const headline = (rewritten?.headline || article.title).slice(0, 110);
    const sourceText = formatSourceTag(article.source);
    const sourceLine = sourceText ? `स्रोत: ${sourceText}` : '';
    const subline = rewritten?.subline || (article.source ? `स्रोत: ${article.source}` : '');
    const bullets = (rewritten?.bullets || [
      'सभी मेडिकल स्टोर व हॉस्पिटल फ़ार्मेसी अपने रिकॉर्ड अपडेट रखें',
      'लाइसेंस, फ़ार्मासिस्ट डिटेल्स व PTR/PTC रेट सार्वजनिक रखें',
      'साप्ताहिक स्टॉक और काउंटर QR डिस्प्ले हमेशा तैयार रखें'
    ]).slice(0, 3);
    const question = rewritten?.question || 'क्या आपके ज़िले में भी जांच तेज़ हुई है? कमेंट में अपना शहर लिखें!';
    const caption = [
      `${badge}`,
      '',
      `${headline}`,
      sourceLine,
      '',
      ...bullets.map((b) => `✅ ${b}`),
      '',
      `🔥 क्या चाहिए UPFSDA नियम के लिए? आपकी अपनी दुकान की वेबसाइट + काउंटर QR कोड + लाइव स्टॉक व PTR/PTC रेट लिस्ट।`,
      `सिर्फ़ 2 मिनट में ख़ुद सेटअप करें — पहले 100 मेडिकल स्टोर के लिए बिल्कुल ₹0 (FREE), उसके बाद पेड प्लान लागू होगा।`,
      `👉 अपना कस्टम लिंक अभी बुक करें: ${PORTAL_URL}`,
      '',
      question,
      '',
      tags
    ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');

    return {
      kind: 'news',
      id: article.link,
      title: article.title,
      badge,
      headline,
      subline,
      bullets,
      offerTitle: 'UPFSDA वेबसाइट + काउंटर QR',
      cta: 'पहले 100 स्टोर बिल्कुल FREE • 2 मिनट में तैयार',
      caption
    };
  }

  const caption = [
    `${evergreen.badge}`,
    '',
    `${evergreen.headline}`,
    `${evergreen.subline}`,
    '',
    ...evergreen.bullets.map((b) => `✅ ${b}`),
    '',
    `🔥 क्या मिलता है? आपकी अपनी UPFSDA वेबसाइट + काउंटर QR कोड + स्टॉक व PTR/PTC रेट लिस्ट।`,
    `सिर्फ़ 2 मिनट में ख़ुद सेटअप करें — पहले 100 रजिस्ट्रेशन बिल्कुल ₹0 (FREE), उसके बाद पेड प्लान लागू होगा।`,
    `👉 अपना कस्टम लिंक अभी बुक करें: ${PORTAL_URL}`,
    '',
    evergreen.question,
    '',
    tags
  ].join('\n');

  return {
    kind: 'evergreen',
    id: evergreen.id,
    title: evergreen.headline,
    badge: evergreen.badge,
    headline: evergreen.headline,
    subline: evergreen.subline,
    bullets: evergreen.bullets,
    offerTitle: 'UPFSDA वेबसाइट + काउंटर QR',
    cta: evergreen.cta,
    caption
  };
}

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildBannerHtml(post, theme, fontPath = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf', photoPath = null) {
  if (photoPath) {
    const headlineSize = post.headline.length > 80 ? 44 : post.headline.length > 52 ? 50 : 56;
    return `<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="UTF-8">
<style>
  @font-face {
    font-family: 'NotoDev';
    src: url('file://${fontPath}') format('truetype');
    font-weight: 700;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 1200px; overflow: hidden; font-family: 'NotoDev', sans-serif; background: #091322; }
  .wrap { width: 1200px; height: 1200px; display: flex; flex-direction: column; justify-content: space-between; background: #091322; }
  .photo-box {
    position: relative;
    width: 1200px;
    height: 610px;
    overflow: hidden;
    background: #111827;
  }
  .photo-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
  }
  .photo-grad {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(9,19,34,0.45) 0%, rgba(9,19,34,0.08) 45%, rgba(9,19,34,0.92) 100%);
  }
  .top-badges {
    position: absolute;
    top: 28px;
    left: 34px;
    right: 34px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .breaking {
    background: #dc2626;
    color: #fff;
    font-size: 30px;
    font-weight: 700;
    padding: 10px 26px;
    border-radius: 999px;
    border: 2px solid #fca5a5;
    box-shadow: 0 8px 20px rgba(0,0,0,0.45);
  }
  .source-tag {
    background: rgba(9,19,34,0.82);
    color: #fde047;
    font-size: 25px;
    font-weight: 700;
    padding: 10px 22px;
    border-radius: 999px;
    border: 2px solid rgba(253,224,71,0.55);
  }
  .body {
    flex: 1;
    padding: 26px 46px 18px 46px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .headline {
    color: #ffffff;
    font-size: ${headlineSize}px;
    font-weight: 700;
    line-height: 1.24;
    text-shadow: 0 4px 16px rgba(0,0,0,0.45);
  }
  .bullets {
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .bullet {
    color: #e2e8f0;
    font-size: 29px;
    font-weight: 700;
    line-height: 1.25;
  }
  .bullet span { color: #4ade80; margin-right: 10px; }
  .offer-row {
    margin-top: 16px;
    background: ${theme.cardBg};
    color: ${theme.cardText};
    border-radius: 18px;
    padding: 14px 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 29px;
    font-weight: 700;
  }
  .price-pill {
    background: #0b192c;
    color: #4ade80;
    padding: 8px 20px;
    border-radius: 12px;
    border: 2px solid #dc2626;
    font-size: 32px;
    white-space: nowrap;
  }
  .cta-bar {
    background: linear-gradient(90deg,#ea580c,#dc2626);
    color: #fff;
    text-align: center;
    font-size: 32px;
    font-weight: 700;
    padding: 20px 24px;
    border-top: 4px solid #fde047;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="photo-box">
    <img src="file://${photoPath}" alt="">
    <div class="photo-grad"></div>
    <div class="top-badges">
      <div class="breaking">${escapeHtml(post.badge)}</div>
    </div>
  </div>
  <div class="body">
    <div class="headline">${escapeHtml(post.headline)}</div>
    <div class="bullets">
      ${post.bullets.slice(0, 2).map((b) => `<div class="bullet"><span>✓</span>${escapeHtml(b)}</div>`).join('\n')}
    </div>
    <div class="offer-row">
      <div><div style="font-size:32px;line-height:1.2;">${escapeHtml(post.offerTitle || 'UPFSDA वेबसाइट + काउंटर QR')}</div><div style="font-size:25px;color:#7f1d1d;margin-top:2px;">${escapeHtml(post.cta)}</div></div>
      <div class="price-pill">₹0 FREE</div>
    </div>
  </div>
  <div class="cta-bar">अपना कस्टम लिंक अभी बुक करें • ${PORTAL_URL.replace('https://', '')}</div>
</div>
</body>
</html>`;
  }

  const headlineSize = post.headline.length > 75 ? 46 : post.headline.length > 50 ? 54 : 62;
  const bulletsHtml = post.bullets
    .map(
      (b) => `<div class="bullet"><div class="check">✓</div><div>${escapeHtml(b)}</div></div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="UTF-8">
<style>
  @font-face {
    font-family: 'NotoDev';
    src: url('file://${fontPath}') format('truetype');
    font-weight: 700;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 1200px; overflow: hidden; font-family: 'NotoDev', sans-serif; }
  .canvas {
    width: 1200px;
    height: 1200px;
    background: ${theme.bg};
    padding: 46px 54px 0 54px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .badge {
    background: ${theme.badgeBg};
    color: ${theme.badgeColor};
    font-size: 31px;
    font-weight: 700;
    padding: 14px 28px;
    border-radius: 999px;
    border: 2px solid rgba(255,255,255,0.45);
    box-shadow: 0 10px 26px rgba(0,0,0,0.35);
  }
  .limit {
    background: #fef08a;
    color: #7f1d1d;
    font-size: 27px;
    font-weight: 700;
    padding: 12px 24px;
    border-radius: 999px;
    border: 2px solid #eab308;
    white-space: nowrap;
  }
  .headline {
    margin-top: 34px;
    color: #ffffff;
    font-size: ${headlineSize}px;
    font-weight: 700;
    line-height: 1.22;
    text-shadow: 0 6px 22px rgba(0,0,0,0.45);
  }
  .subline {
    margin-top: 14px;
    color: ${theme.accent};
    font-size: 29px;
    font-weight: 700;
  }
  .bullets {
    margin-top: 32px;
    background: rgba(255,255,255,0.09);
    border: 2px solid rgba(255,255,255,0.2);
    border-radius: 26px;
    padding: 30px 34px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .bullet {
    display: flex;
    align-items: center;
    gap: 20px;
    color: #ffffff;
    font-size: 33px;
    font-weight: 700;
    line-height: 1.28;
  }
  .check {
    width: 48px;
    height: 48px;
    flex-shrink: 0;
    border-radius: 14px;
    background: #22c55e;
    color: #052e16;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 31px;
    font-weight: 700;
  }
  .offer-strip {
    margin-top: 28px;
    background: ${theme.cardBg};
    color: ${theme.cardText};
    border-radius: 24px;
    padding: 22px 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 3px solid rgba(255,255,255,0.75);
    box-shadow: 0 14px 34px rgba(0,0,0,0.3);
  }
  .offer-text {
    font-size: 32px;
    font-weight: 700;
    line-height: 1.25;
  }
  .offer-price {
    background: #0b192c;
    color: #4ade80;
    font-size: 46px;
    font-weight: 700;
    padding: 12px 26px;
    border-radius: 16px;
    border: 3px solid #dc2626;
    white-space: nowrap;
  }
  .footer {
    margin: 0 -54px;
  }
  .url-line {
    text-align: center;
    color: #e2e8f0;
    font-size: 26px;
    font-weight: 700;
    padding: 16px 20px;
  }
  .cta-bar {
    background: ${theme.ctaBg};
    color: #ffffff;
    text-align: center;
    font-size: 38px;
    font-weight: 700;
    padding: 26px 24px;
    border-top: 4px solid #fde047;
  }
</style>
</head>
<body>
<div class="canvas">
  <div>
    <div class="top-row">
      <div class="badge">${escapeHtml(post.badge)}</div>
      <div class="limit">केवल पहले 100 स्टोर</div>
    </div>
    <div class="headline">${escapeHtml(post.headline)}</div>
    <div class="subline">${escapeHtml(post.subline)}</div>
    <div class="bullets">
      ${bulletsHtml}
    </div>
    <div class="offer-strip">
      <div class="offer-text">UPFSDA वेबसाइट + काउंटर QR<br>${escapeHtml(post.cta)}</div>
      <div class="offer-price">₹0 FREE</div>
    </div>
  </div>
  <div class="footer">
    <div class="url-line">अपना कस्टम लिंक अभी बुक करें • ${PORTAL_URL.replace('https://', '')}</div>
    <div class="cta-bar">100 रजिस्ट्रेशन के बाद पेड प्लान लागू होगा</div>
  </div>
</div>
</body>
</html>`;
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const p = execFileSync('which', [bin], { encoding: 'utf8' }).trim();
      if (p) return p;
    } catch {
      // try next
    }
  }
  throw new Error('No Chromium/Google Chrome binary found. Set CHROME_PATH.');
}

function findDevanagariFont() {
  const candidates = [
    '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansDevanagari-Bold.otf',
    '/usr/share/fonts/noto/NotoSansDevanagari-Bold.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const out = execFileSync('fc-list', [':lang=hi', 'file'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((l) => l.split(':')[0].trim())
      .find((p) => /bold/i.test(p) && fs.existsSync(p));
    if (out) return out;
  } catch {
    // ignore
  }
  return candidates[0];
}

function renderBannerPng(htmlPath, pngPath) {
  const chrome = findChrome();
  execFileSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1200,1200',
    '--hide-scrollbars',
    `--screenshot=${pngPath}`,
    `file://${htmlPath}`
  ], { stdio: 'inherit' });
}

async function publishToFacebook({ pageId, token, imagePath, caption }) {
  const buf = fs.readFileSync(imagePath);
  const form = new FormData();
  form.append('source', new Blob([buf], { type: 'image/png' }), path.basename(imagePath));
  form.append('caption', caption);
  form.append('published', 'true');
  form.append('access_token', token);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/photos`, {
    method: 'POST',
    body: form
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Graph API error: ${JSON.stringify(data.error || data)}`);
  }
  return data;
}

function parseFlags(argv) {
  const flags = { live: false, dryRun: true, forceEvergreen: false, statePath: DEFAULT_STATE_PATH, outDir: DEFAULT_OUT_DIR };
  for (const a of argv) {
    if (a === '--live') { flags.live = true; flags.dryRun = false; }
    else if (a === '--dry-run') { flags.dryRun = true; flags.live = false; }
    else if (a === '--force-evergreen') flags.forceEvergreen = true;
    else if (a.startsWith('--state=')) flags.statePath = path.resolve(a.slice(8));
    else if (a.startsWith('--out-dir=')) flags.outDir = path.resolve(a.slice(10));
  }
  return flags;
}

async function main() {
  loadEnvFile();
  const flags = parseFlags(process.argv.slice(2));
  const state = loadState(flags.statePath);
  fs.mkdirSync(flags.outDir, { recursive: true });

  let article = null;
  let rewritten = null;
  let sourcePhoto = null;
  if (!flags.forceEvergreen) {
    const items = await fetchAllNews();
    const candidates = rankNewsCandidates(items, state).slice(0, 6);
    // Prefer a candidate with a real photo and non-truncated headline
    let fallbackArticle = null;
    for (const cand of candidates) {
      const photo = await fetchArticlePhoto(cand, flags.outDir);
      if (isDuplicateStory(cand.title, state.postedTitles)) continue;
      if (photo && !/\.\.\.$|…$/.test(cand.title)) {
        article = cand;
        sourcePhoto = photo;
        break;
      }
      if (!fallbackArticle && !/\.\.\.$|…$/.test(cand.title)) {
        fallbackArticle = { cand, photo };
      }
    }
    if (!article && fallbackArticle) {
      article = fallbackArticle.cand;
      sourcePhoto = fallbackArticle.photo;
    }
    if (article) {
      rewritten = await rewriteNewsWithAi(article);
    }
  }

  const evergreen = EVERGREEN_POSTS[state.evergreenIndex % EVERGREEN_POSTS.length];
  const post = buildPostContent({ article, rewritten, evergreen, runCount: state.runCount });

  if (FORBIDDEN_COPY_TERMS.test(post.caption) || FORBIDDEN_COPY_TERMS.test(post.headline)) {
    throw new Error('Aborting: forbidden internal tech term detected in public copy.');
  }

  const theme = THEMES[state.runCount % THEMES.length];
  const fontPath = findDevanagariFont();
  const htmlPath = path.join(flags.outDir, 'daily-post.html');
  const pngPath = path.join(flags.outDir, 'daily-post.png');
  fs.writeFileSync(htmlPath, buildBannerHtml(post, theme, fontPath, sourcePhoto?.localPath || null), 'utf8');
  renderBannerPng(htmlPath, pngPath);

  console.log(JSON.stringify({
    mode: flags.live ? 'LIVE' : 'DRY_RUN',
    kind: post.kind,
    theme: theme.name,
    hasRealPhoto: !!sourcePhoto,
    sourcePhotoUrl: sourcePhoto?.imgUrl || null,
    fontPath,
    pngPath,
    pngBytes: fs.statSync(pngPath).size,
    sourceTitle: article?.title || null,
    sourceName: article?.source || null,
    sourceLink: article?.link || null,
    aiProvider: rewritten?._provider || null,
    caption: post.caption
  }, null, 2));

  if (!flags.live) return;

  const pageId = process.env.FB_PAGE_ID || DEFAULT_PAGE_ID;
  const token = process.env.FB_PAGE_ACCESS_TOKEN || '';
  if (!token) throw new Error('Missing FB_PAGE_ACCESS_TOKEN secret.');

  const result = await publishToFacebook({ pageId, token, imagePath: pngPath, caption: post.caption });
  console.log('PUBLISHED:', JSON.stringify(result));

  if (post.kind === 'news' && article) {
    state.postedLinks = [article.link, ...state.postedLinks].slice(0, 300);
    state.postedTitles = [article.title, ...state.postedTitles].slice(0, 300);
  } else {
    state.evergreenIndex = (state.evergreenIndex + 1) % EVERGREEN_POSTS.length;
  }
  state.runCount += 1;
  state.lastRun = new Date().toISOString();
  fs.mkdirSync(path.dirname(flags.statePath), { recursive: true });
  fs.writeFileSync(flags.statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
