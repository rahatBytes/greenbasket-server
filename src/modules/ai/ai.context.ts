import type { HydratedDocument } from 'mongoose';
import {
  ACTIVE_ORDER_STATUSES,
  CATEGORIES,
  LOW_STOCK_MAX,
  ORDER_STATUS,
} from '../../config/constants.js';
import { Cart } from '../cart/cart.model.js';
import { addToCart } from '../cart/cart.service.js';
import { Order } from '../order/order.model.js';
import { Transaction } from '../payment/payment.model.js';
import { Product } from '../product/product.model.js';
import { Store } from '../store/store.model.js';
import { User, type IUser } from '../user/user.model.js';
import { escapeRegex } from '../../utils/helpers.js';

export type ViewerRole = 'guest' | 'customer' | 'manager' | 'admin';

export type ViewerAddress = {
  latin: string;
  bangla: string;
};

export const resolveViewerAddress = (
  role: ViewerRole,
  name?: string | null
): ViewerAddress => {
  if (role === 'admin') return { latin: 'Admin', bangla: 'Admin' };
  const cleanName = (name ?? '').replace(/\s+/g, ' ').trim();
  if (role === 'customer' && cleanName) {
    return { latin: `Mr. ${cleanName}`, bangla: `মি. ${cleanName}` };
  }
  if (role === 'manager' && cleanName) {
    return { latin: `Mr. ${cleanName}`, bangla: `মি. ${cleanName}` };
  }
  return { latin: 'Sir/Madam', bangla: 'স্যার/ম্যাডাম' };
};

export type CatalogueItem = {
  productId: string;
  name: string;
  category: string;
  price: number;
  regularPrice: number;
  discountedPrice: number | null;
  discountPercent: number;
  unit: string;
  stock: number;
  image: string;
  storeName: string;
  description?: string;
  url: string;
};

export type BudgetBasket = {
  budget: number;
  total: number;
  items: CatalogueItem[];
};

export type CartActionStatus =
  | 'added'
  | 'added_basket'
  | 'insufficient_stock'
  | 'out_of_stock'
  | 'product_not_found'
  | 'missing_product'
  | 'not_logged_in'
  | 'not_customer';

export type CartProductSummary = Pick<
  CatalogueItem,
  'productId' | 'name' | 'price' | 'regularPrice' | 'discountedPrice' | 'unit' | 'stock' | 'image' | 'storeName' | 'url'
>;

export type CartActionResult = {
  requested: true;
  status: CartActionStatus;
  product?: CartProductSummary;
  items?: { product: CartProductSummary; quantity: number }[];
  basketTotal?: number;
  budget?: number;
  requestedQuantity?: number;
  addedQuantity?: number;
  availableStock?: number;
  maxAddable?: number;
  existingCartQuantity?: number;
  cartQuantityAfter?: number;
  cartItemCount?: number;
  cartSubtotal?: number;
  cartTotal?: number;
  deliveryCharge?: number;
};

export type AssistantContext = {
  viewer: { role: ViewerRole; name?: string; address: ViewerAddress };
  budget: number | null;
  budgetBasket: BudgetBasket | null;
  catalogue: CatalogueItem[];
  cartAction?: CartActionResult;
  loginRequired?: boolean;
  account?: Record<string, unknown>;
  manager?: Record<string, unknown>;
  admin?: Record<string, unknown>;
};

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const MAX_BUDGET = 1_000_000;

export const normalizeDigits = (text: string) =>
  text.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));

const isoDate = (value?: Date | string) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const effectivePrice = (product: {
  regularPrice: number;
  discountedPrice?: number | null;
}) =>
  product.discountedPrice != null && product.discountedPrice < product.regularPrice
    ? product.discountedPrice
    : product.regularPrice;

const STOPWORDS = new Set([
  // English function and query words
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being', 'to', 'of', 'in',
  'on', 'at', 'by', 'or', 'it', 'its', 'me', 'my', 'mine', 'we', 'us', 'our', 'you', 'your',
  'yours', 'i', 'im', 'ive', 'can', 'could', 'would', 'should', 'will', 'shall', 'do', 'does',
  'did', 'have', 'has', 'had', 'and', 'for', 'with', 'from', 'about', 'some', 'any', 'all',
  'this', 'that', 'these', 'those', 'give', 'show', 'tell', 'need', 'want', 'please', 'pls',
  'plz', 'hello', 'hi', 'hey', 'help', 'list', 'under', 'within', 'below', 'less', 'than', 'max',
  'maximum', 'budget', 'around', 'near', 'approx', 'approximately', 'taka', 'takar', 'taker',
  'tk', 'bdt', 'price', 'prices', 'rate', 'cheap', 'cheapest', 'best', 'fresh', 'grocery',
  'groceries', 'basket', 'bazar', 'bajar', 'bazaar', 'market', 'shopping', 'order', 'orders',
  'profile', 'account', 'update', 'upodate', 'updte', 'status', 'pending', 'complete',
  'completed', 'fail', 'failed', 'deliver', 'delivered', 'delivery', 'payment', 'payments',
  'paid', 'unpaid', 'cancel', 'cancelled', 'canceled', 'store', 'stores', 'manager', 'managers',
  'admin', 'admins', 'stock', 'low', 'out', 'total', 'revenue', 'sales', 'sale', 'dashboard',
  'how', 'many', 'much', 'what', 'which', 'when', 'where', 'who', 'whom', 'why', 'name', 'names',
  'phone', 'mobile', 'number', 'email', 'address', 'photo', 'picture', 'image', 'avatar',
  'contact', 'info', 'information', 'details', 'detail', 'role', 'current', 'currently', 'now',
  'today', 'recent', 'recently', 'check', 'see', 'view', 'find', 'get', 'know', 'ok', 'okay',
  'thanks', 'thank', 'weekly', 'daily', 'monthly', 'healthy', 'breakfast', 'lunch', 'dinner',
  'meal', 'meals', 'recipe', 'recipes', 'ingredient', 'ingredients', 'ideas', 'idea', 'suggest',
  'suggestions', 'suggestion', 'recommend', 'recommendation', 'recommendations', 'buy', 'purchase',
  'items', 'item', 'product', 'products', 'available', 'availability', 'cost', 'costs', 'value',
  'good', 'better', 'nice', 'tasty', 'yummy', 'chef', 'menu', 'dish', 'dishes', 'cook', 'cooking',
  'make', 'making', 'home', 'household', 'essentials', 'essential', 'everyday', 'day', 'days',
  'week', 'month', 'per', 'person', 'people', 'family', 'small', 'big', 'large', 'medium', 'pack',
  'packs', 'kg', 'gram', 'grams', 'gm', 'litre', 'liter', 'ltr', 'piece', 'pieces', 'pcs',
  'dozen', 'bottle', 'bottles', 'bazars', 'baskets', 'lists', 'add', 'cart', 'into', 'put',
  'vegetable', 'vegetables', 'fruit', 'fruits', 'snack', 'snacks', 'beverage', 'beverages',
  'drink', 'drinks', 'spice', 'spices', 'dairy', 'bakery', 'grain', 'grains', 'party', 'for',
  'amake', 'daw', 'dio', 'diye', 'dedao', 'dedaw', 'jaldi', 'taratari', 'please', 'plz',
  // Banglish function and filler words
  'amar', 'ami', 'amake', 'amader', 'apni', 'apnar', 'apnader', 'tumi', 'tomar', 'tomader',
  'tader', 'tahole', 'tobe', 'ebong', 'r', 'o', 'e', 'er', 'ta', 'tar', 'tai', 'take', 'gulo',
  'gulor', 'guli', 'gusto', 'koto', 'koti', 'koy', 'koyta', 'koyti', 'koita', 'kotogulo',
  'kotota', 'ki', 'kii', 'keno', 'ken', 'kemon', 'kmon', 'kemne', 'kivabe', 'kibhabe', 'kivhabe',
  'kibhabe', 'kothay', 'koi', 'kono', 'kon', 'konta', 'kotha', 'kothar', 'chai', 'chaitesi',
  'chaitam', 'dao', 'de', 'den', 'din', 'dio', 'diben', 'korbo', 'korbu', 'korben', 'korun',
  'koro', 'kore', 'korar', 'korte', 'korsi', 'korchi', 'korlam', 'korechi', 'koreche', 'korechhe',
  'hobe', 'hbe', 'hoy', 'hoye', 'hoyeche', 'hoyse', 'hocche', 'ache', 'achhe', 'achen', 'achi',
  'chilo', 'chilona', 'holo', 'halo', 'hole', 'jodi', 'jonno', 'lagbe', 'lage', 'laga', 'darkar',
  'dorkar', 'valo', 'bhalo', 'sosta', 'shosta', 'beshi', 'kom', 'kome', 'ekta', 'ektu', 'ektu',
  'kichu', 'kichhu', 'sob', 'shob', 'more', 'aro', 'abaro', 'abar', 'again', 'janta', 'jante',
  'janina', 'jani', 'jana', 'janan', 'bolo', 'bolun', 'bolen', 'dekhan', 'dekhao', 'dekha',
  'dekhaw', 'dekhte', 'cholo', 'cholen', 'dawa', 'daw', 'bhai', 'vai', 'dada', 'apu', 'sir',
  'madam', 'assalamu', 'alaikum', 'assalamualaikum', 'salam', 'walaikum', 'welcome', 'fine',
  'cool', 'great', 'awesome', 'super', 'dhonnobad', 'dhonyobad', 'moddhe', 'vitor', 'bhitor',
  'bhitore', 'vitore', 'niche', 'upor', 'upore', 'dam', 'daam', 'jinis', 'jinish', 'bostu',
  'one', 'ek', 'two', 'dui', 'three', 'tin', 'four', 'char', 'five', 'panch',
  'six', 'choy', 'seven', 'saat', 'eight', 'aat', 'nine', 'noy', 'ten', 'dosh',
]);

