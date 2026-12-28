import { GoogleGenAI } from '@google/genai';
import { randomUUID } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import config from '../../config/index.js';
import type { IUser } from '../user/user.model.js';
import { buildAssistantContext, type AssistantContext, type CatalogueItem } from './ai.context.js';
import { normalizeAssistantReply } from './ai.address.js';
import { SYSTEM_PROMPT } from './ai.prompt.js';
import ApiError from '../../utils/ApiError.js';

type HistoryTurn = { role: 'user' | 'model'; content: string };

export type AiActionType =
  | 'login'
  | 'shop'
  | 'cart'
  | 'checkout'
  | 'orders'
  | 'dashboard'
  | 'store'
  | 'add-product'
  | 'manager-orders'
  | 'managers'
  | 'stores'
  | 'transactions'
  | 'profile';

export type AiAction = {
  type: AiActionType;
  label: string;
  href: string;
};

type AiReply = {
  reply: string;
  products: CatalogueItem[];
  conversationId: string;
  actions?: AiAction[];
  cartUpdated?: boolean;
};

export type ReplyLanguage = 'Bangla' | 'English' | 'Banglish';

const MAX_HISTORY_TURNS = 6;
const MAX_OUTPUT_TOKENS = 900;

const getAiClient = () => {
  if (!config.geminiApiKey) {
    throw ApiError.badGateway('AI assistant is not configured', 'AI_NOT_CONFIGURED');
  }
  return new GoogleGenAI({ apiKey: config.geminiApiKey });
};

const sanitizeHistory = (history: unknown): HistoryTurn[] => {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => {
      const role = (turn as { role?: unknown }).role === 'assistant' ? 'model' : 'user';
      const content = String((turn as { content?: unknown }).content ?? '').trim().slice(0, 1000);
      return content ? { role, content } : null;
    })
    .filter((turn): turn is HistoryTurn => turn !== null);
};

const BANGLISH_MARKERS = new Set([
  'amar', 'ami', 'amake', 'amader', 'apni', 'apnar', 'apnader', 'tumi', 'tomar', 'tomader',
  'koto', 'koyta', 'koyti', 'koita', 'kotogulo', 'kotota', 'koy', 'kivabe', 'kibhabe',
  'kivhabe', 'korbo', 'korbu', 'korben', 'korun', 'koro', 'kore', 'korar', 'korte', 'korsi',
  'korchi', 'korlam', 'korechi', 'koreche', 'chai', 'dao', 'diben', 'den', 'din', 'ache',
  'achhe', 'achen', 'achi', 'hobe', 'hbe', 'hoyeche', 'hoyse', 'hoy', 'lagbe', 'dorkar',
  'darkar', 'jonno', 'theke', 'kemon', 'kmon', 'valo', 'bhalo', 'kothay', 'keno', 'takar',
  'takay', 'upodate', 'ekta', 'ektu', 'kichu', 'kichhu', 'sob', 'shob', 'jodi', 'tahole',
  'tobe', 'konta', 'kon', 'kono', 'na', 'ni', 'ta', 'er', 'e', 'o', 'daw', 'dio', 'diben',
  'dekhao', 'dekhan', 'bolo', 'bolun', 'janate', 'jante', 'chaile', 'hole', 'muhurte',
]);

// Reply language follows the message: Bangla and Banglish both get a Bangla reply;
// English gets an English reply.
export const detectReplyLanguage = (message: string): ReplyLanguage => {
  if (/[\u0980-\u09FF]/.test(message)) return 'Bangla';
  const tokens = message.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = tokens.filter((token) => BANGLISH_MARKERS.has(token)).length;
  return hits > 0 ? 'Bangla' : 'English';
};

const languageInstruction = (language: ReplyLanguage) => {
  if (language === 'Bangla' || language === 'Banglish') {
    return 'Bangla (Bengali script only; if the user wrote Banglish, translate the reply fully into Bengali script)';
  }
  return 'English';
};

