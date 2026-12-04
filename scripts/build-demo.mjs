// Packs the Expo web export (dist/) into ONE self-contained HTML file: demo/index.html.
// Usage: npx expo export --platform web --output-dir dist && node scripts/build-demo.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const jsDir = join(dist, '_expo/static/js/web');
const bundleName = readdirSync(jsDir).find((f) => f.startsWith('entry-') && f.endsWith('.js'));
let js = readFileSync(join(jsDir, bundleName), 'utf8');

const mime = { png: 'image/png', ttf: 'font/ttf' };
let inlined = 0;
js = js.replace(/"(\/assets\/[^"]+\.(png|ttf))"/g, (whole, path, ext) => {
  // Only the icon font we actually use + UI images; other icon fonts are never loaded.
  if (ext === 'ttf' && !/Ionicons|PlusJakartaSans_(400Regular|500Medium|600SemiBold|700Bold|800ExtraBold)\./.test(path)) return whole;
  const data = readFileSync(join(dist, path)).toString('base64');
  inlined++;
  return `"data:${mime[ext]};base64,${data}"`;
});

// "</script" inside the bundle would end the inline script early
js = js.replace(/<\/script/gi, '<\\/script');

let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html
  .replace(/<link rel="icon"[^>]*>/, '')
  .replace(/<script src="[^"]+" defer><\/script>/, () =>
    // The app router needs to start at "/" — the hosted page lives under another path.
    `<script>try{history.replaceState(null,'','/')}catch(e){}</script>\n<script>${js}</script>`,
  )
  .replace('<title>Hisaab</title>', '<title>Hisaab — demo</title>');

mkdirSync('demo', { recursive: true });
writeFileSync('demo/index.html', html);
console.log(`demo/index.html written: ${(html.length / 1024 / 1024).toFixed(2)} MB, ${inlined} assets inlined`);
