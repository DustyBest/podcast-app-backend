import express from 'express';
import cors from 'cors';
import { getEpisodes } from './utils/rss';
import { getSpeech, MAX_TEXT_LENGTH, TtsError } from './utils/tts';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

// Existing episodes route
app.get('/api/episodes', async (_req, res) => {
  try {
    const episodes = await getEpisodes();
    res.json(episodes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch episodes' });
  }
});

// Add the ElevenLabs TTS proxy route
app.get('/api/tts', async (req, res) => {
  const text = typeof req.query.text === 'string' ? req.query.text.trim() : '';

  if (!text) {
    res.status(400).json({ error: 'Text query parameter is required' });
    return;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    res.status(400).json({ error: `Text must be ${MAX_TEXT_LENGTH} characters or fewer` });
    return;
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.error('ELEVENLABS_API_KEY environment variable is missing');
    res.status(500).json({ error: 'TTS API key not configured on server' });
    return;
  }

  try {
    const audio = await getSpeech(text, apiKey);
    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': audio.byteLength.toString(),
      'Cache-Control': 'public, max-age=86400',
    });

    res.send(audio);
  } catch (err) {
    if (err instanceof TtsError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('TTS endpoint exception:', err);
    res.status(500).json({ error: 'Internal server error during TTS synthesis' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});