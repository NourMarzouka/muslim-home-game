// Lists every sentence the game can speak (Arabic only) as voice/phrases.json.
// Usage:  node tools/list_phrases.js
// Then:   python tools/make_voices.py   (needs: pip install edge-tts)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// the adhkar, manners, wudu, home and texts block, marked in index.html
const data = html.split('/*VOICE-DATA-START*/')[1].split('/*VOICE-DATA-END*/')[0];
const { LETTERS_AR, ADAB, WUDU, HOME, TX, SPOKEN: spokenForm } = new Function(data + '\nreturn {LETTERS_AR,ADAB,WUDU,HOME,TX,SPOKEN};')();
// the play-time rest sentences (block marked in index.html)
const RTX = new Function(html.split('/*REST-DATA-START*/')[1].split('/*REST-DATA-END*/')[0] + '\nreturn RTX;')();

// same hash as vhash() in index.html
function vhash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }

const T = TX.ar, set = new Set();
T.praise.forEach(p => set.add(p)); // praise and the sentence after it are recorded apart
for (const k of ['restSay', 'restBack']) set.add(RTX.ar[k]);
for (const k of ['tryOnce', 'wuduAsk', 'wuduNot', 'wuduDone', 'shopOpen', 'needMoney', 'homeNicer', 'chooseGame', 'memoryAsk', 'roundDone',
  'myLetters', 'locked', 'hello', 'welcomeBack', 'night', 'day', 'giftAsk', 'giftGot']) { if (typeof T[k] !== 'string') throw new Error('missing ' + k); set.add(T[k]); }
// a sentence may hold ⟦k⟧ = dhikr k, said in the reciter's voice: record the child's parts around it on their own
const addMixed = s => s.split(/⟦\d+⟧/).forEach(p => { p = p.trim(); if (p.replace(/[\s،.؟?!:]/g, '')) set.add(p); });
for (const L of LETTERS_AR) {
  set.add(T.isThis(L)); set.add(T.tryAgain(L)); set.add(T.askSay(L));
  addMixed(T.askWhen(L)); addMixed(T.letterCard(L, false)); addMixed(T.letterCard(L, true));
}
for (const [, q, good, bad] of ADAB) { set.add(q); set.add(good); set.add(bad); }
for (const w of WUDU) set.add(w[2]);
for (const i of HOME) set.add(i.name);

const out = [];
for (const text of new Set([...set].map(spokenForm))) out.push({ lang: 'ar', text, file: vhash(text) });
for (const text of ['Yay!', 'Hooray!', 'Wow!']) out.push({ lang: 'cheer', text, file: vhash(text) });
// the adhkar themselves, as written for the reciter's voice (not changed by SPOKEN: «ورحمة الله» must stay as it is)
for (const L of LETTERS_AR) out.push({ lang: 'dk', text: L.sp, file: vhash(L.sp) });
fs.mkdirSync(path.join(root, 'voice'), { recursive: true });
fs.writeFileSync(path.join(root, 'voice', 'phrases.json'), JSON.stringify(out, null, 1));
console.log(out.length + ' phrases');
