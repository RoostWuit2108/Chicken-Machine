import express from 'express';
import multer from 'multer';
import OpenAI, { toFile } from 'openai';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, callback) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    callback(allowed.includes(file.mimetype) ? null : new Error('Only JPG, PNG or WEBP images are supported.'), allowed.includes(file.mimetype));
  }
});

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.post('/api/head-swap', upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'template', maxCount: 1 }
]), async (req, res) => {
  try {
    const photo = req.files?.photo?.[0];
    const template = req.files?.template?.[0];
    if (!photo || !template) {
      return res.status(400).json({ error: 'Please upload both a photo and the Chicken Machine template.' });
    }

    const prompt = [
      'Edit the FIRST image, which is the Chicken Machine reference template.',
      'Use the SECOND image only as the identity reference for the person’s head and face.',
      'Replace ONLY the fish head in the first image with that person’s head.',
      'Preserve the chicken body exactly: same plucked body, shape, pose, wings, legs, feet, proportions, background, lighting, framing, colours and photographic look.',
      'Make the new head naturally attached at the original neck position, with realistic scale, matching lighting and perspective.',
      'Do not change anything outside the head and neck transition. Do not add another body, extra people, text, logos or new objects.',
      'The final image should match the existing Chicken Machine examples: the original chicken image with only the head personalised.'
    ].join(' ');

    const result = await openai.images.edit({
      model: 'gpt-image-2.6-sunburst',
      image: [
        await toFile(template.buffer, 'chicken-template.png', { type: template.mimetype }),
        await toFile(photo.buffer, photo.originalname || 'uploaded-photo', { type: photo.mimetype })
      ],
      prompt,
      mask: await toFile(await readFile(path.join(__dirname, 'chicken-head-mask.png')), 'chicken-head-mask.png', { type: 'image/png' }),
      size: '1024x1024',
      quality: 'high',
      output_format: 'png'
    });

    const encoded = result.data?.[0]?.b64_json;
    if (!encoded) return res.status(502).json({ error: 'The image service returned no image. Please try again.' });
    res.json({ imageDataUrl: `data:image/png;base64,${encoded}` });
  } catch (error) {
    console.error('Chicken head-swap failed:', error?.message || error);
    res.status(500).json({ error: 'The AI conversion could not be completed. Please try another photo.' });
  }
});

app.use(express.static(path.join(__dirname, 'public')));
app.get(/.*/, (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Chicken Machine running on http://localhost:${port}`));
