import { GoogleGenAI } from '@google/genai';

export interface AiEnrichedPayload {
  episodeTitle: string;
  editorialSynopsis: string;
  watchNote: string;
  moodLabel: string;
  contentNote: string;
  highlightTags: string[];
  recommendedNextAction: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ENRICHMENT_SCHEMA = {
  type: 'object',
  properties: {
    episodeTitle: {
      type: 'string',
      description: 'Concise, engaging English episode headline (4-9 words, no episode number prefix, no spoilers).',
    },
    editorialSynopsis: {
      type: 'string',
      description: 'Two crisp spoiler-free sentences describing the anime and what makes this episode release exciting.',
    },
    watchNote: {
      type: 'string',
      description: 'One short sentence telling viewers why to check it out now (e.g., pacing, animation highlights, genre appeal).',
    },
    moodLabel: {
      type: 'string',
      description: 'Short 1-2 word tone label (e.g., High stakes, Atmospheric, Warm comedy, Sci-fi mystery).',
    },
    contentNote: {
      type: 'string',
      description: 'Short viewing note (e.g., Teen+, Mild action, Family friendly, Mature drama).',
    },
    highlightTags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 concise tags (1-2 words each).',
    },
    recommendedNextAction: {
      type: 'string',
      description: 'Short editorial readiness note for the reviewer (max 10 words).',
    },
  },
  required: [
    'episodeTitle',
    'editorialSynopsis',
    'watchNote',
    'moodLabel',
    'contentNote',
    'highlightTags',
    'recommendedNextAction',
  ],
};

export async function generateAnimeEpisodeDetails(params: {
  title: string;
  episode: number;
  format: string;
  genres: string[];
  studios: string[];
  rawDescription: string;
  seasonYear: number | null;
  averageScore: number | null;
}): Promise<AiEnrichedPayload> {
  const ai = getGeminiClient();

  const prompt = [
    `Anime Title: ${params.title}`,
    `Episode Number: ${params.episode}`,
    `Format: ${params.format}`,
    `Year: ${params.seasonYear ?? 'Current'}`,
    `Genres: ${params.genres.join(', ') || 'Anime'}`,
    `Studio: ${params.studios.join(', ') || 'Unknown'}`,
    `Community Score: ${params.averageScore ? `${params.averageScore}%` : 'Pending'}`,
    `Source Synopsis: ${params.rawDescription.slice(0, 800)}`,
    '',
    'Prepare crisp, spoiler-free publishing metadata for this anime episode release so the site owner can review and publish it quickly.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an anime catalog editor writing clear, accurate, spoiler-free publishing metadata. Never invent fake plot twists or unverified broadcast dates. Return valid JSON matching the requested schema.',
    input: prompt,
    store: false,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ENRICHMENT_SCHEMA,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response for this episode.');
  }

  let parsed: Partial<AiEnrichedPayload>;
  try {
    parsed = JSON.parse(text) as Partial<AiEnrichedPayload>;
  } catch {
    throw new Error('Gemini returned malformed JSON while generating anime details.');
  }

  return {
    episodeTitle: (parsed.episodeTitle || `${params.title} Update`).trim(),
    editorialSynopsis: (parsed.editorialSynopsis || params.rawDescription.slice(0, 220)).trim(),
    watchNote: (parsed.watchNote || 'Newly synced seasonal release ready for viewers.').trim(),
    moodLabel: (parsed.moodLabel || params.genres[0] || 'Featured').trim(),
    contentNote: (parsed.contentNote || 'General audience').trim(),
    highlightTags: Array.isArray(parsed.highlightTags)
      ? parsed.highlightTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 4)
      : params.genres.slice(0, 3),
    recommendedNextAction: (parsed.recommendedNextAction || 'Verify stream link before publishing').trim(),
  };
}
