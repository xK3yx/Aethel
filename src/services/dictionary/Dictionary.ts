import { getCached, setCached } from './DictionaryCache';

export interface DictionaryPhonetic {
  text?: string;
  audio?: string;
}

export interface DictionaryDefinition {
  definition: string;
  example?: string;
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definitions: DictionaryDefinition[];
}

export interface DictionaryEntry {
  word: string;
  phonetics: DictionaryPhonetic[];
  meanings: DictionaryMeaning[];
}

// Shape of https://api.dictionaryapi.dev/api/v2/entries/en/{word} — an array
// because a word can have multiple etymological entries.
interface RawApiEntry {
  word: string;
  phonetic?: string;
  phonetics?: { text?: string; audio?: string }[];
  meanings?: {
    partOfSpeech: string;
    definitions: { definition: string; example?: string }[];
  }[];
}

const MAX_MEANINGS = 4;
const MAX_DEFINITIONS_PER_MEANING = 3;

function normalizeAudioUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('//') ? `https:${url}` : url;
}

function mergeEntries(word: string, raw: RawApiEntry[]): DictionaryEntry {
  const phonetics: DictionaryPhonetic[] = [];
  const meanings: DictionaryMeaning[] = [];

  for (const entry of raw) {
    for (const p of entry.phonetics ?? []) {
      const audio = normalizeAudioUrl(p.audio);
      if (p.text || audio) phonetics.push({ text: p.text, audio });
    }
    for (const m of entry.meanings ?? []) {
      if (meanings.length >= MAX_MEANINGS) break;
      meanings.push({
        partOfSpeech: m.partOfSpeech,
        definitions: m.definitions.slice(0, MAX_DEFINITIONS_PER_MEANING),
      });
    }
  }

  // Prefer a phonetic that actually has audio, but keep a text-only one as fallback.
  phonetics.sort((a, b) => (b.audio ? 1 : 0) - (a.audio ? 1 : 0));

  return { word: raw[0]?.word ?? word, phonetics, meanings };
}

/**
 * Looks up `word` via the Free Dictionary API, caching results (including
 * confirmed "not found" results) in IndexedDB so repeat lookups are instant
 * and work offline. Returns null for "not found" (a normal, expected
 * outcome — not an error). Throws on network/transient failures so callers
 * can distinguish "no definition exists" from "couldn't check right now".
 */
export async function lookupWord(word: string): Promise<DictionaryEntry | null> {
  const normalized = word.trim().toLowerCase();
  if (!normalized) return null;

  const cached = await getCached(normalized);
  if (cached !== undefined) return cached;

  const res = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
  );

  if (res.status === 404) {
    await setCached(normalized, null);
    return null;
  }
  if (!res.ok) {
    throw new Error(`Dictionary lookup failed (HTTP ${res.status})`);
  }

  const raw = (await res.json()) as RawApiEntry[];
  const entry = mergeEntries(normalized, raw);
  await setCached(normalized, entry);
  return entry;
}
