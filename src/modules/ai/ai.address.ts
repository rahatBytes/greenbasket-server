import type { AssistantContext } from './ai.context.js';
import type { ReplyLanguage } from './ai.service.js';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LATIN_GREETING =
  /^(?:(?:hello|hi|hey|assalamu?\s*alaikum|assalam\s*o?\s*alaikum|salam(?:u\s*alaikum)?|walaikum\s*salam|welcome|good\s+(?:morning|afternoon|evening))(?:\s+there)?)/i;

const BANGLA_GREETING =
  /^(?:আসসালামু\s*আলাইকুম|আসসালামুআলাইকুম|আসসালাম|হ্যালো|হাই|সালাম|স্বাগতম)/;

const LEADING_PUNCTUATION = /^[\s,!.?:;\-–—]+/;
const LEADING_PUNCTUATION_NO_SPACE = /^[,!.?:;\-–—]+/;

const HONORIFIC_ADDRESS =
  /^(?:(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?\s+[\p{L}\p{M}][\p{L}\p{M}.'-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}.'-]*){0,2}(?:\s+(?:Sir|Madam))?|(?:মি|মিস্টার|মিসেস|ম্যাডাম)\.?\s+[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,2}(?:\s+(?:স্যার|ম্যাডাম))?|Sir\/Madam|Sir\s*\/\s*Madam|Sir|Madam|স্যার\/ম্যাডাম|স্যার\s*\/\s*ম্যাডাম|স্যার|ম্যাডাম|Admin|অ্যাডমিন)/iu;

type AddressCandidate = { raw: string; pattern: string };

const toCandidate = (raw: string): AddressCandidate => ({
  raw,
  pattern: escapeRegex(raw).replace(/\s+/g, '\\s+'),
});

const canonicalAddress = (context: AssistantContext, language: ReplyLanguage) =>
  language === 'Bangla'
    ? context.viewer.address.bangla
    : context.viewer.address.latin;

const buildCandidates = (context: AssistantContext): AddressCandidate[] => {
  const name = context.viewer.name?.replace(/\s+/g, ' ').trim();
  const aliases = [
    'Sir/Madam',
    'Sir / Madam',
    "Sir/Ma'am",
    'স্যার/ম্যাডাম',
    'স্যার / ম্যাডাম',
    'Sir',
    'Madam',
    'স্যার',
    'ম্যাডাম',
  ];
  if (name) {
    aliases.push(
      `Mr. ${name} Sir`,
      `Mr ${name} Sir`,
      `Mr. ${name}`,
      `Mr ${name}`,
      `মি. ${name} স্যার`,
      `মি. ${name}`,
      `মিস্টার ${name}`,
      `${name} Sir`,
      `${name} Madam`,
      name
    );
  }
  const unique = Array.from(new Set(aliases.filter(Boolean))).sort(
    (a, b) => b.length - a.length
  );
  return [
    ...unique.map(toCandidate),
    toCandidate(context.viewer.address.latin),
    toCandidate(context.viewer.address.bangla),
  ];
};

const matchAddressSlot = (text: string, context: AssistantContext) => {
  for (const candidate of buildCandidates(context)) {
    const endBoundary = /[A-Za-z0-9\u0980-\u09FF]$/.test(candidate.raw)
      ? '(?![A-Za-z0-9\\u0980-\\u09FF])'
      : '';
    const pattern = new RegExp(`^(?:${candidate.pattern})${endBoundary}`, 'iu');
    const match = text.match(pattern);
    if (match) return { matched: match[0], rest: text.slice(match[0].length) };
  }
  const generic = text.match(HONORIFIC_ADDRESS);
  if (generic) return { matched: generic[0], rest: text.slice(generic[0].length) };
  return null;
};

const joinAddressAndRest = (address: string, rest: string) => {
  const trimmedRest = rest.replace(/^\s+/, '');
  if (!trimmedRest) return `${address},`;
  if (LEADING_PUNCTUATION_NO_SPACE.test(trimmedRest)) return `${address}${trimmedRest}`;
  return `${address}, ${trimmedRest}`;
};

export const normalizeAssistantReply = (
  text: string,
  context: AssistantContext,
  language: ReplyLanguage
) => {
  if (!text) return text;
  const address = canonicalAddress(context, language);
  const defaultGreeting = language === 'Bangla' ? 'হ্যালো' : 'Hello';

  const newlineIndex = text.indexOf('\n');
  const firstLine = newlineIndex === -1 ? text : text.slice(0, newlineIndex);
  const rest = newlineIndex === -1 ? '' : text.slice(newlineIndex);

  const leadingSpaces = firstLine.match(/^\s*/)?.[0] ?? '';
  const trimmed = firstLine.slice(leadingSpaces.length);
  if (!trimmed) {
    return `${defaultGreeting} ${address},${rest}`;
  }

  const greetingMatch = trimmed.match(LATIN_GREETING) ?? trimmed.match(BANGLA_GREETING);
  if (!greetingMatch) {
    const slot = matchAddressSlot(trimmed, context);
    const sentence = (slot ? slot.rest : trimmed).replace(LEADING_PUNCTUATION, '');
    const content = sentence ? `, ${sentence}` : '';
    return `${leadingSpaces}${defaultGreeting} ${joinAddressAndRest(address, content)}${rest}`;
  }

  const greeting = greetingMatch[0];
  const afterTrimmed = trimmed.slice(greeting.length).replace(/^\s+/, '');

  if (LEADING_PUNCTUATION_NO_SPACE.test(afterTrimmed)) {
    const sentence = afterTrimmed.replace(LEADING_PUNCTUATION, '');
    const content = sentence ? `, ${sentence}` : '';
    return `${leadingSpaces}${greeting} ${joinAddressAndRest(address, content)}${rest}`;
  }

  const slot = matchAddressSlot(afterTrimmed, context);
  if (slot) {
    return `${leadingSpaces}${greeting} ${joinAddressAndRest(address, slot.rest)}${rest}`;
  }

  return `${leadingSpaces}${greeting} ${joinAddressAndRest(address, `, ${afterTrimmed}`)}${rest}`;
};
