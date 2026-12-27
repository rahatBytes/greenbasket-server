import { GoogleGenAI } from '@google/genai';
import { randomUUID } from 'node:crypto';
import { CATEGORIES } from '../../config/constants';
import config from '../../config';
import { Product } from '../product/product.model';
import { Store } from '../store/store.model';
import { SYSTEM_PROMPT } from './ai.prompt';
import ApiError from '../../utils/ApiError';

type HistoryTurn = { role: 'user' | 'model'; content: string };

type CatalogueItem = {
  productId: string;
  name: string;
  price: number;
  unit: string;
  stock: number;
  storeName: string;
  url: string;
};

type AiReply = {
  reply: string;
  products: CatalogueItem[];
  conversationId: string;
};

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY_TURNS = 6;
const MAX_OUTPUT_TOKENS = 700;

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

const extractBudget = (message: string): number | null => {
  const match = message.match(/(?:under|within|below|less than|max|maximum)?\s*(\d{2,6})\s*(?:taka|tk|bdt|৳)?/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
};

const extractCategories = (message: string): string[] => {
  const lower = message.toLowerCase();
  return CATEGORIES.filter((category) =>
    category
      .toLowerCase()
      .split(/[\s&]+/)
      .some((token) => token.length > 2 && lower.includes(token))
  );
};

const findCatalogueProducts = async (message: string): Promise<CatalogueItem[]> => {
  const storeIds = await Store.find({ approvalStatus: 'approved', isActive: true }).distinct('_id');
  const categories = extractCategories(message);
  const budget = extractBudget(message);

  const filter: Record<string, unknown> = {
    isActive: true,
    stock: { $gt: 0 },
    storeId: { $in: storeIds },
  };
  if (categories.length > 0) filter.category = { $in: categories };

  const keywords = message
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9]/g, ''))
    .filter((word) => word.length >= 3)
    .slice(0, 6);

  if (keywords.length > 0) {
    filter.$or = keywords.map((word) => ({
      $or: [{ name: new RegExp(word, 'i') }, { description: new RegExp(word, 'i') }],
    }));
  }

  let products = await Product.find(filter)
    .sort({ isFeatured: -1, stock: -1, createdAt: -1 })
    .limit(20)
    .lean();

  if (products.length === 0 && categories.length === 0) {
    products = await Product.find({
      isActive: true,
      stock: { $gt: 0 },
      storeId: { $in: storeIds },
    })
      .sort({ isFeatured: -1, stock: -1, createdAt: -1 })
      .limit(20)
      .lean();
  }

  const stores = await Store.find({ _id: { $in: products.map((product) => product.storeId) } }).lean();
  const storeMap = new Map(stores.map((store) => [store._id.toString(), store.name]));

  let items: CatalogueItem[] = products.map((product) => {
    const hasDiscount =
      product.discountedPrice != null && product.discountedPrice < product.regularPrice;
    const price = hasDiscount ? (product.discountedPrice as number) : product.regularPrice;
    return {
      productId: product._id.toString(),
      name: product.name,
      price,
      unit: product.unit,
      stock: product.stock,
      storeName: storeMap.get(product.storeId.toString()) ?? 'GreenBasket',
      url: `/shop/${product._id.toString()}`,
    };
  });

  if (budget !== null) {
    items = items.filter((item) => item.price <= budget);
  }

  return items.slice(0, 20);
};

const buildContents = (message: string, history: HistoryTurn[], catalogue: CatalogueItem[]) => {
  const contents = history.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.content }],
  }));

  const contextBlock =
    catalogue.length > 0
      ? `Catalogue (only these products may be recommended):\n${JSON.stringify(catalogue)}\n\n`
      : 'Catalogue: no matching products found.\n\n';

  contents.push({
    role: 'user',
    parts: [{ text: `${contextBlock}User message: ${message}` }],
  });

  return contents;
};

const suggestProducts = (reply: string, catalogue: CatalogueItem[]): CatalogueItem[] => {
  const mentioned = catalogue.filter((item) =>
    reply.toLowerCase().includes(item.name.toLowerCase())
  );
  if (mentioned.length > 0) return mentioned.slice(0, 6);
  return catalogue.slice(0, Math.min(4, catalogue.length));
};

export async function generateReply(
  message: string,
  rawHistory: unknown
): Promise<AiReply> {
  const trimmed = message.trim();
  if (!trimmed) throw ApiError.badRequest('Message is required', 'VALIDATION_ERROR');
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw ApiError.badRequest(
      `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
      'VALIDATION_ERROR'
    );
  }

  const history = sanitizeHistory(rawHistory);
  const catalogue = await findCatalogueProducts(trimmed);
  const contents = buildContents(trimmed, history, catalogue);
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

  const reply = response.text ?? '';
  return {
    reply,
    products: suggestProducts(reply, catalogue),
    conversationId: randomUUID(),
  };
}

export type StreamHandlers = {
  onStatus: (status: 'thinking' | 'searching_catalog') => void;
  onProducts: (items: CatalogueItem[]) => void;
  onDelta: (text: string) => void;
  onDone: (conversationId: string) => void;
  onError: (code: string, message: string) => void;
  signal: AbortSignal;
};

export async function streamReply(
  message: string,
  rawHistory: unknown,
  handlers: StreamHandlers
) {
  const trimmed = message.trim();
  if (!trimmed) {
    handlers.onError('VALIDATION_ERROR', 'Message is required');
    return;
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    handlers.onError('VALIDATION_ERROR', `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`);
    return;
  }

  handlers.onStatus('thinking');
  const history = sanitizeHistory(rawHistory);
  const catalogue = await findCatalogueProducts(trimmed);
  handlers.onStatus('searching_catalog');
  handlers.onProducts(catalogue);

  const contents = buildContents(trimmed, history, catalogue);
  const ai = getAiClient();

  try {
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

    for await (const chunk of stream) {
      if (handlers.signal.aborted) break;
      const text = chunk.text;
      if (text) handlers.onDelta(text);
    }

    handlers.onDone(randomUUID());
  } catch (error) {
    if (handlers.signal.aborted) return;
    handlers.onError(
      'AI_ERROR',
      error instanceof Error ? error.message : 'AI request failed'
    );
  }
}
