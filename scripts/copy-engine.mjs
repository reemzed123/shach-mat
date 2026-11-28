// Copies the Stockfish WASM build (GPL-3.0) from node_modules into public/engine so it is
// served as a static Web Worker and precached for offline use. Runs before dev/build.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
const SRC = 'node_modules/stockfish/bin';
const FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];
mkdirSync('public/engine', { recursive: true });
for (const f of FILES) {
  if (!existsSync(`${SRC}/${f}`)) throw new Error(`missing ${SRC}/${f} – run npm install`);
  copyFileSync(`${SRC}/${f}`, `public/engine/${f}`);
}
copyFileSync('node_modules/stockfish/Copying.txt', 'public/engine/COPYING.txt');
console.log('engine copied:', FILES.join(', '));