const PRODUCT_SYNONYMS: Record<string, string[]> = {
  chal: ['rice'],
  chaler: ['rice'],
  চাল: ['rice'],
  bhat: ['rice'],
  ভাত: ['rice'],
  dal: ['dal', 'lentil', 'lentils', 'pulse'],
  daal: ['dal', 'lentil', 'lentils', 'pulse'],
  ডাল: ['dal', 'lentil', 'lentils', 'pulse'],
  tel: ['oil'],
  তেল: ['oil'],
  chini: ['sugar'],
  চিনি: ['sugar'],
  doodh: ['milk'],
  dudh: ['milk'],
  দুধ: ['milk'],
  dim: ['egg', 'eggs'],
  ডিম: ['egg', 'eggs'],
  murgi: ['chicken'],
  murgir: ['chicken'],
  মুরগি: ['chicken'],
  mangsho: ['meat', 'chicken', 'beef', 'mutton'],
  মাংস: ['meat', 'chicken', 'beef', 'mutton'],
  mach: ['fish'],
  macher: ['fish'],
  মাছ: ['fish'],
  alu: ['potato'],
  আলু: ['potato'],
  peyaj: ['onion'],
  piyaj: ['onion'],
  পেঁয়াজ: ['onion'],
  roshun: ['garlic'],
  rasun: ['garlic'],
  রসুন: ['garlic'],
  ada: ['ginger'],
  আদা: ['ginger'],
  tomato: ['tomato'],
  টমেটো: ['tomato'],
  sobji: ['vegetable', 'vegetables'],
  shobji: ['vegetable', 'vegetables'],
  সবজি: ['vegetable', 'vegetables'],
  fol: ['fruit', 'fruits'],
  ফল: ['fruit', 'fruits'],
  apple: ['apple'],
  আপেল: ['apple'],
  kola: ['banana'],
  কলা: ['banana'],
  ruti: ['bread'],
  রুটি: ['bread'],
  cha: ['tea'],
  চা: ['tea'],
  coffee: ['coffee'],
  কফি: ['coffee'],
  moshla: ['spice', 'spices', 'masala'],
  masala: ['spice', 'spices', 'masala'],
  মসলা: ['spice', 'spices', 'masala'],
  ghee: ['ghee'],
  ঘি: ['ghee'],
  moyda: ['flour'],
  ময়দা: ['flour'],
  lon: ['salt'],
  lobon: ['salt'],
  লবণ: ['salt'],
  biscuit: ['biscuit', 'biscuits'],
  বিস্কুট: ['biscuit', 'biscuits'],
  cake: ['cake'],
  কেক: ['cake'],
  juice: ['juice'],
  জুস: ['juice'],
  holud: ['turmeric'],
  হলুদ: ['turmeric'],
  begun: ['brinjal', 'eggplant'],
  বেগুন: ['brinjal', 'eggplant'],
  alur: ['potato'],
  peyajer: ['onion'],
  piyajer: ['onion'],
  roshuner: ['garlic'],
  rasuner: ['garlic'],
  adar: ['ginger'],
  tomater: ['tomato'],
  daler: ['dal', 'lentil', 'lentils', 'pulse'],
  daaler: ['dal', 'lentil', 'lentils', 'pulse'],
  teler: ['oil'],
  chiner: ['sugar'],
  doodher: ['milk'],
  dudher: ['milk'],
  dimer: ['egg', 'eggs'],
  mangshor: ['meat', 'chicken', 'beef', 'mutton'],
  shobjir: ['vegetable', 'vegetables'],
  sojir: ['vegetable', 'vegetables'],
  foler: ['fruit', 'fruits'],
  chaer: ['tea'],
  mosholar: ['spice', 'spices', 'masala'],
  masalar: ['spice', 'spices', 'masala'],
  moydar: ['flour'],
  londer: ['salt'],
  loboner: ['salt'],
  kolar: ['banana'],
  beguner: ['brinjal', 'eggplant'],
  holuder: ['turmeric'],
  murgite: ['chicken'],
};

