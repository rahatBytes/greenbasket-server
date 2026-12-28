import type { HydratedDocument } from 'mongoose';
import {
  ACTIVE_ORDER_STATUSES,
  CATEGORIES,
  LOW_STOCK_MAX,
  ORDER_STATUS,
} from '../../config/constants';
import { Order } from '../order/order.model';
import { Transaction } from '../payment/payment.model';
import { Product } from '../product/product.model';
import { Store } from '../store/store.model';
import { User, type IUser } from '../user/user.model';
import { escapeRegex } from '../../utils/helpers';

export type ViewerRole = 'guest' | 'customer' | 'manager' | 'admin';

export type CatalogueItem = {
  productId: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  stock: number;
  storeName: string;
  url: string;
};

export type BudgetBasket = {
  budget: number;
  total: number;
  items: CatalogueItem[];
};

export type AssistantContext = {
  viewer: { role: ViewerRole; name?: string };
  budget: number | null;
  budgetBasket: BudgetBasket | null;
  catalogue: CatalogueItem[];
  account?: Record<string, unknown>;
  manager?: Record<string, unknown>;
  admin?: Record<string, unknown>;
};

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const MAX_BUDGET = 1_000_000;

const normalizeDigits = (text: string) =>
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
  'dozen', 'bottle', 'bottles', 'bazars', 'baskets', 'lists',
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

const CATEGORY_HINTS: Record<string, string[]> = {
  Vegetables: ['vegetable', 'vegetables', 'sobji', 'shobji', 'সবজি'],
  Fruits: ['fruit', 'fruits', 'fol', 'ফল'],
  'Dairy & Eggs': ['dairy', 'milk', 'egg', 'eggs', 'doodh', 'dudh', 'dim', 'দুধ', 'ডিম'],
  'Meat & Fish': ['meat', 'fish', 'chicken', 'beef', 'mutton', 'murgi', 'mangsho', 'mach', 'মাছ', 'মাংস', 'মুরগি'],
  'Rice & Grains': ['rice', 'grain', 'grains', 'chal', 'dal', 'daal', 'lentil', 'lentils', 'চাল', 'ডাল'],
  Snacks: ['snack', 'snacks', 'biscuit', 'biscuits', 'বিস্কুট', 'স্ন্যাকস'],
  Beverages: ['beverage', 'beverages', 'drink', 'drinks', 'tea', 'coffee', 'juice', 'cha', 'চা', 'কফি', 'জুস'],
  Spices: ['spice', 'spices', 'masala', 'moshla', 'মসলা'],
  Bakery: ['bakery', 'bread', 'cake', 'ruti', 'রুটি', 'বেকারি'],
  Others: [],
};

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
  return text.includes(term);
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
    if (/^\d+$/.test(raw) || STOPWORDS.has(raw)) continue;
    const token = raw.replace(/(?:gulo|gulor|er)$/, '');
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    terms.add(token);
  }

  return [...terms].slice(0, 10);
};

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

const findCatalogueProducts = async ({
  budget,
  categories,
  keywords,
}: {
  budget: number | null;
  categories: string[];
  keywords: string[];
}): Promise<{ items: CatalogueItem[]; budgetBasket: BudgetBasket | null }> => {
  const storeIds = await Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');
  const baseFilter: Record<string, unknown> = {
    isActive: true,
    stock: { $gt: 0 },
    storeId: { $in: storeIds },
  };
  const filter: Record<string, unknown> = { ...baseFilter };
  if (categories.length > 0) filter.category = { $in: categories };
  if (keywords.length > 0) {
    const keywordRegex = new RegExp(keywords.map(escapeRegex).join('|'), 'i');
    filter.$or = [{ name: keywordRegex }, { description: keywordRegex }];
  }

  const fetchLimit = budget !== null ? 80 : 30;
  let products = await Product.find(filter)
    .sort({ isFeatured: -1, stock: -1, createdAt: -1 })
    .limit(fetchLimit)
    .lean();

  // If a category matched but the extra keywords were too narrow (e.g. "chicken curry"),
  // show that category's products instead of nothing.
  if (products.length === 0 && categories.length > 0) {
    const categoryFilter: Record<string, unknown> = {
      ...baseFilter,
      category: { $in: categories },
    };
    products = await Product.find(categoryFilter)
      .sort({ isFeatured: -1, stock: -1, createdAt: -1 })
      .limit(24)
      .lean();
  }

  if (products.length === 0) return { items: [], budgetBasket: null };

  const stores = await Store.find({ _id: { $in: products.map((product) => product.storeId) } })
    .select('name')
    .lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store.name]));

  const items: CatalogueItem[] = products.map((product) => ({
    productId: product._id.toString(),
    name: product.name,
    category: product.category,
    price: effectivePrice(product),
    unit: product.unit,
    stock: product.stock,
    storeName: storeMap.get(product.storeId.toString()) ?? 'GreenBasket',
    url: `/shop/${product._id.toString()}`,
  }));

  const budgetBasket = budget !== null ? buildBudgetBasket(items, budget) : null;

  if (budgetBasket) {
    const seen = new Set<string>();
    const merged: CatalogueItem[] = [];
    for (const item of [...budgetBasket.items, ...items]) {
      if (seen.has(item.productId)) continue;
      seen.add(item.productId);
      merged.push(item);
      if (merged.length >= 24) break;
    }
    return { items: merged, budgetBasket };
  }

  return { items: items.slice(0, 20), budgetBasket: null };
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
  const smallTalk = SMALL_TALK_RE.test(message.trim());
  const needsCatalogue =
    !smallTalk &&
    (budget !== null ||
      categories.length > 0 ||
      keywords.length > 0 ||
      !SERVICE_INTENT_RE.test(message));

  const [catalogueResult, roleScope] = await Promise.all([
    needsCatalogue
      ? findCatalogueProducts({ budget, categories, keywords })
      : Promise.resolve({ items: [] as CatalogueItem[], budgetBasket: null as BudgetBasket | null }),
    buildRoleScope(user),
  ]);

  const viewer: AssistantContext['viewer'] = user
    ? { role: user.role as ViewerRole, name: user.name }
    : { role: 'guest' };

  return {
    viewer,
    budget,
    budgetBasket: catalogueResult.budgetBasket,
    catalogue: catalogueResult.items,
    ...roleScope,
  };
}
