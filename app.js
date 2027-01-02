// Bayazit Studio am Handy: nur ansehen. Alle Daten kommen verschlüsselt (stand.bin, bilder/*.bin) und werden erst hier
// mit dem Schlüssel aus dem Passwort entschlüsselt. Gegenstück: lib/handy.js im Studio.
const RUNDEN = 600000;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KANAL = { 'Kompass Schule': 'blue', 'Klangwerk Music': 'purple', 'Klangwerk Kids': 'orange', 'Roundhead Facts': 'gold', 'Kompass Körper': 'green', 'Städte-Zeitreise': 'red', 'Kalorien-Vergleich': 'orange', 'The Quiet Places': 'blue' };
const STATUS = { Idee: 'leise', Skript: 'leise', Aufnahme: 'blue', Schnitt: 'orange', Thumbnail: 'purple', Bereit: 'gold', 'Veröffentlicht': 'green', 'Nicht mehr hochladen': 'leise' };
const ART = { neu: ['✚', 'gold'], yt: ['▶', 'red'], ig: ['◎', 'purple'], status: ['⇄', 'blue'], bild: ['▣', 'orange'], weg: ['✕', 'leise'] };
const z = { key: null, stand: null, seite: 'neu', kanal: '', status: '', suche: '', anzahl: 60, ausLager: false, geladen: 0 };

// ---------- Als App aufs Handy legen ----------
let einbau = null;   // Angebot des Browsers (Android), sobald er die Seite installieren kann
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); einbau = e; const k = $('#appHilfe'); if (k) k.outerHTML = appHilfe(); });
window.addEventListener('appinstalled', () => { einbau = null; const k = $('#appHilfe'); if (k) k.remove(); });
function appHilfe() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return '';
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const fremd = /FBAN|FBAV|Instagram|WhatsApp|GSA\//.test(navigator.userAgent);
  let text;
  if (einbau) text = '<button type="button" class="knopf gold" data-tu="einbau">Als App installieren</button>';
  else if (fremd) text = 'Du hast die Seite in einer anderen App geöffnet. Öffne <b>studio.kompassapps.de</b> direkt in ' + (apple ? 'Safari' : 'Chrome') + ', dort geht es.';
  else if (apple) text = 'In <b>Safari</b>: unten auf das Teilen-Symbol tippen (Viereck mit Pfeil nach oben), nach unten wischen und <b>„Zum Home-Bildschirm“</b> wählen.';
  else text = 'In <b>Chrome</b>: oben rechts auf die drei Punkte tippen und <b>„Zum Startbildschirm hinzufügen“</b> oder „App installieren“ wählen. Im Inkognito-Fenster geht es nicht.';
  return `<div class="block" id="appHilfe"><div class="block-kopf"><b>Als App aufs Handy legen</b></div><div class="klein">${text}</div></div>`;
}