// Only explicit category words live here. Specific products (milk, egg, rice, chicken,
// fish, tea, bread, ...) are matched as keywords so a request for "milk" never returns
// every Dairy & Eggs product.
const CATEGORY_HINTS: Record<string, string[]> = {
  Vegetables: ['vegetable', 'vegetables', 'sobji', 'shobji', 'সবজি', 'সবজির'],
  Fruits: ['fruit', 'fruits', 'fol', 'ফলের', 'ফল'],
  'Dairy & Eggs': ['dairy', 'ডেইরি', 'দুগ্ধ'],
  'Rice & Grains': ['grain', 'grains', 'rice & grains', 'rice and grains', 'শস্য'],
  Snacks: ['snack', 'snacks', 'স্ন্যাকস'],
  Beverages: ['beverage', 'beverages', 'drink', 'drinks', 'পানীয়'],
  Spices: ['spice', 'spices', 'masala', 'মসলা', 'মশলা'],
  Bakery: ['bakery', 'বেকারি'],
  'Meat & Fish': ['meat & fish', 'meat and fish'],
  Others: [],
};

const GROCERY_LIST_RE =
  /\b(?:grocery|groceries|bazar|bajar|bazaar|shopping|weekly|monthly|meal|meals|recipe|recipes|breakfast|lunch|dinner|healthy|ingredients?|list)\b|বাজার|কেনাকাটা|খাবার|রেসিপি|নাস্তা|লিস্ট|তালিকা/i;

// Words that describe a category, not a specific product. They must not narrow a
// category query down to product-name matching.
const GENERIC_CATEGORY_TERMS = new Set([
  'vegetable', 'vegetables', 'fruit', 'fruits', 'snack', 'snacks', 'beverage',
  'beverages', 'drink', 'drinks', 'spice', 'spices', 'masala', 'dairy', 'bakery',
  'grain', 'grains',
]);

const HOW_TO_RE =
  /\bhow\s+(?:do|to|can|should|could)\b|\bkivabe\b|\bkibhabe\b|\bkivhabe\b|\bkemne\b|\bkemon\s+kore\b|কিভাবে|কীভাবে|কেমনে/i;

const CART_WORD_RE = /\bcart\b|কার্ট|কারটে/i;
const ADD_VERB_RE =
  /\b(?:add|put|insert|include|dukhao|dhukao|dhalo|dalo|diye\s+(?:dao|daw|de|dio|din|den|diben)|kore\s+(?:dao|daw|de|dio|din|den|diben)|kore\s+dibo|please\s+add|add\s+please)\b|অ্যাড|অ্যাড\s*কর|যোগ\s*কর|ঢুকিয়ে|দিয়ে\s*দাও|দিয়ে\s*দিও|করে\s*দাও|করে\s*দিন|করে\s*দিও|করে\s*দেবেন/i;

const CART_IMPERATIVE_RE =
  /\b(?:add|অ্যাড|যোগ)\b.*\b(?:kore\s+(?:dao|daw|de|dio|din|den|diben|koro|korun)|koro|korun|korben|dao|daw|dio|din|den|diben|please)\b|\b(?:kore\s+(?:dao|daw|de|dio|din|den|diben))\b|অ্যাড\s*কর[েো]?\s*(?:দাও|দিও|দিন|দেবেন)|যোগ\s*কর[েো]?\s*(?:দাও|দিও|দিন)|(?:দিয়ে|করে)\s*(?:দাও|দিও|দিন)/i;

const PERSONAL_QUERY_RE =
  /\b(?:my|mine|amake|amar|amader)\b|আমার|আমাকে|আমাদের/i;
const PERSONAL_TOPIC_RE =
  /\b(?:orders?|profile|account|cart|purchases?|payments?|spent|spending|address|phone|email)\b|অর্ডার|প্রোফাইল|একাউন্ট|কার্ট|পেমেন্ট|ঠিকানা|ফোন|ইমেইল/i;

const SERVICE_INTENT_RE =
  /\b(?:orders?|profile|account|dashboard|login|sign\s*in|signin|sign\s*up|password|store|manager|admin|revenue|pending|completed?|failed|cancel(?:led)?|payment|paid|unpaid|stock|low\s*stock|sales?|transaction|transactions?|approv(?:e|al)|name|phone|mobile|address|email|photo|picture|image|avatar|contact|role|how\s+do\s+i|how\s+to|kivabe|kibhabe|kivhabe)\b|অর্ডার|প্রোফাইল|একাউন্ট|ড্যাশবোর্ড|লগইন|পাসওয়ার্ড|স্টোর|ম্যানেজার|অ্যাডমিন|রেভিনিউ|পেন্ডিং|কমপ্লিট|ফেইল|পেমেন্ট|স্টক|ট্রানজেকশন|কিভাবে|কীভাবে|নাম|ফোন|মোবাইল|ঠিকানা|ইমেইল|ছবি|তথ্য|ভূমিকা/i;

const SMALL_TALK_RE =
  /^(?:hi|hello|hey|hiya|hey\s+there|good\s+(?:morning|afternoon|evening)|thanks?|thank\s+you|ok(?:ay)?|assalamu?\s+alaikum|salam|হ্যালো|হাই|সালাম|আসসালামু\s*আলাইকুম|ধন্যবাদ|ঠিক\s*আছে)[\s!.,।]*$/i;

export const extractBudget = (message: string): number | null => {
  const text = normalizeDigits(message).toLowerCase();
  const patterns = [
    /(?:under|within|below|less\s+than|max(?:imum)?|budget|moddhe|bhitore|vitore|niche|মধ্যে|নিচে|কম)\D{0,12}?(\d{2,6})/i,
    /(?:৳|tk\.?|taka|takar|taker|bdt)\s*(\d{2,6})/i,
    /(\d{2,6})\s*(?:৳|tk\.?|taka(?:r|e)?|taker|bdt|টাকা(?:র|য়)?|এর\s*মধ্যে|মধ্যে|ভিতরে|ভেতরে|moddhe|bhitore|vitore|er\s+moddhe|er\s+vitor)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const raw = match?.[1];
    if (!raw) continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0 && value <= MAX_BUDGET) return value;
  }
  return null;
};

export const extractCategories = (message: string): string[] => {
  const lower = normalizeDigits(message).toLowerCase();
  const lowerCategories = CATEGORIES.filter((category) => lower.includes(category.toLowerCase()));
  const matched = new Set<string>(lowerCategories);

  for (const [category, hints] of Object.entries(CATEGORY_HINTS)) {
    if (matched.has(category)) continue;
    if (hints.some((hint) => matchesTerm(lower, hint))) matched.add(category);
  }
  return [...matched];
};

const matchesTerm = (text: string, term: string) => {
  if (/^[a-z0-9\s&]+$/i.test(term)) {
    return new RegExp(`\\b${escapeRegex(term)}\\b`, 'i').test(text);
  }
  // Bangla terms need a word boundary check: "চা" must not match inside "চাল".
  let from = 0;
  while (from <= text.length) {
    const index = text.indexOf(term, from);
    if (index < 0) return false;
    const before = index > 0 ? text[index - 1] : '';
    const after = text[index + term.length] ?? '';
    const wordChar = /[\p{L}\p{M}]/u;
    if (!(before && wordChar.test(before)) && !(after && wordChar.test(after))) return true;
    from = index + 1;
  }
  return false;
};