const ACTION_LABELS: Record<'Bangla' | 'English', Record<AiActionType, string>> = {
  Bangla: {
    login: 'সাইন ইন করুন',
    shop: 'শপ দেখুন',
    cart: 'কার্ট দেখুন',
    checkout: 'চেকআউটে যান',
    orders: 'আমার অর্ডার',
    dashboard: 'ড্যাশবোর্ড',
    store: 'আমার স্টোর',
    'add-product': 'প্রোডাক্ট যোগ করুন',
    'manager-orders': 'স্টোরের অর্ডার',
    managers: 'ম্যানেজারগণ',
    stores: 'স্টোরসমূহ',
    transactions: 'ট্রানজ্যাকশন',
    profile: 'প্রোফাইল',
  },
  English: {
    login: 'Sign in',
    shop: 'Browse shop',
    cart: 'View cart',
    checkout: 'Go to checkout',
    orders: 'My orders',
    dashboard: 'Dashboard',
    store: 'My store',
    'add-product': 'Add product',
    'manager-orders': 'Store orders',
    managers: 'Managers',
    stores: 'Stores',
    transactions: 'Transactions',
    profile: 'Profile',
  },
};

const buildActions = (context: AssistantContext, language: ReplyLanguage): AiAction[] => {
  const labels = language === 'English' ? ACTION_LABELS.English : ACTION_LABELS.Bangla;
  const role = context.viewer.role;
  const needsLogin =
    context.cartAction?.status === 'not_logged_in' || Boolean(context.loginRequired);

  if (role === 'guest') {
    const actions: AiAction[] = [];
    if (needsLogin) {
      actions.push({
        type: 'login',
        label: labels.login,
        href: '/login?callbackUrl=%2Fdashboard%2Fcustomer',
      });
    }
    actions.push({ type: 'shop', label: labels.shop, href: '/shop' });
    return actions;
  }

  if (role === 'customer') {
    const cartTouched =
      context.cartAction?.status === 'added' || context.cartAction?.status === 'added_basket';
    const actions: AiAction[] = [];
    if (cartTouched) {
      actions.push({ type: 'cart', label: labels.cart, href: '/dashboard/customer/cart' });
      actions.push({
        type: 'checkout',
        label: labels.checkout,
        href: '/dashboard/customer/checkout',
      });
    } else if (context.catalogue.length > 0 || context.budgetBasket) {
      actions.push({ type: 'cart', label: labels.cart, href: '/dashboard/customer/cart' });
    }
    actions.push({ type: 'orders', label: labels.orders, href: '/dashboard/customer/orders' });
    actions.push({ type: 'dashboard', label: labels.dashboard, href: '/dashboard/customer' });
    return actions.slice(0, 4);
  }

  if (role === 'manager') {
    const labels2 = labels;
    return [
      { type: 'dashboard', label: labels2.dashboard, href: '/dashboard/manager' },
      { type: 'manager-orders', label: labels2['manager-orders'], href: '/dashboard/manager/orders' },
      { type: 'store', label: labels2.store, href: '/dashboard/manager/my-store' },
      { type: 'add-product', label: labels2['add-product'], href: '/dashboard/manager/add-product' },
    ];
  }

  if (role === 'admin') {
    return [
      { type: 'dashboard', label: labels.dashboard, href: '/dashboard/admin' },
      { type: 'managers', label: labels.managers, href: '/dashboard/admin/managers' },
      { type: 'stores', label: labels.stores, href: '/dashboard/admin/stores' },
      { type: 'transactions', label: labels.transactions, href: '/dashboard/admin/transactions' },
    ];
  }

  return [];
};

const buildContents = (message: string, history: HistoryTurn[], context: AssistantContext) => {
  const contents = history.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.content }],
  }));

  const language = detectReplyLanguage(message);
  const addressKey = language === 'Bangla' ? 'bangla' : 'latin';
  contents.push({
    role: 'user',
    parts: [
      {
        text: `DATA (authoritative, scoped to this viewer):\n${JSON.stringify(context)}\n\nReply language: ${languageInstruction(language)}. Write the entire reply ONLY in this language. If the user wrote Banglish, still reply in Bangla script.\nGreeting address: use DATA.viewer.address.${addressKey} exactly for the greeting and any form of address.\nThe UI shows product cards and action buttons below your reply, so never write URLs, markdown links or button names like "click the button".\n\nUser message: ${message}`,
      },
    ],
  });

  return contents;
};

