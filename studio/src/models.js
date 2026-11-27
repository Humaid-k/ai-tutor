// Model catalog, camera-motion presets and style presets.
//
// Endpoints are fal.ai model ids (https://fal.ai/models). Costs are in credits,
// where 1 credit ≈ US$0.01. They are ESTIMATES used for the local spending cap;
// check fal.ai pricing and edit them here if they drift. To add a model, copy an
// entry, set its fal endpoint(s) and write `input()` to map the common form
// fields onto that model's input schema.

const imageSize = (aspect) =>
  ({
    '1:1': 'square_hd',
    '16:9': 'landscape_16_9',
    '9:16': 'portrait_16_9',
    '4:3': 'landscape_4_3',
    '3:4': 'portrait_4_3',
  })[aspect] ?? 'landscape_16_9';

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const MODELS = [
  // ---------------- Video ----------------
  {
    key: 'kling-2.1-master',
    label: 'Kling 2.1 Master',
    kind: 'video',
    blurb: 'Top-tier motion and prompt following.',
    endpoints: {
      text: 'fal-ai/kling-video/v2.1/master/text-to-video',
      image: 'fal-ai/kling-video/v2.1/master/image-to-video',
    },
    durations: [5, 10],
    aspects: ['16:9', '9:16', '1:1'],
    cost: { perSecond: 28 },
    input: (p) =>
      clean({
        prompt: p.prompt,
        negative_prompt: p.negativePrompt,
        duration: String(p.duration),
        aspect_ratio: p.image ? undefined : p.aspect,
        image_url: p.image,
      }),
  },
  {
    key: 'kling-2.1-pro',
    label: 'Kling 2.1 Pro',
    kind: 'video',
    blurb: 'Image → video, and first + last frame transitions.',
    endpoints: {
      image: 'fal-ai/kling-video/v2.1/pro/image-to-video',
      frames: 'fal-ai/kling-video/v2.1/pro/image-to-video',
    },
    durations: [5, 10],
    aspects: [],
    cost: { perSecond: 10 },
    input: (p) =>
      clean({
        prompt: p.prompt,
        negative_prompt: p.negativePrompt,
        duration: String(p.duration),
        image_url: p.image,
        tail_image_url: p.endImage,
      }),
  },
  {
    key: 'seedance-1-pro',
    label: 'Seedance 1.0 Pro',
    kind: 'video',
    blurb: '1080p, strong multi-shot storytelling.',
    endpoints: {
      text: 'fal-ai/bytedance/seedance/v1/pro/text-to-video',
      image: 'fal-ai/bytedance/seedance/v1/pro/image-to-video',
    },
    durations: [5, 10],
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    cost: { perSecond: 13 },
    input: (p) =>
      clean({
        prompt: p.prompt,
        duration: String(p.duration),
        resolution: '1080p',
        aspect_ratio: p.image ? undefined : p.aspect,
        image_url: p.image,
        seed: p.seed,
      }),
  },
  {
    key: 'hailuo-02',
    label: 'Hailuo 02 Standard',
    kind: 'video',
    blurb: 'Cheap and fast; good physics.',
    endpoints: {
      text: 'fal-ai/minimax/hailuo-02/standard/text-to-video',
      image: 'fal-ai/minimax/hailuo-02/standard/image-to-video',
    },
    durations: [6, 10],
    aspects: ['16:9'],
    cost: { perSecond: 5 },
    input: (p) => clean({ prompt: p.prompt, duration: String(p.duration), prompt_optimizer: true, image_url: p.image }),
  },
  {
    key: 'veo3-fast',
    label: 'Veo 3 Fast (with audio)',
    kind: 'video',
    blurb: 'Generates sound and dialogue with the video. First + last frame uses Veo 3.1.',
    endpoints: {
      text: 'fal-ai/veo3/fast',
      image: 'fal-ai/veo3/fast/image-to-video',
      frames: 'fal-ai/veo3.1/fast/first-last-frame-to-video',
    },
    durations: [8],
    aspects: ['16:9', '9:16'],
    cost: { perSecond: 25 },
    input: (p) =>
      p.endImage
        ? clean({ prompt: p.prompt, first_frame_url: p.image, last_frame_url: p.endImage, duration: `${p.duration}s`, generate_audio: true, seed: p.seed })
        : clean({
        prompt: p.prompt,
        negative_prompt: p.image ? undefined : p.negativePrompt,
        duration: `${p.duration}s`,
        aspect_ratio: p.image ? undefined : p.aspect,
        generate_audio: true,
        image_url: p.image,
        seed: p.seed,
      }),
  },

  // ---------------- Image ----------------
  {
    key: 'flux-dev',
    label: 'FLUX.1 [dev]',
    kind: 'image',
    blurb: 'Fast, cheap, good all-rounder.',
    endpoints: { text: 'fal-ai/flux/dev' },
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxImages: 4,
    cost: { perImage: 3 },
    input: (p) =>
      clean({ prompt: p.prompt, image_size: imageSize(p.aspect), num_images: p.numImages, seed: p.seed, enable_safety_checker: true }),
  },
  {
    key: 'flux-ultra',
    label: 'FLUX1.1 [pro] Ultra',
    kind: 'image',
    blurb: 'High resolution, photoreal.',
    endpoints: { text: 'fal-ai/flux-pro/v1.1-ultra' },
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxImages: 4,
    cost: { perImage: 6 },
    input: (p) => clean({ prompt: p.prompt, aspect_ratio: p.aspect, num_images: p.numImages, seed: p.seed }),
  },
  {
    key: 'imagen4',
    label: 'Imagen 4',
    kind: 'image',
    blurb: 'Excellent text rendering and detail.',
    endpoints: { text: 'fal-ai/imagen4/preview' },
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxImages: 4,
    cost: { perImage: 5 },
    input: (p) => clean({ prompt: p.prompt, negative_prompt: p.negativePrompt, aspect_ratio: p.aspect, num_images: p.numImages, seed: p.seed }),
  },
  {
    key: 'flux-kontext',
    label: 'FLUX.1 Kontext [pro] (edit)',
    kind: 'image',
    blurb: 'Edit an uploaded image with words.',
    endpoints: { image: 'fal-ai/flux-pro/kontext' },
    aspects: [],
    maxImages: 1,
    cost: { perImage: 4 },
    input: (p) => clean({ prompt: p.prompt, image_url: p.image, seed: p.seed }),
  },

  // ---------------- Tools (not shown in the model pickers) ----------------
  {
    key: 'upscale-image',
    label: 'Upscale ×2 (Clarity)',
    kind: 'image',
    tool: 'upscale',
    endpoints: { upscale: 'fal-ai/clarity-upscaler' },
    aspects: [],
    cost: { perImage: 5 },
    input: (p) => clean({ image_url: p.image, upscale_factor: 2, prompt: p.prompt ? `${p.prompt}, masterpiece, best quality, highres` : undefined }),
  },
  {
    key: 'upscale-video',
    label: 'Video Upscale ×2',
    kind: 'video',
    tool: 'upscale',
    endpoints: { upscale: 'fal-ai/video-upscaler' },
    durations: [],
    aspects: [],
    cost: { perSecond: 3, minimum: 10 },
    input: (p) => clean({ video_url: p.video, scale: 2 }),
  },
];