export const extractSearchTerms = (message: string): string[] => {
  const lower = normalizeDigits(message).toLowerCase();
  const terms = new Set<string>();

  for (const [key, mapped] of Object.entries(PRODUCT_SYNONYMS)) {
    if (matchesTerm(lower, key)) {
      for (const term of mapped) terms.add(term);
    }
  }

  const asciiTokens = lower.match(/[a-z0-9]+/g) ?? [];
  for (const raw of asciiTokens) {
    if (/\d/.test(raw) || STOPWORDS.has(raw)) continue;
    const token = raw.replace(/(?:gulo|gulor|er)$/, '');
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    terms.add(token);
  }

  for (const generic of GENERIC_CATEGORY_TERMS) terms.delete(generic);
  return [...terms].slice(0, 10);
};

// Cart requests: "3 kg rice cart e add kore daw", "add 2 milk to cart",
// "৩ কেজি চাল কার্টে অ্যাড করে দাও". How-to questions never mutate the cart.
export const isAddToCartIntent = (message: string): boolean => {
  const text = message.trim();
  if (!text || HOW_TO_RE.test(text)) return false;
  const hasCart = CART_WORD_RE.test(text);
  const hasAdd = ADD_VERB_RE.test(text) || /\badd\b|অ্যাড|যোগ/i.test(text);
  if (hasCart && hasAdd) return true;
  if (!hasAdd) return false;
  if (/\b(?:order|checkout|buy\s+now|place\s+order)\b|অর্ডার\s*(?:কর|প্লেস)/i.test(text)) {
    return false;
  }
  if (extractQuantityInfo(text)) return true;
  return /\b(?:kore\s+(?:dao|daw|de|dio|din|den|diben))\b|করে\s*(?:দাও|দিও|দিন|দেবেন)/i.test(text);
};

const BANGLA_NUMBER_WORDS: Record<string, number> = {
  'এক': 1, 'দুই': 2, 'দুটো': 2, 'দুইটা': 2, 'তিন': 3, 'তিনটা': 3, 'চার': 4, 'চারটা': 4,
  'পাঁচ': 5, 'পাঁচটা': 5, 'ছয়': 6, 'ছয়টা': 6, 'সাত': 7, 'সাতটা': 7, 'আট': 8, 'আটটা': 8,
  'নয়': 9, 'নয়টা': 9, 'দশ': 10, 'দশটা': 10,
};

const LATIN_NUMBER_WORDS: Record<string, number> = {
  one: 1, ek: 1, two: 2, dui: 2, three: 3, tin: 3, four: 4, char: 4, five: 5,
  panch: 5, six: 6, choy: 6, seven: 7, saat: 7, eight: 8, aat: 8, nine: 9, noy: 9,
  ten: 10, dosh: 10,
};

const replaceQuantityWords = (text: string) => {
  let out = text;
  // "ekta / duita / tinta" -> "1 ta / 2 ta / 3 ta"
  out = out.replace(
    /\b(ek|dui|tin|char|panch|choy|saat|aat|noy|dosh)ta\b/gi,
    (_match, word: string) => `${LATIN_NUMBER_WORDS[word.toLowerCase()] ?? ''} ta`
  );
  out = out.replace(
    /\b(one|ek|two|dui|three|tin|four|char|five|panch|six|choy|seven|saat|eight|aat|nine|noy|ten|dosh)\b/gi,
    (match) => String(LATIN_NUMBER_WORDS[match.toLowerCase()] ?? match)
  );
  const banglaWordAlt = Object.keys(BANGLA_NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
  out = out.replace(
    new RegExp(banglaWordAlt, 'gu'),
    (match) => String(BANGLA_NUMBER_WORDS[match] ?? match)
  );
  return out;
};

type QuantityInfo = { quantity: number; unit: string | null };

const ASCII_QTY_RE =
  /(\d+(?:\.\d+)?)\s*(kg|kgs|kilograms?|kilos?|grams?|gms?|gm|g|litres?|liters?|ltrs?|ltr|l|ml|pcs?|pieces?|packs?|packets?|bottles?|dozen|ta|ti)(?![a-z])/i;
const BANGLA_QTY_RE = /(\d+(?:\.\d+)?)\s*(কেজি|কিলো|গ্রাম|লিটার|মিলি|পিস|টা|টি|প্যাকেট|প্যাক|বোতল|ডজন|হালি)/;
const PLAIN_QTY_RE = /(\d+(?:\.\d+)?)/;

export const extractQuantityInfo = (message: string): QuantityInfo | null => {
  let text = replaceQuantityWords(normalizeDigits(message).toLowerCase());
  // Currency amounts are budget, not quantity.
  text = text
    .replace(/(?:৳|tk\.?|bdt|taka|takar|taker|টাকা|টাকার)\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/\d+(?:\.\d+)?\s*(?:৳|tk\.?|bdt|taka|takar|taker|টাকা|টাকার)/gi, ' ');

  const candidates: { index: number; value: number; unit: string | null }[] = [];
  for (const regex of [ASCII_QTY_RE, BANGLA_QTY_RE]) {
    const global = new RegExp(regex.source, 'gi');
    for (const match of text.matchAll(global)) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) {
        candidates.push({ index: match.index ?? 0, value, unit: match[2] ?? null });
      }
    }
  }
  if (candidates.length === 0) {
    const plain = text.match(PLAIN_QTY_RE);
    if (!plain) return null;
    const value = Number(plain[1]);
    return Number.isFinite(value) && value > 0 ? { quantity: value, unit: null } : null;
  }
  candidates.sort((a, b) => a.index - b.index);
  return { quantity: candidates[0].value, unit: candidates[0].unit };
};

const parseUnitAmount = (amount: number, unit?: string | null) => {
  if (!unit) return null;
  const u = unit.trim().toLowerCase();
  if (/^(?:kg|kgs|kilograms?|kilos?|কেজি|কিলো)$/.test(u)) return { dim: 'mass', base: amount * 1000 };
  if (/^(?:g|gm|grams?|gram|গ্রাম)$/.test(u)) return { dim: 'mass', base: amount };
  if (/^(?:l|ltr|ltrs?|litres?|liters?|লিটার)$/.test(u)) return { dim: 'volume', base: amount * 1000 };
  if (/^(?:ml|মিলি)$/.test(u)) return { dim: 'volume', base: amount };
  if (/^(?:dozen|ডজন)$/.test(u)) return { dim: 'count', base: amount * 12 };
  if (/^(?:pcs?|pieces?|পিস|ta|ti|টা|টি)$/.test(u)) return { dim: 'count', base: amount };
  return { dim: 'count', base: amount };
};

