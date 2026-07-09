import { franc } from 'franc-min';

// franc-min returns ISO 639-3 codes (or 'und' if it can't tell — usually means
// the sample was too short/mixed). Phase 4's voice-matching needs BCP-47-ish
// prefixes ("en", "es", ...) to compare against SpeechSynthesisVoice.lang, so we
// map the common cases here. Anything unmapped still gets stored as its raw
// ISO 639-3 code on Book.language; only the BCP-47 mapping falls back to
// undefined (Phase 4 then just uses the browser/OS default voice).
const ISO_639_3_TO_BCP_47: Record<string, string> = {
  eng: 'en', spa: 'es', fra: 'fr', deu: 'de', ita: 'it', por: 'pt',
  nld: 'nl', rus: 'ru', jpn: 'ja', cmn: 'zh', kor: 'ko', arb: 'ar',
  hin: 'hi', pol: 'pl', tur: 'tr', swe: 'sv', dan: 'da', nob: 'no',
  fin: 'fi', ces: 'cs', ell: 'el', heb: 'he', ind: 'id', tha: 'th',
  vie: 'vi', ukr: 'uk', ron: 'ro', hun: 'hu',
};

/** Best-effort ISO 639-3 code for `text`, or undefined if undetermined. */
export function detectLanguage(text: string): string | undefined {
  const code = franc(text);
  return code === 'und' ? undefined : code;
}

/** Maps an ISO 639-3 code (as stored on Book.language) to a BCP-47 prefix for voice matching. */
export function toBcp47Prefix(iso6393: string | undefined): string | undefined {
  if (!iso6393) return undefined;
  return ISO_639_3_TO_BCP_47[iso6393];
}
