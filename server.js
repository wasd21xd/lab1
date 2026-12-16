const express = require('express');
const fs = require('fs');
const path = require('path');

const { resolveSafe } = require('./services/pathService');
const { streamFile } = require('./services/streamService');
const { sendZip } = require('./services/archiveService');

const app = express();
const PORT = process.env.PORT || 3000;
const MEDIA_DIR = path.join(__dirname, 'media');
const FILES_DIR = path.join(__dirname, 'files');

app.use(express.static(path.join(__dirname, 'public')));

// Список обычных файлов папки (без подпапок)
async function listFiles(dir, filter = () => true) {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const result = [];
  for (const e of entries) {
    if (!e.isFile() || e.name.startsWith('.') || !filter(e.name)) continue;
    const { size } = await fs.promises.stat(path.join(dir, e.name));
    result.push({ name: e.name, size });
  }
  return result;
}

app.get('/api/media', async (req, res) => {
  try {
    res.json(await listFiles(MEDIA_DIR, (n) => /\.(mp4|webm|mp3|ogg|wav)$/i.test(n)));
  } catch (err) {
    res.status(500).json({ error: 'Не удалось прочитать media/' });
  }
});

app.get('/api/files', async (req, res) => {
  try {
    res.json(await listFiles(FILES_DIR));
  } catch (err) {
    res.status(500).json({ error: 'Не удалось прочитать files/' });
  }
});

app.get('/api/stream/:filename', async (req, res) => {
  const fullPath = resolveSafe(MEDIA_DIR, req.params.filename);
  if (!fullPath) return res.status(400).json({ error: 'Недопустимое имя файла' });

  let stat;
  try {
    stat = await fs.promises.stat(fullPath);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    return res.status(404).json({ error: 'Файл не найден' });
  }

  await streamFile(req, res, fullPath, stat.size);
});

app.get('/api/archive', async (req, res) => {
  // одна строка -> массив
  let names = req.query.files ?? [];
  if (!Array.isArray(names)) names = [names];
  names = [...new Set(names)];

  if (names.length === 0) return res.status(400).json({ error: 'Не выбраны файлы' });

  // ВСЕ проверки — до отправки заголовков
  const entries = [];
  for (const name of names) {
    const fullPath = resolveSafe(FILES_DIR, name);
    if (!fullPath) return res.status(400).json({ error: `Недопустимое имя: ${name}` });
    try {
      const st = await fs.promises.stat(fullPath);
      if (!st.isFile()) throw new Error();
    } catch {
      return res.status(404).json({ error: `Файл не найден: ${name}` });
    }
    entries.push({ name, fullPath });
  }

  await sendZip(res, entries);
});

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
