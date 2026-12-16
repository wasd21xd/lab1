const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const CHUNK_SIZE = 1024 * 1024; // 1 МБ

const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const getMimeType = (filePath) =>
  MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

/**
 * Отдаёт файл потоком: 206 при наличии Range, иначе 200.
 */
async function streamFile(req, res, filePath, fileSize) {
  const mimeType = getMimeType(filePath);
  const rangeHeader = req.headers.range;
  let options;

  if (rangeHeader) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
    if (!match) {
      return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
    }
    const start = Number(match[1]);
    const requestedEnd = match[2] ? Number(match[2]) : start + CHUNK_SIZE - 1;
    const end = Math.min(requestedEnd, fileSize - 1);

    if (start >= fileSize || start > end) {
      return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
    }

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1, // диапазон включительный
      'Content-Type': mimeType,
    });
    options = { start, end };
  } else {
    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': fileSize,
      'Content-Type': mimeType,
    });
    options = {};
  }

  try {
    // pipeline сам закроет файловый дескриптор при обрыве соединения
    await pipeline(fs.createReadStream(filePath, options), res);
  } catch (err) {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      console.error('Ошибка стриминга:', err.message);
    }
  }
}

module.exports = { streamFile, getMimeType };