const parseProductUnit = (unit: string) => {
  const normalized = normalizeDigits(unit).toLowerCase().trim();
  const match = normalized.match(
    /(\d+(?:\.\d+)?)\s*(kg|kgs|kilograms?|kilos?|কেজি|কিলো|grams?|gms?|gm|g|গ্রাম|litres?|liters?|ltrs?|ltr|l|লিটার|ml|মিলি|pcs?|pieces?|পিস|dozen|ডজন|bottles?|বোতল|packs?|packets?|প্যাকেট|প্যাক|ta|ti|টা|টি)?/i
  );
  if (!match || !match[1]) return null;
  return parseUnitAmount(Number(match[1]), match[2] ?? null);
};

const resolveCartQuantity = (item: CatalogueItem, info: QuantityInfo | null): number => {
  if (!info) return 1;
  let qty = Math.max(1, Math.round(info.quantity));
  const requestedUnit = parseUnitAmount(info.quantity, info.unit);
  const productUnit = parseProductUnit(item.unit);
  if (requestedUnit && productUnit && requestedUnit.dim === productUnit.dim && productUnit.base > 0) {
    const ratio = requestedUnit.base / productUnit.base;
    if (ratio >= 1) {
      qty = Math.abs(ratio - Math.round(ratio)) < 0.001 ? Math.round(ratio) : Math.round(ratio);
    } else {
      qty = 1;
    }
  }
  return Math.min(999, Math.max(1, qty));
};

// Backwards-compatible alias kept for the catalogue search helper.
const extractKeywords = extractSearchTerms;

const buildBudgetBasket = (items: CatalogueItem[], budget: number): BudgetBasket | null => {
  const affordable = items
    .filter((item) => item.price > 0 && item.price <= budget)
    .sort((a, b) => a.price - b.price);
  if (affordable.length === 0) return null;

  const byCategory = new Map<string, CatalogueItem[]>();
  for (const item of affordable) {
    const key = item.category || 'Others';
    const group = byCategory.get(key) ?? [];
    group.push(item);
    byCategory.set(key, group);
  }

  const groups = [...byCategory.values()].sort((a, b) => a[0].price - b[0].price);
  const picked = new Set<CatalogueItem>();
  let remaining = budget;
  let progressed = true;

  while (progressed && picked.size < 7) {
    progressed = false;
    for (const group of groups) {
      if (picked.size >= 7) break;
      const next = group.find((item) => !picked.has(item) && item.price <= remaining + 1e-9);
      if (next) {
        picked.add(next);
        remaining = Math.round((remaining - next.price) * 100) / 100;
        progressed = true;
      }
    }
  }

  if (picked.size === 0) return null;
  const basketItems = [...picked];
  const total = Math.round(basketItems.reduce((sum, item) => sum + item.price, 0) * 100) / 100;
  return { budget, total, items: basketItems };
};

const pickCurated = (items: CatalogueItem[], limit: number): CatalogueItem[] => {
  const picked: CatalogueItem[] = [];
  const seenIds = new Set<string>();
  const seenCategories = new Set<string>();
  for (const item of items) {
    if (picked.length >= limit) break;
    if (seenCategories.has(item.category)) continue;
    seenCategories.add(item.category);
    seenIds.add(item.productId);
    picked.push(item);
  }
  for (const item of items) {
    if (picked.length >= limit) break;
    if (seenIds.has(item.productId)) continue;
    seenIds.add(item.productId);
    picked.push(item);
  }
  return picked;
};

const scoreProductName = (name: string, keywords: string[]): number => {
  const lower = name.toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    const k = keyword.toLowerCase();
    if (!k) continue;
    if (lower === k) score += 100;
    else if (lower.startsWith(k)) score += 40;
    else if (new RegExp(`\\b${escapeRegex(k)}\\b`).test(lower)) score += 25;
    else if (lower.includes(k)) score += 10;
  }
  return score;
};

const sortByRelevanceAndPrice = (items: CatalogueItem[], keywords: string[]): CatalogueItem[] => {
  if (keywords.length === 0) return [...items].sort((a, b) => a.price - b.price);
  return items
    .map((item) => ({ item, score: scoreProductName(item.name, keywords) }))
    .sort((a, b) => b.score - a.score || a.item.price - b.item.price || b.item.stock - a.item.stock)
    .map((entry) => entry.item);
};

const toCatalogueItem = (
  product: {
    _id: { toString(): string };
    name: string;
    description?: string;
    category: string;
    regularPrice: number;
    discountedPrice?: number | null;
    unit: string;
    stock: number;
    image: string;
    storeId: { toString(): string };
  },
  storeMap: Map<string, string>
): CatalogueItem => {
  const price = effectivePrice(product);
  const regularPrice = product.regularPrice;
  const discountPercent =
    regularPrice > 0 && price < regularPrice
      ? Math.round(((regularPrice - price) / regularPrice) * 100)
      : 0;
  return {
    productId: product._id.toString(),
    name: product.name,
    category: product.category,
    price,
    regularPrice,
    discountedPrice: price < regularPrice ? price : null,
    discountPercent,
    unit: product.unit,
    stock: product.stock,
    image: product.image,
    storeName: storeMap.get(product.storeId.toString()) ?? 'GreenBasket',
    ...(product.description ? { description: product.description.slice(0, 180) } : {}),
    url: `/shop/${product._id.toString()}`,
  };
};

const findCatalogueProducts = async ({
  budget,
  categories,
  keywords,
  includeUnfiltered = false,
}: {
  budget: number | null;
  categories: string[];
  keywords: string[];
  includeUnfiltered?: boolean;
}): Promise<{ items: CatalogueItem[]; budgetBasket: BudgetBasket | null }> => {
  const storeIds = await Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');
  if (storeIds.length === 0) return { items: [], budgetBasket: null };

  const filtered = categories.length > 0 || keywords.length > 0;
  if (!filtered && budget === null && !includeUnfiltered) {
    return { items: [], budgetBasket: null };
  }

  const filter: Record<string, unknown> = {
    isActive: true,
    stock: { $gt: 0 },
    storeId: { $in: storeIds },
  };
  if (categories.length > 0) filter.category = { $in: categories };
  // Match product names only, so a request for one product or category never pulls in
  // unrelated items (description matches would bring in unrelated recommendations).
  if (keywords.length > 0) {
    filter.name = new RegExp(keywords.map(escapeRegex).join('|'), 'i');
  }

  const fetchLimit = budget !== null ? 120 : 24;
  const products = await Product.find(filter)
    .sort({ isFeatured: -1, stock: -1, createdAt: -1 })
    .limit(fetchLimit)
    .lean();
  if (products.length === 0) return { items: [], budgetBasket: null };

  const stores = await Store.find({ _id: { $in: products.map((product) => product.storeId) } })
    .select('name')
    .lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store.name]));

  const items: CatalogueItem[] = products.map((product) => toCatalogueItem(product, storeMap));

  if (budget !== null) {
    const budgetBasket = buildBudgetBasket(items, budget);
    return budgetBasket
      ? { items: budgetBasket.items, budgetBasket }
      : { items: [], budgetBasket: null };
  }

  if (!filtered) {
    // Generic grocery-list style request: a small diverse selection, never the full catalogue.
    return { items: pickCurated(items, 6), budgetBasket: null };
  }

  return { items: sortByRelevanceAndPrice(items, keywords).slice(0, 12), budgetBasket: null };
};