export const CAMERA_MOTIONS = [
  { key: 'none', label: 'Auto', prompt: '' },
  { key: 'static', label: 'Static', prompt: 'locked-off static camera, no camera movement' },
  { key: 'dolly-in', label: 'Dolly In', prompt: 'smooth dolly in, camera slowly pushes toward the subject' },
  { key: 'dolly-out', label: 'Dolly Out', prompt: 'smooth dolly out, camera pulls back to reveal the scene' },
  { key: 'crash-zoom', label: 'Crash Zoom', prompt: 'sudden fast crash zoom in onto the subject' },
  { key: 'dolly-zoom', label: 'Dolly Zoom', prompt: 'vertigo dolly zoom effect, background stretches while subject stays the same size' },
  { key: 'orbit-left', label: 'Orbit Left', prompt: 'camera orbits counter-clockwise around the subject' },
  { key: 'orbit-right', label: 'Orbit Right', prompt: 'camera orbits clockwise around the subject' },
  { key: '360-orbit', label: '360° Orbit', prompt: 'full 360 degree orbit around the subject' },
  { key: 'crane-up', label: 'Crane Up', prompt: 'camera cranes up and rises above the scene' },
  { key: 'crane-down', label: 'Crane Down', prompt: 'camera cranes down from high above to subject level' },
  { key: 'pan-left', label: 'Pan Left', prompt: 'slow horizontal pan to the left' },
  { key: 'pan-right', label: 'Pan Right', prompt: 'slow horizontal pan to the right' },
  { key: 'tilt-up', label: 'Tilt Up', prompt: 'camera tilts up from the ground to the sky' },
  { key: 'whip-pan', label: 'Whip Pan', prompt: 'fast whip pan with motion blur' },
  { key: 'tracking', label: 'Tracking Shot', prompt: 'camera tracks alongside the moving subject' },
  { key: 'fpv-drone', label: 'FPV Drone', prompt: 'fast FPV drone flight swooping through the scene' },
  { key: 'handheld', label: 'Handheld', prompt: 'handheld camera, subtle natural shake, documentary feel' },
  { key: 'bullet-time', label: 'Bullet Time', prompt: 'bullet time, action frozen in slow motion while the camera sweeps around' },
  { key: 'overhead', label: 'Top-Down', prompt: 'overhead top-down bird’s-eye view, camera slowly descending' },
  { key: 'low-angle', label: 'Low-Angle Push', prompt: 'low-angle hero shot, camera pushes in from below' },
];

