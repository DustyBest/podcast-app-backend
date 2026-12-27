const VOICE_ID = 'XrExE9yKIg1WjnnlVkGX'; // Matilda
const MAX_CACHED_CLIPS = 100;

export const MAX_TEXT_LENGTH = 200;

// Characters sent to ElevenLabs per UTC day, across all callers.
// Kept in memory, so it starts again when the server restarts.
const configuredLimit = Number.parseInt(process.env.TTS_DAILY_CHAR_LIMIT ?? '', 10);
const DAILY_CHAR_LIMIT = configuredLimit >= 0 ? configuredLimit : 2000;

export class TtsError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let budgetDay = '';
let charsUsed = 0;

function spendBudget(chars: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== budgetDay) {
    budgetDay = today;
    charsUsed = 0;
  }
  if (charsUsed + chars > DAILY_CHAR_LIMIT) {
    throw new TtsError(429, 'Daily TTS limit reached');
  }
  charsUsed += chars;
}

async function synthesize(text: string, apiKey: string): Promise<Buffer> {
  spendBudget(text.length);

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_flash_v2_5',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    }
  );

  if (!response.ok) {
    console.error('ElevenLabs API error:', response.status, await response.text());
    throw new TtsError(response.status, 'ElevenLabs TTS synthesis failed');
  }

  return Buffer.from(await response.arrayBuffer());
}

// Holds promises, so simultaneous requests for the same text are only paid for once.
const clips = new Map<string, Promise<Buffer>>();

export function getSpeech(text: string, apiKey: string): Promise<Buffer> {
  const cached = clips.get(text);
  if (cached) return cached;

  const clip = synthesize(text, apiKey);
  clips.set(text, clip);
  clip.catch(() => clips.delete(text));

  if (clips.size > MAX_CACHED_CLIPS) {
    clips.delete(clips.keys().next().value!);
  }
  return clip;
}
