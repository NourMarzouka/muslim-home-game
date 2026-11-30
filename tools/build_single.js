// Packs the whole game into ONE portable file: portable/MuslimHome.html
// (game + fonts + all recorded voices). It works offline on phones and computers.
// Usage:  node tools/build_single.js        (needs ffmpeg to shrink the voice clips)
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');

const root = path.join(__dirname, '..');
const VOICE = 'voice';   // children's voices
const OUT_DIR = path.join(root, 'portable'), OUT = path.join(OUT_DIR, 'MuslimHome.html');
const CACHE = path.join(os.tmpdir(), 'lettercity_voice_cache_kids');
const BITRATE = '24k';   // speech still sounds clear, and the file stays under 16 MB (the limit for sharing it as one page)

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// ---- 1) fonts: replace the Google Fonts links with embedded fonts ----
const fontCss = fs.readFileSync(path.join(root, 'fonts', 'fonts.css'), 'utf8');
// The font is variable: the 600 and 800 blocks point at the same files, so keep one set covering 600–800.
const blocks = fontCss.split('@font-face').slice(1).map(b => '@font-face' + b.split('}')[0] + '}');
const kept = blocks.filter(b => /font-weight:\s*600/.test(b)).map(b => b
  .replace(/font-weight:\s*600;/, 'font-weight: 600 800;')
  .replace(/url\((f\d+\.woff2)\)/, (_, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'fonts', f)).toString('base64') + ')'));
if (!kept.length) throw new Error('no font blocks found in fonts/fonts.css');
const linkRe = /<link rel="preconnect"[^>]*>\s*<link rel="preconnect"[^>]*>\s*<link href="https:\/\/fonts\.googleapis\.com[^>]*>/;
if (!linkRe.test(html)) throw new Error('font links not found in index.html');
html = html.replace(linkRe, () => '<style>' + kept.join('\n') + '</style>');

// ---- 2) voices: shrink every clip and embed it ----
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, e => e ? rej(e) : res()));
async function main() {
  global.window = {};
  new Function('window', fs.readFileSync(path.join(root, VOICE, 'manifest.js'), 'utf8'))(global.window);
  const manifest = global.window.VOICE_CLIPS;
  fs.mkdirSync(CACHE, { recursive: true });
  const jobs = [];
  for (const lang in manifest) for (const h of manifest[lang]) jobs.push({ lang, h });
  let i = 0;
  const worker = async () => {
    while (i < jobs.length) {
      const { lang, h } = jobs[i++];
      const src = path.join(root, VOICE, lang, h + '.mp3'), dst = path.join(CACHE, lang + '_' + h + '_' + BITRATE + '.mp3');
      if (!fs.existsSync(dst) || fs.statSync(dst).mtimeMs < fs.statSync(src).mtimeMs)
        await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', BITRATE, dst]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, os.cpus().length) }, worker));
  const data = {};
  for (const { lang, h } of jobs) (data[lang] = data[lang] || {})[h] = fs.readFileSync(path.join(CACHE, lang + '_' + h + '_' + BITRATE + '.mp3')).toString('base64');

  // index.html points at one voice folder; the built file embeds the clips of the chosen version instead
  const tag = /<script src="voice(_kids)?\/manifest\.js"><\/script>/;
  if (!tag.test(html)) throw new Error('voice manifest tag not found in index.html');
  html = html.replace(tag, () =>'<script>window.VOICE_CLIPS=' + JSON.stringify(manifest) + ';window.VOICE_DATA=' + JSON.stringify(data) + ';</script>');

  // ---- 3) app icon ----
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons', 'icon-180.png')).toString('base64');
  html = html.split('href="icons/icon-180.png"').join('href="' + icon + '"');

  if (/googleapis|src="voice(_kids)?\/|href="icons\//.test(html)) throw new Error('something still points outside the file');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, html);
  console.log(`built ${path.relative(root, OUT)} — ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB, ${jobs.length} voice clips`);
}
main().catch(e => { console.error(e); process.exit(1); });
