
import express from 'express';
import multer from 'multer';
import { Client } from 'magic-hour';
import path from 'node:path';
import os from 'node:os';
import {
  writeFile,
  readFile,
  mkdtemp,
  rm
} from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

// Credit protection state
let conversionsDisabled = false;

const unavailableMessage =
  'Custom photo conversions are temporarily unavailable because AI credits have run out. Please try again later.';

// Check whether Magic Hour reported insufficient credits
function isCreditError(error) {
  const message = String(
    error?.message || error || ''
  ).toLowerCase();

  const status = error?.status || error?.statusCode ||
    error?.response?.status;

  return (
    status === 402 ||
    message.includes('insufficient credits') ||
    message.includes('not enough credits') ||
    message.includes('out of credits') ||
    message.includes('credit balance') ||
    message.includes('no credits remaining')
  );
}

// Website can check whether conversions are available
app.get('/api/conversion-status', (_req, res) => {
  res.json({
    available: !conversionsDisabled,
    message: conversionsDisabled ? unavailableMessage : null
  });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024,
    files: 2
  },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    callback(
      allowed.includes(file.mimetype)
        ? null
        : new Error('Only JPG, PNG or WEBP images are supported.'),
      allowed.includes(file.mimetype)
    );
  }
});

app.post(
  '/api/head-swap',
  (req, res, next) => {
    if (conversionsDisabled) {
      return res.status(503).json({
        error: unavailableMessage,
        unavailable: true
      });
    }

    next();
  },
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'template', maxCount: 1 }
  ]),
  async (req, res) => {
    let tempDir;

    try {
      const photo = req.files?.photo?.[0];
      const template = req.files?.template?.[0];

      if (!photo || !template) {
        return res.status(400).json({
          error: 'Please upload both images.'
        });
      }

      if (!process.env.MAGIC_HOUR_API_KEY) {
        return res.status(503).json({
          error: 'The AI service needs connecting.'
        });
      }

      const client = new Client({
        token: process.env.MAGIC_HOUR_API_KEY
      });

      tempDir = await mkdtemp(
        path.join(os.tmpdir(), 'chicken-')
      );

      const bodyPath = path.join(
        tempDir,
        'chicken-template.png'
      );

      const headPath = path.join(
        tempDir,
        'uploaded-photo.png'
      );

      await Promise.all([
        writeFile(bodyPath, template.buffer),
        writeFile(headPath, photo.buffer)
      ]);

      const bodyFilePath =
        await client.v1.files.uploadFile(bodyPath);

      const headFilePath =
        await client.v1.files.uploadFile(headPath);

      const created = await client.v1.headSwap.create({
        assets: {
          bodyFilePath,
          headFilePath
        },
        name: 'Chicken Machine custom head'
      });

      const result =
        await client.v1.imageProjects.checkResult(
          { id: created.id },
          {
            waitForCompletion: true,
            downloadOutputs: true,
            downloadDirectory: tempDir
          }
        );

      if (result.status !== 'complete') {
        throw new Error(
          `Head swap did not complete. Status: ${result.status}`
        );
      }

      const outputPath = result.downloadedPaths?.[0];

      if (!outputPath) {
        throw new Error('No finished image was downloaded.');
      }

      const image = await readFile(outputPath);

      return res.json({
        imageDataUrl:
          `data:image/png;base64,${image.toString('base64')}`
      });

    } catch (error) {
      console.error(
        'Magic Hour head-swap failed:',
        error?.message || error
      );

      if (isCreditError(error)) {
        conversionsDisabled = true;

        return res.status(503).json({
          error: unavailableMessage,
          unavailable: true
        });
      }

      return res.status(500).json({
        error: 'The AI conversion could not be completed. Please try again.'
      });

    } finally {
      if (tempDir) {
        await rm(tempDir, {
          recursive: true,
          force: true
        }).catch(() => {});
      }
    }
  }
);

app.use(express.static(path.join(__dirname, 'public')));

app.get(/.*/, (_req, res) =>
  res.sendFile(
    path.join(__dirname, 'public', 'index.html')
  )
);

const port = Number(process.env.PORT || 3000);

app.listen(port, () => {
  console.log(`Chicken Machine running on port ${port}`);
});
