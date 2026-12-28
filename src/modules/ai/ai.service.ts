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

export type AiAction = {
  type: 'login';
  label: string;
  href: string;
};

type AiReply = {
  reply: string;
  products: CatalogueItem[];
  conversationId: string;
  action?: AiAction;
  cartUpdated?: boolean;
};

export type ReplyLanguage = 'Bangla' | 'English' | 'Banglish';

const MAX_HISTORY_TURNS = 6;
const MAX_OUTPUT_TOKENS = 800;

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
  'tobe', 'konta', 'kon', 'kono', 'na', 'ni', 'ta', 'er', 'e', 'o',
]);

export const detectReplyLanguage = (message: string): ReplyLanguage => {
  if (/[\u0980-\u09FF]/.test(message)) return 'Bangla';
  const tokens = message.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = tokens.filter((token) => BANGLISH_MARKERS.has(token)).length;
  return hits > 0 ? 'Banglish' : 'English';
};

const languageInstruction = (language: ReplyLanguage) => {
  if (language === 'Bangla') return 'Bangla (Bengali script)';
  if (language === 'Banglish') return 'Banglish (romanized Bangla, Latin script only, no Bengali characters except ৳)';
  return 'English';
};

const LOGIN_ACTION_LABELS: Record<ReplyLanguage, string> = {
  Bangla: 'সাইন ইন করুন',
  Banglish: 'Sign in korun',
  English: 'Sign in',
};

const buildAction = (context: AssistantContext, language: ReplyLanguage): AiAction | null => {
  const needsLogin =
    context.cartAction?.status === 'not_logged_in' || Boolean(context.loginRequired);
  if (!needsLogin) return null;
  return {
    type: 'login',
    label: LOGIN_ACTION_LABELS[language],
    href: '/login?callbackUrl=%2Fdashboard%2Fcustomer',
  };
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
        text: `DATA (authoritative, scoped to this viewer):\n${JSON.stringify(context)}\n\nReply language: ${languageInstruction(language)}. Write the entire reply ONLY in this language.\nGreeting address: use DATA.viewer.address.${addressKey} exactly for the greeting and any form of address.\n\nUser message: ${message}`,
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
  if (context.budgetBasket) return context.budgetBasket.items;
  return context.catalogue.slice(0, Math.min(4, context.catalogue.length));
};

export async function generateReply(
  message: string,
  rawHistory: unknown,
  user?: HydratedDocument<IUser>
): Promise<AiReply> {
  const history = sanitizeHistory(rawHistory);
  const context = await buildAssistantContext(user, message);
  const language = detectReplyLanguage(message);
  const action = buildAction(context, language);
  const cartUpdated = context.cartAction?.status === 'added';
  const contents = buildContents(message, history, context);
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      temperature: 0.3,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    },
  });

  const reply = normalizeAssistantReply(response.text ?? '', context, language);
  return {
    reply,
    products: suggestProducts(reply, context),
    conversationId: randomUUID(),
    ...(action ? { action } : {}),
    ...(cartUpdated ? { cartUpdated: true } : {}),
  };
}

export type StreamHandlers = {
  onStatus: (status: 'thinking' | 'searching_catalog') => void;
  onProducts: (items: CatalogueItem[]) => void;
  onAction: (action: AiAction | null) => void;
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
    const action = buildAction(context, language);
    const shownProducts =
      context.budgetBasket?.items ??
      (context.cartAction ? context.catalogue.slice(0, 1) : context.catalogue.slice(0, 6));
    handlers.onProducts(shownProducts);
    handlers.onAction(action);
    if (context.cartAction?.status === 'added') handlers.onCartUpdated();

    const contents = buildContents(message, history, context);
    const ai = getAiClient();
    const stream = await ai.models.generateContentStream({
      model: config.geminiModel,
      contents,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.3,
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