// ---------- Schlüssel auf dem Handy merken (nicht auslesbar gespeichert) ----------
function db() { return new Promise((ok, nein) => { const r = indexedDB.open('studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); }); }
async function dbTu(art, wert) {
  try { const d = await db(); return await new Promise((ok, nein) => { const t = d.transaction('s', art === 'get' ? 'readonly' : 'readwrite').objectStore('s'); const r = art === 'get' ? t.get('k') : art === 'put' ? t.put(wert, 'k') : t.delete('k'); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); }); } catch { return null; }
}

// ---------- Holen und Entschlüsseln ----------
async function holeDatei() {
  const r = await fetch('stand.bin?t=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404) throw new Error('Hier liegen noch keine Daten. Bitte im Studio am PC die Handy-Ansicht einschalten.');
  if (!r.ok) throw new Error('Die Daten sind gerade nicht erreichbar.');
  z.ausLager = !!r.headers.get('x-aus-lager');
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length < 60 || String.fromCharCode(...b.slice(0, 4)) !== 'BS1\n') throw new Error('Die Daten sind beschädigt.');
  return { salz: b.slice(4, 20), rest: b.slice(20) };
}
const oeffne = (key, b) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
async function entpacke(key, rest) {
  const klar = await oeffne(key, rest);
  return JSON.parse(await new Response(new Blob([klar]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
async function schluesselAus(passwort, salz) {
  const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort.normalize('NFC').trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: RUNDEN }, roh, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
const gleich = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

// ---------- Start, Anmelden, Neu laden ----------
async function start() {
  if (!window.crypto || !crypto.subtle) { $('#app').innerHTML = '<p class="mitte">Bitte die Adresse mit <b>https://</b> davor öffnen.</p>'; return; }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const gemerkt = await dbTu('get');
  if (!gemerkt) return anmelden();
  z.key = gemerkt.key; z.salz = gemerkt.salz;
  await lade(true);
}
function anmelden(fehler) {
  $('#app').innerHTML = `<form class="anmelden" id="form"><img src="symbol.png" alt=""><h1>BAYAZIT <span>STUDIO</span></h1>
    <label>Passwort<input class="eingabe" id="pw" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required></label>
    <label class="haken"><input type="checkbox" id="zeigen"> Passwort anzeigen</label>
    <label class="haken"><input type="checkbox" id="merken" checked> Auf diesem Handy angemeldet bleiben</label>
    ${fehler ? `<p class="fehler" role="alert">${esc(fehler)}</p>` : ''}<button class="knopf gold" id="los">Öffnen</button>${appHilfe()}</form>`;
  $('#zeigen').onchange = (e) => { $('#pw').type = e.target.checked ? 'text' : 'password'; };
  $('#form').onsubmit = async (e) => {
    e.preventDefault();
    const pw = $('#pw').value, merken = $('#merken').checked;
    $('#los').disabled = true; $('#los').textContent = 'Wird geöffnet …';
    let d;
    try { d = await holeDatei(); } catch (f) { return anmelden(netz(f)); }
    try {
      const key = await schluesselAus(pw, d.salz);
      z.stand = await entpacke(key, d.rest);
      z.key = key; z.salz = d.salz; z.geladen = Date.now();
      if (merken) await dbTu('put', { key, salz: d.salz });
      zeichne();
    } catch { anmelden('Das Passwort stimmt nicht.'); }
  };
}
const netz = (f) => /fetch|network|load failed/i.test(f.message) ? 'Keine Verbindung zum Internet.' : f.message;
async function lade(erstes) {
  try {
    const d = await holeDatei();
    if (!gleich(z.salz, d.salz)) { await dbTu('weg'); z.key = null; z.stand = null; return anmelden('Das Passwort wurde im Studio geändert. Bitte das neue eingeben.'); }
    const alt = z.stand && z.stand.zeit;
    z.stand = await entpacke(z.key, d.rest);
    z.geladen = Date.now();
    raeumeBilder();
    if (erstes || alt !== z.stand.zeit) zeichne();
    if (!erstes) hinweis(z.ausLager ? 'Kein Internet: letzter gemerkter Stand' : alt === z.stand.zeit ? 'Nichts Neues' : 'Neuer Stand geladen');
  } catch (f) {
    if (erstes) $('#app').innerHTML = `<div class="anmelden"><h1>BAYAZIT <span>STUDIO</span></h1><p>${esc(netz(f))}</p><button class="knopf gold" data-tu="nochmal">Noch einmal versuchen</button><button class="knopf" data-tu="abmelden">Abmelden</button></div>`;
    else hinweis(netz(f));
  }
}
async function abmelden() {
  await dbTu('weg');
  try { for (const k of await caches.keys()) await caches.delete(k); } catch {}
  z.key = null; z.stand = null; bildUrl.clear();
  location.reload();
}
// Gemerkte Bilder löschen, die es nicht mehr gibt
async function raeumeBilder() {
  try {
    const da = new Set(z.stand.videos.map(x => x.bild).filter(Boolean)), c = await caches.open('studio-1');
    for (const r of await c.keys()) { const m = r.url.match(/\/bilder\/(\w+)\.bin/); if (m && !da.has(m[1])) c.delete(r); }
  } catch {}
}

// ---------- Bilder (erst laden, wenn sie zu sehen sind) ----------
const bildUrl = new Map();
function holeBild(name) {
  if (!bildUrl.has(name)) bildUrl.set(name, (async () => {
    const r = await fetch('bilder/' + name + '.bin');
    if (!r.ok) throw new Error('Bild fehlt');
    return URL.createObjectURL(new Blob([await oeffne(z.key, new Uint8Array(await r.arrayBuffer()))], { type: 'image/jpeg' }));
  })().catch(() => { bildUrl.delete(name); return ''; }));
  return bildUrl.get(name);
}
// ---------- Sichern: Titelbild und Video aufs Handy holen ----------
const mb = (n) => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
const dateiname = (x, endung) => (String(x.titel || 'Video').replace(/[\\/:*?"<>|\u0000-\u001f\p{Extended_Pictographic}\ufe0f\u200d]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Video') + '.' + endung;
const TYP = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
let offen = { id: '', bild: null, video: null, url: '' };   // Dateien des gerade offenen Videos
async function holeDatei2(pfad, groesse, fortschritt) {
  const r = await fetch(pfad, { cache: 'no-store' });
  if (r.status === 404) throw new Error('Noch nicht da. Das Studio am PC muss es erst senden, das dauert ein paar Minuten.');
  if (!r.ok || !r.body) throw new Error('Gerade nicht erreichbar.');
  const leser = r.body.getReader(), teile = [];
  let da = 0;
  for (;;) { const { done, value } = await leser.read(); if (done) break; teile.push(value); da += value.length; if (fortschritt) fortschritt(Math.min(99, Math.round(da / (groesse + 28) * 100))); }
  const alles = new Uint8Array(da);
  let p = 0;
  for (const t of teile) { alles.set(t, p); p += t.length; }
  return oeffne(z.key, alles);
}
const kannTeilen = (f) => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch { return false; } };
async function teile(f) {
  try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') ladeHerunter(f); }
}
function ladeHerunter(f) {
  const a = document.createElement('a'), u = URL.createObjectURL(f);
  a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  hinweis('Wird im Ordner „Downloads“ oder „Dateien“ gespeichert');
}
function sichernKnoepfe(was, f) {
  return (kannTeilen(f) ? `<button class="knopf gold" data-teilen="${was}">Sichern oder teilen</button>` : '') + `<button class="knopf${kannTeilen(f) ? '' : ' gold'}" data-herunter="${was}">Herunterladen</button>`;
}
async function ladeGrossesBild(x) {
  try {
    const klar = await holeDatei2('gross/' + x.bild + '.bin', 0);
    if (offen.id !== x.id) return;
    offen.bild = new File([klar], dateiname(x, 'jpg'), { type: 'image/jpeg' });
    offen.url = URL.createObjectURL(offen.bild);
    const g = $('#gross img'); if (g) g.src = offen.url;
    const k = $('#bildKnoepfe'); if (k) k.innerHTML = sichernKnoepfe('bild', offen.bild) + `<span class="leise klein">${mb(offen.bild.size)}</span>`;
  } catch { const k = $('#bildKnoepfe'); if (k && offen.id === x.id) k.innerHTML = '<span class="leise klein">Das große Bild ist gerade nicht erreichbar.</span>'; }
}
async function ladeVideo(x) {
  const k = $('#videoKnoepfe');
  k.innerHTML = '<span id="vf" role="status">Wird geladen … 0 %</span>';
  try {
    const klar = await holeDatei2('videos/' + x.video + '.bin', x.videoGroesse, (p) => { const f = $('#vf'); if (f && offen.id === x.id) f.textContent = 'Wird geladen … ' + p + ' %'; });
    if (offen.id !== x.id) return;
    offen.video = new File([klar], dateiname(x, x.videoEndung || 'mp4'), { type: TYP[x.videoEndung] || 'video/mp4' });
    k.innerHTML = sichernKnoepfe('video', offen.video);
    hinweis('Video ist geladen. Jetzt sichern');
  } catch (f) {
    if (offen.id !== x.id) return;
    k.innerHTML = `<button class="knopf gold" data-tu="video">Noch einmal versuchen</button><p class="fehler">${esc(f.name === 'OperationError' ? 'Die Datei ist beschädigt.' : netz(f))}</p>`;
  }
}
const waechter = new IntersectionObserver((l) => {
  for (const e of l) if (e.isIntersecting) {
    waechter.unobserve(e.target);
    holeBild(e.target.dataset.bild).then(u => { if (u) { const i = new Image(); i.alt = ''; i.src = u; e.target.replaceChildren(i); } });
  }
}, { rootMargin: '300px' });
const beobachte = () => document.querySelectorAll('[data-bild]:empty').forEach(x => waechter.observe(x));

// ---------- Anzeige ----------
const tag = (t) => { const d = new Date(t), h = new Date(), g = new Date(Date.now() - 864e5); return d.toDateString() === h.toDateString() ? 'Heute' : d.toDateString() === g.toDateString() ? 'Gestern' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }); };
const uhr = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const datum = (t) => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const marke = (t, k) => `<span class="marke k-${k}">${esc(t)}</span>`;
function marken(x) {
  const m = [];
  if (!(x.status === 'Veröffentlicht' && (x.yt || x.ig))) m.push(marke(x.status || '–', STATUS[x.status] || 'leise'));
  if (x.fehlt) m.push(marke('nicht bei YouTube', 'red'));
  else if (x.ytId && !x.yt) m.push(marke(x.geplant ? 'YT geplant ' + datum(x.geplant) + ' ' + uhr(x.geplant) : x.sichtbar === 'private' ? 'YT privat' : 'YT hochgeladen', 'orange'));
  if (x.yt) m.push(marke('✓ YouTube', 'red'));
  if (x.ig) m.push(marke('✓ Instagram', 'purple'));
  if (x.video) m.push(marke('⬇ Video', 'green'));
  return m.join('');
}
const vorschau = (x, zeichen) => x && x.bild ? `<div class="bild" data-bild="${esc(x.bild)}"></div>` : `<div class="bild">${zeichen || (x && x.art === 'skript' ? '✎' : '▶')}</div>`;
const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ı/g, 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function seiteNeu() {
  const v = z.stand.videos, je = new Map(v.map(x => [x.id, x]));
  const zahl = (s) => v.filter(x => x.status === s).length;
  const l = z.stand.ereignisse.slice(0, z.anzahl);
  let html = `<div class="zahlen"><button class="zahl" data-status="Bereit"><b class="k-gold">${zahl('Bereit')}</b><span>bereit zum Hochladen</span></button><button class="zahl" data-status="Veröffentlicht"><b class="k-green">${zahl('Veröffentlicht')}</b><span>veröffentlicht</span></button><button class="zahl" data-status=""><b>${v.length}</b><span>alle Einträge</span></button></div>`, letzter = '';
  for (const e of l) {
    const t = tag(e.zeit), x = je.get(e.id), a = ART[e.art] || ['•', 'leise'];
    if (t !== letzter) { html += `<h2>${t}</h2>`; letzter = t; }
    html += `<${x ? `button data-video="${esc(e.id)}"` : 'div'} class="zeile">${vorschau(x, a[0])}<div><div class="titel">${esc(e.titel)}</div><div class="ereignis k-${a[1]}">${a[0]} ${esc(e.text)}</div><div class="unter">${uhr(e.zeit)} Uhr · ${esc(e.kanal)}</div></div></${x ? 'button' : 'div'}>`;
  }
  if (!l.length) html += '<p class="leise">Noch keine Änderungen.</p>';
  if (z.stand.ereignisse.length > z.anzahl) html += '<button class="knopf" data-tu="mehr">Mehr zeigen</button>';
  return html;
}
function gefiltert() {
  const w = norm(z.suche).split(' ').filter(Boolean);
  return z.stand.videos.filter(x => {
    if (z.kanal && x.kanal !== z.kanal) return false;
    if (z.status && x.status !== z.status) return false;
    if (!w.length) return true;
    const t = x._s || (x._s = norm([x.titel, x.name, x.kanal, x.gruppe, x.texte && x.texte.beschreibung, x.texte && x.texte.hashtags].join(' ')));
    return w.every(q => t.includes(q));
  }).sort((a, b) => b.zeit - a.zeit);
}
function liste() {
  const l = gefiltert();
  return `<p class="leise klein">${l.length} ${l.length === 1 ? 'Eintrag' : 'Einträge'}, neueste zuerst</p>` + l.slice(0, z.anzahl).map(x => `<button class="zeile" data-video="${esc(x.id)}">${vorschau(x)}<div><div class="titel">${esc(x.titel)}</div><div class="unter"><span class="k-${KANAL[x.kanal] || 'leise'}">${esc(x.kanal)}</span> · ${datum(x.zeit)}</div><div class="marken">${marken(x)}</div></div></button>`).join('') + (l.length > z.anzahl ? '<button class="knopf" data-tu="mehr">Mehr zeigen</button>' : '');
}
function seiteVideos() {
  const wahl = (feld, alle, werte) => `<select data-wahl="${feld}" aria-label="${alle}"><option value="">${alle}</option>${werte.map(w => `<option ${z[feld] === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>`;
  const kanaele = [...new Set(z.stand.videos.map(x => x.kanal))].sort((a, b) => a.localeCompare(b, 'de'));
  return `<input class="eingabe" id="suche" type="search" placeholder="Suchen …" aria-label="Suchen" value="${esc(z.suche)}"><div class="filter">${wahl('kanal', 'Alle Kanäle', kanaele)}${wahl('status', 'Jeder Status', Object.keys(STATUS))}</div><div id="liste">${liste()}</div>`;
}
const mitLinks = (t) => esc(t).replace(/https:\/\/[^\s<]+?(?=(?:[.,;:!?)\]]|&(?:quot|#39|gt|lt);)*(?:\s|$))/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
function seiteNotizen() {
  const n = z.stand.notizen;
  if (!n) return '<p class="leise">Deine Notizen werden nicht mitgeschickt. Einschalten kannst du das im Studio am PC unter Einstellungen → Handy-Ansicht.</p>';
  return n.map(x => `<div class="notiz">${x.titel ? `<div class="titel">${esc(x.titel)}</div>` : ''}<p class="text">${mitLinks(x.text)}</p><div class="unter">${datum(x.zeit)}, ${uhr(x.zeit)} Uhr</div></div>`).join('') || '<p class="leise">Keine Notizen.</p>';
}
function zeichne() {
  const s = { neu: seiteNeu, videos: seiteVideos, notizen: seiteNotizen };
  const knopf = (id, b, t) => `<button data-seite="${id}" ${z.seite === id ? 'aria-current="page"' : ''}><b>${b}</b>${t}</button>`;
  $('#app').innerHTML = `<div class="kopf"><div><h1>BAYAZIT <span>STUDIO</span></h1><div class="leise klein">Stand: ${tag(z.stand.zeit)}, ${uhr(z.stand.zeit)} Uhr${z.ausLager ? ' · kein Internet' : ''}</div></div><button class="knopf" data-tu="neu" aria-label="Neu laden">↻</button></div>${s[z.seite]()}
    ${z.seite === 'notizen' ? '<h2>Anmeldung</h2><button class="knopf" data-tu="abmelden">Auf diesem Handy abmelden</button>' + appHilfe() : ''}
    <nav aria-label="Seiten">${knopf('neu', '✦', 'Neues')}${knopf('videos', '▦', 'Videos')}${knopf('notizen', '✎', 'Notizen')}</nav>`;
  beobachte();
}
function zeigeVideo(id) {
  const x = z.stand.videos.find(v => v.id === id);
  if (!x) return;
  z.kopie = [];
  if (offen.url) URL.revokeObjectURL(offen.url);
  offen = { id: x.id, bild: null, video: null, url: '' };
  const block = (name, text) => { if (!text) return ''; z.kopie.push(text); return `<div class="block"><div class="block-kopf"><b>${name}</b><button class="knopf" data-kopie="${z.kopie.length - 1}">Kopieren</button></div><p class="text">${esc(text)}</p></div>`; };
  const t = x.texte || {}, fakten = [x.art === 'skript' ? 'Skript' : x.hoch ? 'Short 9:16' : 'Video', x.dauer ? Math.floor(x.dauer / 60) + ':' + String(x.dauer % 60).padStart(2, '0') + ' min' : '', Math.max(1, Math.round(x.groesse / 1048576)) + ' MB', datum(x.zeit)].filter(Boolean);
  $('#blatt').innerHTML = `<div class="blatt-innen"><div class="blatt-kopf"><button class="knopf" data-tu="zurueck">‹ Zurück</button></div><div id="gross"></div>
    <div class="klein k-${KANAL[x.kanal] || 'leise'}">${esc(x.kanal)}${x.gruppe ? ' · ' + esc(x.gruppe) : ''}</div><h1>${esc(x.titel)}</h1><div class="unter">${x.name !== x.titel ? esc(x.name) + '<br>' : ''}${fakten.join(' · ')}</div><div class="marken">${marken(x)}</div>
    ${/^[\w-]{6,20}$/.test(x.ytId) && !x.fehlt ? `<p><a class="knopf" href="https://youtu.be/${x.ytId}" target="_blank" rel="noopener noreferrer">▶ Bei YouTube ansehen</a></p>` : ''}
    ${x.bild ? `<div class="block"><div class="block-kopf"><b>Titelbild</b></div><div class="reihe" id="bildKnoepfe"><span class="leise klein">Wird geladen …</span></div></div>` : ''}
    ${x.video ? `<div class="block"><div class="block-kopf"><b>Video</b><span class="leise klein">${mb(x.videoGroesse)}</span></div><div class="reihe" id="videoKnoepfe"><button class="knopf gold" data-tu="video">Video laden</button></div></div>` : x.art !== 'skript' ? '<p class="leise klein">Das Video selbst ist nicht am Handy. Im Studio am PC: Video öffnen → „Aufs Handy schicken“.</p>' : ''}
    ${x.notiz ? `<div class="notiz"><b>Notiz</b><p class="text">${mitLinks(x.notiz)}</p></div>` : ''}
    ${block('Titel', x.texte ? x.titel : '')}${block('Beschreibung', [t.beschreibung, t.hashtags].filter(Boolean).join('\n\n'))}${block('Instagram-Text', t.instagram)}${x.texte ? '' : '<p class="leise">Noch keine Texte.</p>'}</div>`;
  $('#blatt').hidden = false; $('#blatt').scrollTop = 0; document.body.style.overflow = 'hidden';
  history.pushState({ blatt: 1 }, '');
  if (x.bild) ladeGrossesBild(x);
  if (x.bild) holeBild(x.bild).then(u => { const g = $('#gross'); if (u && g && offen.id === x.id) { const i = new Image(); i.className = 'gross'; i.alt = 'Titelbild'; i.src = u; if (!offen.url) g.replaceChildren(i); else { i.src = offen.url; g.replaceChildren(i); } } });
}
window.addEventListener('popstate', () => { $('#blatt').hidden = true; $('#blatt').innerHTML = ''; document.body.style.overflow = ''; if (offen.url) URL.revokeObjectURL(offen.url); offen = { id: '', bild: null, video: null, url: '' }; });
function hinweis(t) { const h = $('#hinweis'); h.textContent = t; h.classList.add('da'); clearTimeout(hinweis.t); hinweis.t = setTimeout(() => h.classList.remove('da'), 2400); }

document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  if (d.seite) { z.seite = d.seite; z.anzahl = 60; zeichne(); return scrollTo(0, 0); }
  if (d.status != null) { z.seite = 'videos'; z.status = d.status; z.kanal = ''; z.suche = ''; z.anzahl = 60; zeichne(); return scrollTo(0, 0); }
  if (d.video) return zeigeVideo(d.video);
  if (d.kopie) { try { await navigator.clipboard.writeText(z.kopie[+d.kopie]); hinweis('Kopiert'); } catch { hinweis('Kopieren geht hier nicht. Text gedrückt halten und markieren.'); } return; }
  if (d.tu === 'einbau' && einbau) { const e = einbau; einbau = null; e.prompt(); return; }
  if (d.tu === 'zurueck') return history.back();
  if (d.tu === 'video') { const x = z.stand.videos.find(v => v.id === offen.id); return x && ladeVideo(x); }
  if (d.teilen && offen[d.teilen]) return teile(offen[d.teilen]);
  if (d.herunter && offen[d.herunter]) return ladeHerunter(offen[d.herunter]);
  if (d.tu === 'neu') { t.disabled = true; await lade(false); t.disabled = false; return; }
  if (d.tu === 'nochmal') return lade(true);
  if (d.tu === 'mehr') { z.anzahl += 100; return zeichne(); }
  if (d.tu === 'abmelden') return abmelden();
});
document.addEventListener('change', (ev) => { const w = ev.target.dataset.wahl; if (w) { z[w] = ev.target.value; z.anzahl = 60; $('#liste').innerHTML = liste(); beobachte(); } });
document.addEventListener('input', (ev) => { if (ev.target.id === 'suche') { z.suche = ev.target.value; z.anzahl = 60; $('#liste').innerHTML = liste(); beobachte(); } });
// Beim Zurückkommen in die App nach Neuem sehen
document.addEventListener('visibilitychange', () => { if (!document.hidden && z.key && z.stand && $('#blatt').hidden && Date.now() - z.geladen > 60000) lade(false); });
start();
