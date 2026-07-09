import type { Summarizer } from './Summarizer';
import { segmentParagraph } from '../parsing/sentenceSegmenter';

// TextRank: a graph-based ranking algorithm (Mihalcea & Tarau, 2004) — no
// model, no network, runs entirely on-device and instantly. Sentences are
// nodes; edge weight is word overlap (the original paper's similarity
// measure); node importance is computed via iterative PageRank-style
// propagation; the top-scoring sentences are returned in their *original*
// order so the summary still reads coherently rather than as a shuffled
// bag of "important" lines.

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'of', 'to', 'in',
  'on', 'at', 'for', 'with', 'without', 'by', 'from', 'as', 'is', 'was',
  'were', 'be', 'been', 'being', 'are', 'am', 'it', 'its', 'this', 'that',
  'these', 'those', 'he', 'she', 'they', 'them', 'his', 'her', 'their',
  'we', 'you', 'i', 'my', 'your', 'our', 'not', 'no', 'do', 'does', 'did',
  'has', 'have', 'had', 'will', 'would', 'could', 'should', 'can', 'may',
  'might', 'up', 'out', 'about', 'into', 'over', 'after', 'before', 'than',
  'too', 'very', 'just', 'there', 'here', 'what', 'which', 'who', 'whom',
]);

const DAMPING = 0.85;
const ITERATIONS = 30;
const MIN_SENTENCES_TO_RANK = 4; // below this, ranking adds nothing — return everything

function tokenize(sentence: string): string[] {
  return sentence
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function similarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const bSet = new Set(b);
  const overlap = a.filter((w) => bSet.has(w)).length;
  if (overlap === 0) return 0;
  // Original TextRank normalization — guards against log(1)=0 for single-word sentences.
  const denom = Math.log(Math.max(a.length, 2)) + Math.log(Math.max(b.length, 2));
  return denom === 0 ? 0 : overlap / denom;
}

function rankSentences(sentences: string[]): number[] {
  const n = sentences.length;
  const tokens = sentences.map(tokenize);
  const weights: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sim = similarity(tokens[i], tokens[j]);
      weights[i][j] = sim;
      weights[j][i] = sim;
    }
  }

  const outWeightSums = weights.map((row) => row.reduce((a, b) => a + b, 0));
  let scores = new Array(n).fill(1);

  for (let iter = 0; iter < ITERATIONS; iter++) {
    const next = new Array(n).fill(1 - DAMPING);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) {
        if (j === i || weights[j][i] === 0 || outWeightSums[j] === 0) continue;
        sum += weights[j][i] / outWeightSums[j] * scores[j];
      }
      next[i] += DAMPING * sum;
    }
    scores = next;
  }

  return scores;
}

export class ExtractiveSummarizer implements Summarizer {
  summarize(text: string, maxSentences = 3): string[] {
    const trimmed = text.trim();
    if (!trimmed) return [];

    const sentences = segmentParagraph(trimmed, 0).sentences.map((s) => s.text);
    if (sentences.length <= Math.max(maxSentences, MIN_SENTENCES_TO_RANK)) {
      return sentences.slice(0, maxSentences);
    }

    const scores = rankSentences(sentences);
    const topIndexes = scores
      .map((score, index) => ({ score, index }))
      .sort((a, b) => b.score - a.score)
      .slice(0, maxSentences)
      .map((s) => s.index)
      .sort((a, b) => a - b); // restore original reading order

    return topIndexes.map((i) => sentences[i]);
  }
}