type CartProductMatch = {
  item: CatalogueItem;
  score: number;
  isFeatured: boolean;
};

const findCartProductCandidates = async (
  keywords: string[],
  categories: string[]
): Promise<CartProductMatch[]> => {
  if (keywords.length === 0) return [];
  const storeIds = await Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');
  if (storeIds.length === 0) return [];

  const nameRegex = new RegExp(keywords.map(escapeRegex).join('|'), 'i');
  const filter: Record<string, unknown> = {
    isActive: true,
    storeId: { $in: storeIds },
    name: nameRegex,
  };
  if (categories.length > 0) filter.category = { $in: categories };

  const products = await Product.find(filter).limit(25).lean();
  if (products.length === 0) return [];

  const stores = await Store.find({ _id: { $in: products.map((product) => product.storeId) } })
    .select('name')
    .lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store.name]));
  const lowerKeywords = keywords.map((keyword) => keyword.toLowerCase());

  return products
    .map((product) => {
      const score = scoreProductName(product.name, lowerKeywords);
      const item: CatalogueItem = toCatalogueItem(product, storeMap);
      return { item, score, isFeatured: Boolean(product.isFeatured) };
    })
    .filter((match) => match.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.item.stock - a.item.stock ||
        Number(b.isFeatured) - Number(a.isFeatured)
    );
};

const toCartProduct = (item: CatalogueItem): CartProductSummary => ({
  productId: item.productId,
  name: item.name,
  price: item.price,
  regularPrice: item.regularPrice,
  discountedPrice: item.discountedPrice,
  unit: item.unit,
  stock: item.stock,
  image: item.image,
  storeName: item.storeName,
  url: item.url,
});

const handleCartAction = async (
  user: HydratedDocument<IUser> | undefined,
  message: string,
  keywords: string[],
  categories: string[]
): Promise<{ cartAction: CartActionResult; catalogue: CatalogueItem[] }> => {
  const quantityInfo = extractQuantityInfo(message);
  const candidates = await findCartProductCandidates(keywords, categories);
  const topProduct = candidates[0]?.item;

  if (!user) {
    return {
      cartAction: {
        requested: true,
        status: 'not_logged_in',
        ...(topProduct
          ? {
              product: toCartProduct(topProduct),
              requestedQuantity: resolveCartQuantity(topProduct, quantityInfo),
            }
          : {}),
      },
      catalogue: topProduct ? [topProduct] : [],
    };
  }

  if (user.role !== 'customer') {
    return {
      cartAction: {
        requested: true,
        status: 'not_customer',
        ...(topProduct
          ? {
              product: toCartProduct(topProduct),
              requestedQuantity: resolveCartQuantity(topProduct, quantityInfo),
            }
          : {}),
      },
      catalogue: [],
    };
  }

  if (keywords.length === 0) {
    return {
      cartAction: { requested: true, status: 'missing_product' },
      catalogue: [],
    };
  }

  if (candidates.length === 0 || !topProduct) {
    return {
      cartAction: { requested: true, status: 'product_not_found' },
      catalogue: [],
    };
  }

  const cart = await Cart.findOne({ userId: user.authUserId }).lean();
  const existingMap = new Map<string, number>();
  for (const item of cart?.items ?? []) {
    existingMap.set(item.productId.toString(), item.quantity);
  }

  const evaluated = candidates
    .map((candidate) => {
      const requestedQuantity = resolveCartQuantity(candidate.item, quantityInfo);
      const existingCartQuantity = existingMap.get(candidate.item.productId) ?? 0;
      const maxAddable = Math.max(0, candidate.item.stock - existingCartQuantity);
      return {
        ...candidate,
        requestedQuantity,
        existingCartQuantity,
        maxAddable,
        enough: candidate.item.stock > 0 && maxAddable >= requestedQuantity,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.enough) - Number(a.enough) ||
        b.item.stock - a.item.stock ||
        Number(b.isFeatured) - Number(a.isFeatured)
    );

  const chosen = evaluated[0];
  const productSummary = toCartProduct(chosen.item);

  if (chosen.item.stock <= 0) {
    return {
      cartAction: {
        requested: true,
        status: 'out_of_stock',
        product: productSummary,
        requestedQuantity: chosen.requestedQuantity,
        availableStock: 0,
        maxAddable: 0,
        existingCartQuantity: chosen.existingCartQuantity,
      },
      catalogue: [chosen.item],
    };
  }

  if (!chosen.enough) {
    return {
      cartAction: {
        requested: true,
        status: 'insufficient_stock',
        product: productSummary,
        requestedQuantity: chosen.requestedQuantity,
        availableStock: chosen.item.stock,
        maxAddable: chosen.maxAddable,
        existingCartQuantity: chosen.existingCartQuantity,
      },
      catalogue: [chosen.item],
    };
  }

  try {
    const cartView = await addToCart(user.authUserId, {
      productId: chosen.item.productId,
      quantity: chosen.requestedQuantity,
    });
    const cartItemCount = cartView.groups.reduce(
      (sum, group) => sum + group.items.reduce((groupSum, item) => groupSum + item.quantity, 0),
      0
    );
    const newCartQuantity = chosen.existingCartQuantity + chosen.requestedQuantity;
    return {
      cartAction: {
        requested: true,
        status: 'added',
        product: productSummary,
        requestedQuantity: chosen.requestedQuantity,
        addedQuantity: chosen.requestedQuantity,
        availableStock: chosen.item.stock,
        existingCartQuantity: chosen.existingCartQuantity,
        cartQuantityAfter: newCartQuantity,
        maxAddable: Math.max(0, chosen.item.stock - newCartQuantity),
        cartItemCount,
        cartSubtotal: cartView.summary.subtotal,
        cartTotal: cartView.summary.totalAmount,
        deliveryCharge: cartView.summary.deliveryCharge,
      },
      catalogue: [chosen.item],
    };
  } catch (error) {
    if ((error as { code?: string }).code === 'INSUFFICIENT_STOCK') {
      return {
        cartAction: {
          requested: true,
          status: 'insufficient_stock',
          product: productSummary,
          requestedQuantity: chosen.requestedQuantity,
          availableStock: chosen.item.stock,
          maxAddable: chosen.maxAddable,
          existingCartQuantity: chosen.existingCartQuantity,
        },
        catalogue: [chosen.item],
      };
    }
    return {
      cartAction: { requested: true, status: 'product_not_found' },
      catalogue: [],
    };
  }
};

// Budget request with add-to-cart intent (for example "5000 takar bazar cart e add kore daw"):
// build the budget basket from the live catalogue and add every item to the customer's cart.
const handleBasketCartAction = async (
  user: HydratedDocument<IUser> | undefined,
  budget: number
): Promise<{ cartAction: CartActionResult; catalogue: CatalogueItem[] }> => {
  const basketResult = await findCatalogueProducts({
    budget,
    categories: [],
    keywords: [],
    includeUnfiltered: true,
  });
  const basket = basketResult.budgetBasket;
  if (!basket) {
    return {
      cartAction: { requested: true, status: 'product_not_found' },
      catalogue: [],
    };
  }

  const basketItems = basket.items.map((item) => ({
    product: toCartProduct(item),
    quantity: 1,
    item,
  }));

  if (!user) {
    return {
      cartAction: {
        requested: true,
        status: 'not_logged_in',
        budget,
        basketTotal: basket.total,
        items: basketItems.map(({ product, quantity }) => ({ product, quantity })),
      },
      catalogue: basket.items,
    };
  }

  if (user.role !== 'customer') {
    return {
      cartAction: {
        requested: true,
        status: 'not_customer',
        budget,
        basketTotal: basket.total,
        items: basketItems.map(({ product, quantity }) => ({ product, quantity })),
      },
      catalogue: [],
    };
  }

  const added: { product: CartProductSummary; quantity: number; item: CatalogueItem }[] = [];
  let cartTotal: number | undefined;
  let cartItemCount: number | undefined;
  for (const entry of basketItems) {
    try {
      const cartView = await addToCart(user.authUserId, {
        productId: entry.item.productId,
        quantity: 1,
      });
      added.push(entry);
      cartTotal = cartView.summary.totalAmount;
      cartItemCount = cartView.groups.reduce(
        (sum, group) => sum + group.items.reduce((groupSum, item) => groupSum + item.quantity, 0),
        0
      );
    } catch {
      // Skip an item that could not be added and continue with the rest of the basket.
    }
  }

  if (added.length === 0) {
    return {
      cartAction: { requested: true, status: 'out_of_stock', budget },
      catalogue: basket.items,
    };
  }

  return {
    cartAction: {
      requested: true,
      status: 'added_basket',
      budget,
      basketTotal: basket.total,
      items: added.map(({ product, quantity }) => ({ product, quantity })),
      ...(cartItemCount !== undefined ? { cartItemCount } : {}),
      ...(cartTotal !== undefined ? { cartTotal } : {}),
    },
    catalogue: added.map((entry) => entry.item),
  };
};

const countByOrderStatus = async (match: Record<string, unknown>) => {
  const rows = await Order.aggregate<{ _id: string; count: number }>([
    { $match: match },
    { $group: { _id: '$orderStatus', count: { $sum: 1 } } },
  ]);
  const counts: Record<string, number> = Object.fromEntries(ORDER_STATUS.map((status) => [status, 0]));
  for (const row of rows) counts[row._id] = row.count;
  return counts;
};

const countByPaymentStatus = async (match: Record<string, unknown>) => {
  const rows = await Order.aggregate<{ _id: string; count: number }>([
    { $match: match },
    { $group: { _id: '$paymentStatus', count: { $sum: 1 } } },
  ]);
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row._id] = row.count;
  return counts;
};