const suggestProducts = (reply: string, context: AssistantContext): CatalogueItem[] => {
  const lowerReply = reply.toLowerCase();
  const mentioned = context.catalogue.filter((item) =>
    lowerReply.includes(item.name.toLowerCase())
  );
  if (mentioned.length > 0) return mentioned.slice(0, 6);
  if (context.budgetBasket) return context.budgetBasket.items.slice(0, 6);
  return context.catalogue.slice(0, Math.min(6, context.catalogue.length));
};

export async function generateReply(
  message: string,
  rawHistory: unknown,
  user?: HydratedDocument<IUser>
): Promise<AiReply> {
  const history = sanitizeHistory(rawHistory);
  const context = await buildAssistantContext(user, message);
  const language = detectReplyLanguage(message);
  const actions = buildActions(context, language);
  const cartUpdated =
    context.cartAction?.status === 'added' || context.cartAction?.status === 'added_basket';
  const contents = buildContents(message, history, context);
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      temperature: 0.4,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    },
  });

  const reply = normalizeAssistantReply(response.text ?? '', context, language);
  return {
    reply,
    products: suggestProducts(reply, context),
    conversationId: randomUUID(),
    ...(actions.length > 0 ? { actions } : {}),
    ...(cartUpdated ? { cartUpdated: true } : {}),
  };
}

export type StreamHandlers = {
  onStatus: (status: 'thinking' | 'searching_catalog') => void;
  onProducts: (items: CatalogueItem[]) => void;
  onActions: (actions: AiAction[]) => void;
  onCartUpdated: () => void;
  onDelta: (text: string) => void;
  onDone: (conversationId: string) => void;
  onError: (code: string, message: string) => void;
  signal: AbortSignal;
};

export async function streamReply(
  message: string,
  rawHistory: unknown,
  user: HydratedDocument<IUser> | undefined,
  handlers: StreamHandlers
) {
  try {
    handlers.onStatus('thinking');
    const history = sanitizeHistory(rawHistory);
    const context = await buildAssistantContext(user, message);
    if (handlers.signal.aborted) return;

    handlers.onStatus('searching_catalog');
    const language = detectReplyLanguage(message);
    const actions = buildActions(context, language);
    const shownProducts =
      context.budgetBasket?.items ?? context.catalogue.slice(0, 6);
    handlers.onProducts(shownProducts);
    handlers.onActions(actions);
    if (
      context.cartAction?.status === 'added' ||
      context.cartAction?.status === 'added_basket'
    ) {
      handlers.onCartUpdated();
    }

    const contents = buildContents(message, history, context);
    const ai = getAiClient();
    const stream = await ai.models.generateContentStream({
      model: config.geminiModel,
      contents,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.4,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        abortSignal: handlers.signal,
      },
    });

    let pending = '';
    let prefixSent = false;
    const emit = (text: string) => {
      if (!text) return;
      if (prefixSent) {
        handlers.onDelta(text);
        return;
      }
      pending += text;
      if (/[,!\n]/.test(pending) || pending.length >= 160) {
        prefixSent = true;
        const normalized = normalizeAssistantReply(pending, context, language);
        pending = '';
        if (normalized) handlers.onDelta(normalized);
      }
    };

    for await (const chunk of stream) {
      if (handlers.signal.aborted) break;
      const text = chunk.text;
      if (text) emit(text);
    }

    if (handlers.signal.aborted) return;
    if (!prefixSent && pending) {
      const normalized = normalizeAssistantReply(pending, context, language);
      if (normalized) handlers.onDelta(normalized);
    }
    handlers.onDone(randomUUID());
  } catch (error) {
    if (handlers.signal.aborted) return;
    const messageText =
      error instanceof ApiError
        ? error.message
        : 'The assistant is temporarily unavailable. Please try again.';
    handlers.onError('AI_ERROR', messageText);
  }
}
