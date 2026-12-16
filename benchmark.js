const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { once } = require('events');
const { pipeline } = require('stream/promises');
const { spawnSync } = require('child_process');

const TMP = path.join(__dirname, 'tmp');
const BIG = path.join(TMP, 'big.log');
const OUT_BUF = path.join(TMP, 'big-buffer.gz');
const OUT_STR = path.join(TMP, 'big-stream.gz');
const TARGET = 50 * 1024 * 1024;

const rssMb = () => (process.memoryUsage().rss / 1024 / 1024).toFixed(2);
// пиковый RSS процесса за всё время (в КБ)
const peakMb = () => (process.resourceUsage().maxRSS / 1024).toFixed(2);

async function generate() {
  fs.mkdirSync(TMP, { recursive: true });
  const ws = fs.createWriteStream(BIG);
  let written = 0;
  let i = 0;
  while (written < TARGET) {
    const line = `${new Date().toISOString()} INFO request #${i++} user=${Math.random().toString(36).slice(2)} status=200\n`;
    written += Buffer.byteLength(line);
    if (!ws.write(line)) await once(ws, 'drain'); // backpressure
  }
  ws.end();
  await once(ws, 'finish');
  console.log(`Сгенерирован ${BIG}: ${(fs.statSync(BIG).size / 1024 / 1024).toFixed(2)} МБ`);
}

async function runMode(mode) {
  const rssBefore = rssMb();
  const t0 = process.hrtime.bigint();
  if (mode === 'buffer') {
    const data = await fs.promises.readFile(BIG);
    const gz = zlib.gzipSync(data);
    await fs.promises.writeFile(OUT_BUF, gz);
  } else {
    await pipeline(fs.createReadStream(BIG), zlib.createGzip(), fs.createWriteStream(OUT_STR));
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(
    `[${mode === 'buffer' ? 'БУФЕР' : 'ПОТОК'}] время: ${ms.toFixed(0)} мс | ` +
      `RSS до: ${rssBefore} МБ | RSS после: ${rssMb()} МБ | ПИК RSS: ${peakMb()} МБ`
  );
}

async function main() {
  const mode = process.argv[2];
  if (mode === 'buffer' || mode === 'stream') return runMode(mode);

  await generate();
  // Каждый способ запускаем в отдельном процессе — чистый замер памяти
  spawnSync(process.execPath, [__filename, 'buffer'], { stdio: 'inherit' });
  spawnSync(process.execPath, [__filename, 'stream'], { stdio: 'inherit' });

  const a = fs.statSync(OUT_BUF).size;
  const b = fs.statSync(OUT_STR).size;
  console.log(`Размер big-buffer.gz: ${a} Б, big-stream.gz: ${b} Б -> ${a === b ? 'совпадают' : 'различаются'}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
