const archiver = require('archiver');

/**
 * Собирает ZIP на лету прямо в res.
 * entries: [{ name, fullPath }] — уже проверенные файлы.
 */
async function sendZip(res, entries) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });

  archive.on('error', (err) => {
    console.error('Ошибка архивации:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка сборки архива' });
    else res.end();
  });

  // Клиент оборвал загрузку — прерываем сборку
  res.on('close', () => {
    if (!res.writableFinished) archive.abort();
  });

  archive.pipe(res);

  for (const { name, fullPath } of entries) {
    archive.file(fullPath, { name });
  }

  const manifest =
    `Дата сборки: ${new Date().toISOString()}\n` +
    `Файлов: ${entries.length}\n\n` +
    entries.map((e) => `- ${e.name}`).join('\n') + '\n';
  archive.append(manifest, { name: 'manifest.txt' });

  await archive.finalize();
}

module.exports = { sendZip };
