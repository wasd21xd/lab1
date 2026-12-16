const path = require('path');

/**
 * Безопасно собирает путь к файлу внутри baseDir.
 * Возвращает абсолютный путь или null, если имя подозрительное (Path Traversal).
 */
function resolveSafe(baseDir, filename) {
  if (typeof filename !== 'string' || filename.length === 0) return null;
  if (filename.includes('\0')) return null;
  // Имя не должно содержать подкаталогов и ../
  if (filename !== path.basename(filename)) return null;

  const base = path.resolve(baseDir);
  const full = path.resolve(base, filename);
  // Итоговый путь обязан лежать строго внутри baseDir
  if (!full.startsWith(base + path.sep)) return null;
  return full;
}

module.exports = { resolveSafe };