const sumActiveOrders = (byStatus: Record<string, number>) =>
  ACTIVE_ORDER_STATUSES.reduce((sum, status) => sum + (byStatus[status] ?? 0), 0);

const buildCustomerAccount = async (user: HydratedDocument<IUser>) => {
  const customerId = user._id;
  const [byStatus, byPayment, recentOrders, paidAgg] = await Promise.all([
    countByOrderStatus({ customerId }),
    countByPaymentStatus({ customerId }),
    Order.find({ customerId }).sort({ createdAt: -1 }).limit(5).lean(),
    Order.aggregate<{ total: number }>([
      { $match: { customerId, paymentStatus: 'Paid' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
  ]);

  const storeIds = [...new Set(recentOrders.map((order) => order.storeId.toString()))];
  const stores = await Store.find({ _id: { $in: storeIds } }).select('name').lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store.name]));
  const totalOrders = Object.values(byStatus).reduce((sum, count) => sum + count, 0);

  return {
    profile: {
      name: user.name,
      phone: user.phone || null,
      address: user.address || null,
      hasPhoto: Boolean(user.photoURL),
      memberSince: isoDate(user.createdAt),
    },
    orders: {
      totalOrders,
      activeOrders: sumActiveOrders(byStatus),
      pendingOnly: byStatus.pending ?? 0,
      deliveredOrders: byStatus.delivered ?? 0,
      cancelledOrders: byStatus.cancelled ?? 0,
      paymentFailedOrders: byPayment.Failed ?? 0,
      byOrderStatus: byStatus,
      byPaymentStatus: byPayment,
      totalPaidSpent: paidAgg[0]?.total ?? 0,
    },
    recentOrders: recentOrders.map((order) => ({
      orderNumber: order.orderNumber,
      status: order.orderStatus,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      storeName: storeMap.get(order.storeId.toString()) ?? 'GreenBasket',
      placedAt: isoDate(order.createdAt),
    })),
  };
};

const buildManagerScope = async (user: HydratedDocument<IUser>) => {
  const store = await Store.findOne({ managerId: user.authUserId }).lean();
  if (!store) {
    return {
      managerApprovalStatus: user.managerApprovalStatus,
      rejectionReason: user.rejectionReason ?? null,
      store: null,
    };
  }

  const storeId = store._id;
  const [byStatus, byPayment, deliveredSalesAgg, productCounts, lowStock, productList, recentOrders] =
    await Promise.all([
      countByOrderStatus({ storeId }),
      countByPaymentStatus({ storeId }),
      Order.aggregate<{ total: number }>([
        { $match: { storeId, orderStatus: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Promise.all([
        Product.countDocuments({ storeId }),
        Product.countDocuments({ storeId, isActive: true }),
        Product.countDocuments({ storeId, isActive: true, stock: 0 }),
        Product.countDocuments({
          storeId,
          isActive: true,
          stock: { $gte: 1, $lte: LOW_STOCK_MAX },
        }),
      ]),
      Product.find({ storeId, isActive: true, stock: { $gte: 1, $lte: LOW_STOCK_MAX } })
        .sort({ stock: 1, name: 1 })
        .limit(10)
        .select('name stock unit regularPrice discountedPrice')
        .lean(),
      Product.find({ storeId })
        .sort({ isActive: -1, name: 1 })
        .limit(20)
        .select('name stock unit regularPrice discountedPrice isActive')
        .lean(),
      Order.find({ storeId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('orderNumber orderStatus paymentStatus totalAmount items createdAt')
        .lean(),
    ]);

  const [totalProducts, activeProducts, outOfStockProducts, lowStockProducts] = productCounts;
  const totalOrders = Object.values(byStatus).reduce((sum, count) => sum + count, 0);
  const mapProduct = (product: {
    name: string;
    stock: number;
    unit: string;
    regularPrice: number;
    discountedPrice?: number | null;
  }) => ({
    name: product.name,
    price: effectivePrice(product),
    unit: product.unit,
    stock: product.stock,
  });

  return {
    managerApprovalStatus: user.managerApprovalStatus,
    store: {
      name: store.name,
      approvalStatus: store.approvalStatus,
      rejectionReason: store.rejectionReason ?? null,
      isActive: store.isActive,
      address: store.address ?? null,
      phone: store.phone ?? null,
      description: store.description ?? null,
      createdAt: isoDate(store.createdAt),
    },
    orders: {
      totalOrders,
      activeOrders: sumActiveOrders(byStatus),
      pendingOnly: byStatus.pending ?? 0,
      pendingPaidOrders: await Order.countDocuments({
        storeId,
        orderStatus: 'pending',
        paymentStatus: 'Paid',
      }),
      deliveredOrders: byStatus.delivered ?? 0,
      cancelledOrders: byStatus.cancelled ?? 0,
      paymentFailedOrders: byPayment.Failed ?? 0,
      byOrderStatus: byStatus,
      byPaymentStatus: byPayment,
      deliveredSales: deliveredSalesAgg[0]?.total ?? 0,
    },
    products: {
      totalProducts,
      activeProducts,
      outOfStockProducts,
      lowStockProducts,
      lowStock: lowStock.map(mapProduct),
      list: productList.map((product) => ({
        ...mapProduct(product),
        isActive: product.isActive,
      })),
    },
    recentOrders: recentOrders.map((order) => ({
      orderNumber: order.orderNumber,
      status: order.orderStatus,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      placedAt: isoDate(order.createdAt),
    })),
  };
};

const buildAdminScope = async () => {
  const [
    paidRevenueAgg,
    byStatus,
    byPayment,
    totalCustomers,
    approvedManagers,
    pendingManagers,
    rejectedManagers,
    totalStores,
    approvedStores,
    pendingStores,
    rejectedStores,
    totalProducts,
    activeProducts,
    pendingStoreList,
    pendingManagerList,
  ] = await Promise.all([
    Transaction.aggregate<{ total: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    countByOrderStatus({}),
    countByPaymentStatus({}),
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'manager', managerApprovalStatus: 'approved' }),
    User.countDocuments({ role: 'manager', managerApprovalStatus: 'pending' }),
    User.countDocuments({ role: 'manager', managerApprovalStatus: 'rejected' }),
    Store.countDocuments({}),
    Store.countDocuments({ approvalStatus: 'approved' }),
    Store.countDocuments({ approvalStatus: 'pending' }),
    Store.countDocuments({ approvalStatus: 'rejected' }),
    Product.countDocuments({}),
    Product.countDocuments({ isActive: true }),
    Store.find({ approvalStatus: 'pending' })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('name address createdAt')
      .lean(),
    User.find({ role: 'manager', managerApprovalStatus: 'pending' })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('name email createdAt')
      .lean(),
  ]);

  const totalOrders = Object.values(byStatus).reduce((sum, count) => sum + count, 0);

  return {
    revenue: { paidTransactionsTotal: paidRevenueAgg[0]?.total ?? 0 },
    orders: {
      totalOrders,
      activeOrders: sumActiveOrders(byStatus),
      deliveredOrders: byStatus.delivered ?? 0,
      cancelledOrders: byStatus.cancelled ?? 0,
      paymentFailedOrders: byPayment.Failed ?? 0,
      byOrderStatus: byStatus,
      byPaymentStatus: byPayment,
    },
    customers: { total: totalCustomers },
    managers: {
      approved: approvedManagers,
      pending: pendingManagers,
      rejected: rejectedManagers,
    },
    stores: {
      total: totalStores,
      approved: approvedStores,
      pending: pendingStores,
      rejected: rejectedStores,
    },
    products: { total: totalProducts, active: activeProducts },
    pendingApprovals: {
      stores: pendingStoreList.map((store) => ({
        name: store.name,
        address: store.address ?? null,
        submittedAt: isoDate(store.createdAt),
      })),
      managers: pendingManagerList.map((manager) => ({
        name: manager.name,
        email: manager.email,
        appliedAt: isoDate(manager.createdAt),
      })),
    },
  };
};

const buildRoleScope = async (user?: HydratedDocument<IUser>) => {
  if (!user) return {};
  if (user.role === 'customer') return { account: await buildCustomerAccount(user) };
  if (user.role === 'manager') return { manager: await buildManagerScope(user) };
  if (user.role === 'admin') return { admin: await buildAdminScope() };
  return {};
};

export async function buildAssistantContext(
  user: HydratedDocument<IUser> | undefined,
  message: string
): Promise<AssistantContext> {
  const budget = extractBudget(message);
  const categories = extractCategories(message);
  const keywords = extractSearchTerms(message);
  const trimmed = message.trim();
  const smallTalk = SMALL_TALK_RE.test(trimmed);
  const addToCartIntent = isAddToCartIntent(message);
  const asksGroceryList = GROCERY_LIST_RE.test(message);
  const isHowTo = HOW_TO_RE.test(message);
  const asksPersonal = PERSONAL_QUERY_RE.test(message) && PERSONAL_TOPIC_RE.test(message);
  const needsCatalogue =
    !smallTalk &&
    !addToCartIntent &&
    (budget !== null ||
      categories.length > 0 ||
      keywords.length > 0 ||
      (!isHowTo && (asksGroceryList || !SERVICE_INTENT_RE.test(message))));

  const basketAddIntent = addToCartIntent && budget !== null;

  const [cartResult, catalogueResult, roleScope] = await Promise.all([
    basketAddIntent
      ? handleBasketCartAction(user, budget as number)
      : addToCartIntent
        ? handleCartAction(user, message, keywords, categories)
        : Promise.resolve(null),
    basketAddIntent || addToCartIntent
      ? Promise.resolve({ items: [] as CatalogueItem[], budgetBasket: null as BudgetBasket | null })
      : needsCatalogue
        ? findCatalogueProducts({
            budget,
            categories,
            keywords,
            includeUnfiltered: asksGroceryList,
          })
        : Promise.resolve({ items: [] as CatalogueItem[], budgetBasket: null as BudgetBasket | null }),
    buildRoleScope(user),
  ]);

  const viewer: AssistantContext['viewer'] = user
    ? {
        role: user.role as ViewerRole,
        name: user.name,
        address: resolveViewerAddress(user.role as ViewerRole, user.name),
      }
    : { role: 'guest', address: resolveViewerAddress('guest') };

  const loginRequired =
    !user &&
    (cartResult?.cartAction.status === 'not_logged_in' ||
      (asksPersonal && !isHowTo));

  return {
    viewer,
    budget,
    budgetBasket: cartResult ? null : catalogueResult.budgetBasket,
    catalogue: cartResult ? cartResult.catalogue : catalogueResult.items,
    ...(cartResult ? { cartAction: cartResult.cartAction } : {}),
    ...(loginRequired ? { loginRequired: true } : {}),
    ...roleScope,
  };
}
