// Prompt AI: rewrites rough ideas into strong generation prompts, and describes images.
// Providers: Claude (ANTHROPIC_API_KEY), fal.ai's LLM endpoints (FAL_KEY), or a local
// offline fallback. Which one is used is an admin setting: auto | claude | fal | off.
import Anthropic from '@anthropic-ai/sdk';

export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5';

const ENHANCE_SYSTEM = `You write prompts for AI image and video generation models (Kling, Veo, Seedance, FLUX, Imagen).
Rewrite the user's idea into a single vivid, concrete prompt that the model can follow.

- Keep the user's subject, intent and any specific details they gave; don't change what they asked for.
- Describe: the subject and what it looks like, the action, the setting, lighting, color palette, mood, and lens or shot type.
- For video, describe what happens over the clip in time order, with natural, physically plausible motion. Keep it to one continuous shot.
- If a camera movement or a style preset is listed, it is added to the prompt separately: don't contradict it and don't repeat it.
- For an image edit, describe only the change to make and what must stay the same.
- No on-screen text, captions or watermarks unless the user asked for them.
- Write in English even if the idea is in another language.
- Reply with the prompt only: no preamble, no quotes, no headings. Under 110 words.`;

const DESCRIBE_SYSTEM = `You write prompts for AI image and video generation models.
Look at the image and write one prompt that describes it precisely: subject, appearance, setting, composition, lighting, colors, mood and photographic style.
Reply with the prompt only: no preamble, no quotes. Under 90 words.`;

const DESCRIBE_FOR_VIDEO = `You write prompts for AI image-to-video models. The image is the first frame of the video.
Write one prompt describing what should happen next: natural motion of the subject and environment over a few seconds, consistent with what is in the frame. Mention the key subject briefly so the model keeps it consistent.
Reply with the prompt only: no preamble, no quotes. Under 80 words.`;

export class PromptAiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function parseDataUri(uri) {
  const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(uri ?? '');
  if (!m) throw new PromptAiError('Unsupported image.', 400);
  return { mediaType: m[1], data: m[2] };
}

const clean = (text) =>
  text
    .trim()
    .replace(/^["“'`]+|["”'`]+$/g, '')
    .replace(/^(prompt|here is[^:]*):\s*/i, '')
    .trim();

/** Offline fallback: a few rules so the button still does something useful without a key. */
function localEnhance({ prompt, kind, mode }) {
  const base = prompt.trim().replace(/[.\s]+$/, '');
  if (mode === 'image' && kind === 'image') return `${base}. Keep everything else in the image unchanged, matching the original lighting and perspective.`;
  const extra =
    kind === 'video'
      ? 'Cinematic shot, natural fluid motion, realistic physics, soft volumetric light, rich detail, shallow depth of field, smooth and stable footage'
      : 'Highly detailed, cinematic lighting, rich color, sharp focus, beautiful composition, professional photography, 35mm lens';
  return `${base}. ${extra}.`;
}

/**
 * @param {object} o
 * @param {string} [o.anthropicKey]
 * @param {string} [o.claudeModel]
 * @param {object} [o.anthropicClient]  injected for tests
 * @param {ReturnType<import('./providers/fal.js').createFalProvider> | null} [o.fal]
 * @param {string} [o.falLlmModel]  optional model id for fal-ai/any-llm (else fal's default)
 */
export function createPromptAi({ anthropicKey, claudeModel = DEFAULT_CLAUDE_MODEL, anthropicClient, fal = null, falLlmModel } = {}) {
  const claude = anthropicClient ?? (anthropicKey ? new Anthropic({ apiKey: anthropicKey }) : null);

  function resolve(setting = 'auto') {
    if (setting === 'off') return 'local';
    if (setting === 'claude') return claude ? 'claude' : 'local';
    if (setting === 'fal') return fal ? 'fal' : 'local';
    return claude ? 'claude' : fal ? 'fal' : 'local';
  }

  async function viaClaude(system, text, image) {
    const content = image
      ? [{ type: 'image', source: { type: 'base64', media_type: parseDataUri(image).mediaType, data: parseDataUri(image).data } }, { type: 'text', text }]
      : text;
    let res;
    try {
      res = await claude.beta.messages.create({
        model: claudeModel,
        max_tokens: 16000,
        system,
        // Short creative rewrite: low effort keeps it fast and cheap.
        output_config: { effort: 'low' },
        // If a safety classifier declines, the API retries on a fallback model in the same call.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content }],
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new PromptAiError('Claude rejected the API key (check ANTHROPIC_API_KEY).');
      if (e instanceof Anthropic.RateLimitError) throw new PromptAiError('Claude is rate-limited right now. Try again in a moment.', 429);
      if (e instanceof Anthropic.APIError) throw new PromptAiError(`Claude error: ${e.message}`);
      throw new PromptAiError(`Could not reach Claude: ${e.message}`);
    }
    if (res.stop_reason === 'refusal') throw new PromptAiError('Claude declined to rewrite this prompt.', 422);
    const out = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!out.trim()) throw new PromptAiError('Claude returned an empty prompt.');
    return clean(out);
  }

  async function viaFal(system, text, image) {
    const input = { prompt: text, system_prompt: system };
    if (falLlmModel) input.model = falLlmModel;
    if (image) input.image_url = image;
    const out = await fal.run(image ? 'fal-ai/any-llm/vision' : 'fal-ai/any-llm', input).catch((e) => {
      throw new PromptAiError(`fal.ai LLM error: ${e.message}`);
    });
    if (!out?.output?.trim()) throw new PromptAiError(out?.error || 'fal.ai returned an empty prompt.');
    return clean(out.output);
  }

  async function call(provider, system, text, image) {
    if (provider === 'claude') return viaClaude(system, text, image);
    if (provider === 'fal') return viaFal(system, text, image);
    throw new PromptAiError('No prompt AI is configured.', 400);
  }

  return {
    available: { claude: !!claude, fal: !!fal },
    claudeModel,
    resolve,

    /** @returns {Promise<{prompt: string, provider: string}>} */
    async enhance({ prompt, kind, mode, motion, style }, setting) {
      const provider = resolve(setting);
      if (provider === 'local') return { prompt: localEnhance({ prompt, kind, mode }), provider };
      const task =
        kind === 'video'
          ? mode === 'frames'
            ? 'a video that transitions from a given first frame to a given last frame'
            : mode === 'image'
              ? 'an image-to-video clip (the user uploaded the first frame)'
              : 'a text-to-video clip'
          : mode === 'image'
            ? 'an edit to an uploaded image'
            : 'a still image';
      const presets = [motion && motion !== 'none' && `camera preset: ${motion}`, style && style !== 'none' && `style preset: ${style}`].filter(Boolean);
      const text = `Target: ${task}.${presets.length ? ` Presets applied separately: ${presets.join(', ')}.` : ''}\n\nIdea:\n${prompt}`;
      return { prompt: await call(provider, ENHANCE_SYSTEM, text, null), provider };
    },

    async describe({ image, forVideo }, setting) {
      const provider = resolve(setting);
      if (provider === 'local') throw new PromptAiError('Describing an image needs Claude or fal.ai. Add ANTHROPIC_API_KEY or FAL_KEY to studio/.env.', 400);
      const system = forVideo ? DESCRIBE_FOR_VIDEO : DESCRIBE_SYSTEM;
      return { prompt: await call(provider, system, forVideo ? 'Write the motion prompt for this first frame.' : 'Write the prompt for this image.', image), provider };
    },
  };
}