export const STYLES = [
  { key: 'none', label: 'None', prompt: '' },
  { key: 'cinematic', label: 'Cinematic', prompt: 'cinematic film still, anamorphic lens, dramatic lighting, shallow depth of field, color graded' },
  { key: 'photoreal', label: 'Photoreal', prompt: 'ultra realistic photograph, natural light, 50mm lens, highly detailed' },
  { key: 'portrait', label: 'Studio Portrait', prompt: 'studio portrait, softbox lighting, clean backdrop, sharp focus' },
  { key: 'product', label: 'Product Shot', prompt: 'premium commercial product photography, seamless background, soft reflections' },
  { key: 'anime', label: 'Anime', prompt: 'anime illustration, vibrant colors, clean line art, cel shading' },
  { key: '3d', label: '3D Render', prompt: 'stylized 3D render, soft global illumination, octane render' },
  { key: 'watercolor', label: 'Watercolor', prompt: 'delicate watercolor painting, paper texture, soft washes' },
  { key: 'noir', label: 'Film Noir', prompt: 'black and white film noir, hard shadows, venetian blind light' },
  { key: 'cyberpunk', label: 'Neon Cyberpunk', prompt: 'neon cyberpunk night, rain-soaked streets, magenta and cyan glow' },
  { key: 'vhs', label: 'VHS 90s', prompt: '1990s VHS camcorder footage, scan lines, warm color bleed' },
];

export const findModel = (key) => MODELS.find((m) => m.key === key);

export function estimateCost(model, { duration, numImages }) {
  const raw = model.kind === 'video' ? model.cost.perSecond * (duration || 5) : model.cost.perImage * (numImages || 1);
  return Math.max(Math.ceil(raw), model.cost.minimum ?? 0);
}

/** Credits charged per Prompt AI call (improve / describe) when a paid provider is used. */
export const PROMPT_AI_COST = 1;

export function composePrompt({ prompt, motion, style }) {
  const parts = [prompt.trim()];
  const m = CAMERA_MOTIONS.find((x) => x.key === motion);
  const s = STYLES.find((x) => x.key === style);
  if (s?.prompt) parts.push(`Style: ${s.prompt}`);
  if (m?.prompt) parts.push(`Camera: ${m.prompt}`);
  return parts.join('. ');
}

/** Public, serialisable catalog for the browser (no functions). */
export function publicCatalog() {
  return {
    creditValueUsd: 0.01,
    models: MODELS.map(({ input, endpoints, ...m }) => ({ ...m, modes: Object.keys(endpoints) })),
    motions: CAMERA_MOTIONS.map(({ key, label }) => ({ key, label })),
    styles: STYLES.map(({ key, label }) => ({ key, label })),
  };
}
