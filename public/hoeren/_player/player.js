/* Hörseiten: baut aus dem schlichten Seitenaufbau (header, .hinweis, article.track, footer) die
   Oberfläche im Look einer Musik-Streaming-App und spielt die Folgen ab. Gemeinsam für alle Seiten
   unter /hoeren/; Aufbau einer Seite: /hoeren/_vorlage.html.
   - Jede Folge hat ein eigenes <audio>. Die MP3 wird zuerst als Blob geholt und so abgespielt,
     weil iPhones sonst an fehlenden Teilabrufen (Range) des Servers scheitern; Ersatzwege wie bisher.
   - Nach dem Ende einer Folge geht es nicht automatisch weiter (Stationen hören nur ihren Teil).
   - #<id> in der Adresse (z. B. QR-Code einer Station) wählt diese Folge vor. */
(function () {
  'use strict';
  var d = document;
  var main = d.querySelector('body > main');
  if (!main || main.classList.contains('sp-app')) return;

  var PALETTE = ['#8d67ab', '#e8115b', '#1e3264', '#148a08', '#e13300', '#27856a', '#509bf5', '#ba5d07',
    '#dc148c', '#503750', '#477d95', '#af2896', '#0d73ec', '#8400e7', '#2d46b9', '#e91429'];
  var S = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">';
  var ICON = {
    play: S + '<path d="M7.05 3.7A1 1 0 0 0 5.5 4.55v14.9a1 1 0 0 0 1.55.85l11.5-7.45a1 1 0 0 0 0-1.7z"/></svg>',
    pause: S + '<rect x="5.5" y="3.5" width="4.6" height="17" rx="1.2"/><rect x="13.9" y="3.5" width="4.6" height="17" rx="1.2"/></svg>',
    zurueck: S + '<path d="M12 4.6a7.6 7.6 0 1 1-7.6 7.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M12.4 1.7v5.8L8.5 4.6z"/><text x="12.3" y="15.4" text-anchor="middle" font-size="7.4" font-weight="800">10</text></svg>',
    vor: S + '<path d="M12 4.6a7.6 7.6 0 1 0 7.6 7.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.6 1.7v5.8l3.9-2.9z"/><text x="11.7" y="15.4" text-anchor="middle" font-size="7.4" font-weight="800">10</text></svg>',
    vorher: S + '<rect x="5" y="4.5" width="2.2" height="15" rx="1"/><path d="M19 5.4v13.2a.9.9 0 0 1-1.4.74l-9.3-6.6a.9.9 0 0 1 0-1.48l9.3-6.6A.9.9 0 0 1 19 5.4z"/></svg>',
    naechste: S + '<rect x="16.8" y="4.5" width="2.2" height="15" rx="1"/><path d="M5 5.4v13.2a.9.9 0 0 0 1.4.74l9.3-6.6a.9.9 0 0 0 0-1.48l-9.3-6.6A.9.9 0 0 0 5 5.4z"/></svg>',
    runter: S + '<path d="M5.5 9l6.5 6.5L18.5 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    liste: S + '<path d="M4 6.5h16M4 12h16M4 17.5h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  /* ---------- kleine Helfer ---------- */
  function el(tag, cls) { var e = d.createElement(tag); if (cls) e.className = cls; return e; }
  function knopf(cls, icon, label) {
    var b = el('button', cls); b.type = 'button'; b.innerHTML = icon; if (label) b.setAttribute('aria-label', label); return b;
  }
  function text(e, t) { if (e && e.textContent !== t) e.textContent = t; }
  function zeit(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function dauerText(s) {
    s = Math.round(s || 0);
    if (s < 60) return s + ' Sek.';
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 10) return r ? m + ' Min. ' + r + ' Sek.' : m + ' Min.';
    m = Math.round(s / 60);
    return m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std. ' + (m % 60) + ' Min.';
  }
  /* Die Dauer zeigt der Player selbst (aus data-dauer), „etwa 1:26 Minuten“ im Begleittext fällt deshalb weg. */
  function ohneDauer(t) {
    return t.replace(/\s+/g, ' ')
      .replace(/,?\s*etwa\s+[0-9a-zäöüß:]+\s+(Minuten?|Sekunden)(\s+\d+\s+Sekunden)?/gi, '')
      .replace(/\s+([.,;:])/g, '$1').replace(/^[\s.,;:]+/, '').trim();
  }
  function gesamtText(s) {
    s = Math.round(s || 0);
    if (s < 60) return s + ' Sek.';
    var m = Math.round(s / 60);
    return m < 60 ? 'etwa ' + m + ' Min.' : 'etwa ' + Math.floor(m / 60) + ' Std. ' + (m % 60) + ' Min.';
  }
  function streu(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; }
  function hexRgb(h) {
    h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
    var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function mische(a, t) { return 'rgb(' + a.map(function (v) { return Math.round(v * (1 - t) + 18 * t); }).join(',') + ')'; }
  function initiale(name) { var w = name.trim().split(/\s+/); return (w[w.length - 1] || '?').charAt(0).toUpperCase(); }

  /* ---------- Seite lesen ---------- */
  var kopf = main.querySelector(':scope > header');
  var h1 = kopf && kopf.querySelector('h1');
  var titel = (h1 ? h1.textContent : d.title).trim();
  var kontext = kopf && kopf.querySelector('.kontext');
  var intro = kopf && kopf.querySelector('.intro');
  var bild = kopf && kopf.querySelector('svg');
  var typ = main.dataset.typ || (/podcast/i.test(d.title) ? 'Podcast' : 'Hörfassung');
  var von = main.dataset.von || 'Herr Bernhardt';
  var farbe = /^#([0-9a-f]{3}){1,2}$/i.test(main.dataset.farbe || '') ? main.dataset.farbe
    : PALETTE[streu(location.pathname) % PALETTE.length];
  var reduziert = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Farben aus der Seitenfarbe: oben kräftiger, Leisten und Player dunkler */
  var rgb = hexRgb(farbe), wurzel = d.documentElement;
  wurzel.style.setProperty('--farbe', farbe);
  wurzel.style.setProperty('--tint', mische(rgb, .42));
  wurzel.style.setProperty('--tint-mitte', mische(rgb, .7));
  wurzel.style.setProperty('--tint-dunkel', mische(rgb, .78));
  var themenfarbe = d.querySelector('meta[name="theme-color"]');
  if (!themenfarbe) { themenfarbe = el('meta'); themenfarbe.name = 'theme-color'; d.head.appendChild(themenfarbe); }
  themenfarbe.content = mische(rgb, .42);

  /* ---------- Cover ---------- */
  function cover(gross) {
    var c = el('span', 'sp-cover ' + (gross ? 'sp-cover-gross' : 'sp-cover-klein'));
    c.setAttribute('aria-hidden', 'true');
    if (bild) {
      var k = bild.cloneNode(true);
      k.removeAttribute('class'); k.removeAttribute('role'); k.removeAttribute('aria-label');
      k.setAttribute('aria-hidden', 'true'); k.setAttribute('focusable', 'false');
      c.appendChild(k);
    }
    if (gross) {
      var t = el('span', 'sp-cover-titel'); t.textContent = titel;
      /* lange Wörter (z. B. „Beobachtungsformen“) passen sonst nicht in eine Zeile des Covers */
      var laengstes = Math.max.apply(null, titel.split(/\s+/).map(function (w) { return w.length; }));
      if (laengstes > 15) t.style.fontSize = 'min(10.5cqw, ' + (84 / (laengstes * .55)).toFixed(2) + 'cqw)';
      c.appendChild(t);
    }
    return c;
  }
  /* Text mit runden Trennpunkten wie „Podcast • 5 Folgen“ */
  function mitPunkten(ziel, teile) {
    teile = teile.filter(Boolean);
    var schluessel = teile.join('\u0001');
    if (ziel.dataset.inhalt === schluessel) return;
    ziel.dataset.inhalt = schluessel;
    ziel.textContent = '';
    teile.forEach(function (t, i) {
      if (i) ziel.append(' ', punktEl(), ' ');
      ziel.appendChild(d.createTextNode(t));
    });
  }
  function punktEl() { var p = el('span', 'sp-punkt'); p.setAttribute('aria-hidden', 'true'); return p; }
  function equalizer() { var e = el('span', 'sp-eq'); e.innerHTML = '<i></i><i></i><i></i><i></i>'; return e; }

  /* ---------- Kopf ---------- */
  var coverGross = cover(true);
  if (bild) { coverGross.removeAttribute('aria-hidden'); coverGross.setAttribute('role', 'img'); coverGross.setAttribute('aria-label', bild.getAttribute('aria-label') || titel); }
  var hinweise = Array.prototype.slice.call(main.querySelectorAll(':scope > .hinweis'));
  var fuss = main.querySelector(':scope > footer');
  var rest = Array.prototype.filter.call(main.children, function (k) { return k !== kopf && k !== fuss && hinweise.indexOf(k) < 0; });

  var kopftext = el('div', 'sp-kopftext');
  var typEl = el('p', 'sp-typ'); typEl.textContent = typ;
  var vonEl = el('p', 'sp-von');
  var avatar = el('span', 'sp-avatar'); avatar.setAttribute('aria-hidden', 'true'); avatar.textContent = initiale(von);
  var vonName = el('b'); vonName.textContent = von;
  var vonMehr = el('span', 'sp-von-mehr');
  vonEl.append(avatar, vonName, vonMehr);
  var metaEl = el('p', 'sp-meta');
  kopftext.appendChild(typEl);
  if (h1) kopftext.appendChild(h1);
  if (kontext) kopftext.appendChild(kontext);
  kopftext.append(vonEl, metaEl);

  if (kopf) { kopf.textContent = ''; } else { kopf = el('header'); }
  kopf.className = 'sp-kopf';
  kopf.append(coverGross, kopftext);

  var tempo = 1;
  function tempoPille() { var b = el('button', 'sp-pille sp-tempo'); b.type = 'button'; b.addEventListener('click', tempoWechseln); return b; }
  var aktionen = el('div', 'sp-aktionen');
  var playGross = knopf('sp-play sp-play-gross', ICON.play, 'Abspielen');
  aktionen.append(tempoPille(), playGross);
  var oberteil = el('div', 'sp-oberteil');
  oberteil.append(kopf, aktionen);

  var leiste = el('div', 'sp-leiste');
  var playLeiste = knopf('sp-play sp-play-klein', ICON.play, 'Abspielen');
  var leisteTitel = el('span', 'sp-leiste-titel'); leisteTitel.textContent = titel;
  leiste.append(playLeiste, leisteTitel);

  /* ---------- Informationen und Liste ---------- */
  var info = null;
  if (intro || hinweise.length) {
    info = el('section', 'sp-info'); info.setAttribute('aria-labelledby', 'sp-info-h');
    var infoH = el('h2'); infoH.id = 'sp-info-h'; infoH.textContent = 'Informationen';
    info.appendChild(infoH);
    if (intro) info.appendChild(intro);
    hinweise.forEach(function (h) { info.appendChild(h); });
  }
  var liste = el('section', 'sp-liste'); liste.setAttribute('aria-labelledby', 'sp-liste-h');
  var listeH = el('h2'); listeH.id = 'sp-liste-h'; listeH.textContent = main.dataset.liste || 'Alle Folgen';
  liste.appendChild(listeH);
  rest.forEach(function (k) { liste.appendChild(k); });

  main.classList.add('sp-app');
  main.insertBefore(leiste, main.firstChild);
  main.insertBefore(oberteil, leiste.nextSibling);
  if (info) main.insertBefore(info, fuss);
  main.insertBefore(liste, fuss);
  if (fuss && !fuss.querySelector('h2')) {
    var fussH = el('h2', 'sp-fuss-h');
    fussH.textContent = ({ Podcast: 'Über diesen Podcast', 'Hörfassung': 'Über diese Hörfassung' })[typ] || 'Hinweise';
    fuss.insertBefore(fussH, fuss.firstChild);
  }

  /* ---------- Folgen ---------- */
  var spuren = [];
  liste.querySelectorAll('article.track, article.kommt').forEach(function (art) {
    var badge = art.querySelector('.badge');
    var t = art.querySelector('h2, h3');
    var meta = art.querySelector('.meta');
    var s = {
      art: art, src: art.dataset.src || '',
      name: badge ? badge.textContent.trim() : '', titel: t ? t.textContent.trim() : '',
      meta: meta ? ohneDauer(meta.textContent) : '', dauer: Number(art.dataset.dauer) || 0,
      wartet: !!art.dataset.wartet
    };
    s.aus = art.classList.contains('kommt') || !s.src || s.wartet;

    var titelBox = el('div', 'sp-zeile-titel');
    if (badge) titelBox.appendChild(badge);
    if (t) titelBox.appendChild(t);
    var bildchen = cover(false); bildchen.appendChild(equalizer());
    var zfuss = el('div', 'sp-zeile-fuss');
    var status = el('p', 'status'); status.hidden = true; status.setAttribute('role', 'status');
    s.status = status;
    if (meta) meta.remove();
    while (art.firstChild) art.removeChild(art.firstChild);
    art.classList.add('sp-zeile');
    art.append(bildchen, titelBox);
    if (meta && s.meta) {
      if (meta.textContent.replace(/\s+/g, ' ').trim() !== s.meta) meta.textContent = s.meta;
      art.appendChild(meta);
    }
    art.append(zfuss, status);

    if (s.aus) {
      art.classList.add('sp-aus');
      var bald = el('span', 'sp-zeile-dauer'); bald.textContent = s.wartet ? 'Wird gerade aufgenommen' : 'Folgt bald';
      zfuss.appendChild(bald);
      if (s.wartet) melde(s, 'Diese Folge wird gerade aufgenommen. Bis dahin lesen Sie ' + (s.name || 'den Text') + ' auf dem Arbeitsblatt.');
      spuren.push(s);
      return;
    }
    s.dauerEl = el('span', 'sp-zeile-dauer');
    s.balkenEl = el('span', 'sp-zeile-balken'); s.balkenEl.innerHTML = '<i></i>'; s.balkenEl.hidden = true;
    var zurueck = knopf('sp-icon sp-zurueck', ICON.zurueck, (s.name || s.titel) + ': 10 Sekunden zurück');
    s.knopf = knopf('sp-play sp-play-zeile', ICON.play, (s.name || s.titel) + ' abspielen');
    zfuss.append(s.dauerEl, s.balkenEl, zurueck, s.knopf);

    var a = d.createElement('audio');
    a.preload = 'auto';
    art.appendChild(a);
    s.audio = a;
    a.addEventListener('loadedmetadata', function () { s.bereit = true; if (isFinite(a.duration) && a.duration > 0) s.dauer = a.duration; dauerZeile(s); if (s === aktuell) fortschritt(true); });
    a.addEventListener('waiting', function () { if (s === aktuell) laed(s, true); });
    a.addEventListener('playing', function () { laed(s, false); });
    a.addEventListener('play', function () {
      spuren.forEach(function (o) { if (o !== s && o.audio && !o.audio.paused) o.audio.pause(); });
      if (aktuell !== s) waehle(s);
      zeichne(); startLauf();
    });
    a.addEventListener('pause', function () { if (!s.wunsch) laed(s, false); zeichne(); fortschritt(true); });
    a.addEventListener('ended', function () { s.wunsch = false; a.currentTime = 0; laed(s, false); zeichne(); fortschritt(true); });
    a.addEventListener('timeupdate', function () { if (s === aktuell && a.paused) fortschritt(); dauerZeile(s); });
    a.addEventListener('error', function () {
      if (!a.getAttribute('src')) return;
      if (s.versuche && s.versuche.length) { s.versuche.shift()(); return; }
      s.wunsch = false; laed(s, false);
      melde(s, 'Die Audiodatei lädt gerade nicht. Bitte die Seite neu laden.');
      zeichne();
    });

    /* Knöpfe behalten ihren Klick: Der Play-Knopf tauscht sein Symbol aus, die Zeile darf den Klick danach nicht
       noch einmal als „abspielen“ deuten. */
    s.knopf.addEventListener('click', function (ev) { ev.stopPropagation(); umschalten(s); });
    zurueck.addEventListener('click', function (ev) { ev.stopPropagation(); springe(-10, s); });
    art.addEventListener('pointerdown', function () { holen(s); });
    art.addEventListener('click', function (ev) {
      if (!art.contains(ev.target) || ev.target.closest('button, a, input')) return;
      if (s === aktuell && istAn()) return;
      abspielen(s);
    });
    dauerZeile(s);
    spuren.push(s);
  });
  var spielbar = spuren.filter(function (s) { return !s.aus; });

  var summe = spielbar.reduce(function (n, s) { return n + (s.dauer || 0); }, 0);
  var umfang = (spielbar.length === 1 ? '1 Folge' : spielbar.length + ' Folgen') + (summe ? ', ' + gesamtText(summe) : '');
  vonMehr.append(punktEl(), ' ', umfang);
  mitPunkten(metaEl, [typ, umfang]);

  /* ---------- Player unten und großer Player ---------- */
  var balkenListe = [];
  function balken() {
    var b = el('div', 'sp-balken');
    b.setAttribute('role', 'slider'); b.tabIndex = 0;
    b.setAttribute('aria-label', 'Position in der Folge');
    b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '0'); b.setAttribute('aria-valuenow', '0');
    b.innerHTML = '<div class="sp-spur"><div class="sp-fuell"></div></div><div class="sp-knopf"></div>';
    balkenSteuern(b);
    balkenListe.push(b);
    return b;
  }
  function knopfReihe(playCls) {
    var r = el('div', 'sp-knoepfe');
    var k = {
      vorher: knopf('sp-icon sp-vorher', ICON.vorher, 'Vorherige Folge'),
      zurueck: knopf('sp-icon sp-zurueck', ICON.zurueck, '10 Sekunden zurück'),
      play: knopf('sp-play ' + playCls, ICON.play, 'Abspielen'),
      vor: knopf('sp-icon sp-vor', ICON.vor, '10 Sekunden vor'),
      naechste: knopf('sp-icon sp-naechste', ICON.naechste, 'Nächste Folge')
    };
    r.append(k.vorher, k.zurueck, k.play, k.vor, k.naechste);
    k.vorher.addEventListener('click', vorher);
    k.zurueck.addEventListener('click', function () { springe(-10); });
    k.play.addEventListener('click', function () { umschalten(aktuell || spielbar[0]); });
    k.vor.addEventListener('click', function () { springe(10); });
    k.naechste.addEventListener('click', naechste);
    k.reihe = r;
    return k;
  }

  var dock = el('div', 'sp-dock'); dock.hidden = true;
  dock.setAttribute('role', 'region'); dock.setAttribute('aria-label', 'Player');
  var dockLinks = el('div', 'sp-dock-links');
  var dockOeffnen = el('button', 'sp-dock-oeffnen'); dockOeffnen.type = 'button';
  dockOeffnen.setAttribute('aria-label', 'Player groß öffnen');
  var dockText = el('span', 'sp-dock-text');
  var dockTitel = el('span', 'sp-dock-titel'), dockUnter = el('span', 'sp-dock-unter');
  dockText.append(dockTitel, dockUnter);
  dockOeffnen.append(cover(false), dockText);
  dockLinks.appendChild(dockOeffnen);
  var dockMitte = el('div', 'sp-dock-mitte');
  var dockK = knopfReihe('sp-play-dock');
  var zeitleiste = el('div', 'sp-zeitleiste');
  var dockJetzt = el('span', 'sp-t-jetzt'), dockGesamt = el('span', 'sp-t-gesamt');
  zeitleiste.append(dockJetzt, balken(), dockGesamt);
  dockMitte.append(dockK.reihe, zeitleiste);
  var dockRechts = el('div', 'sp-dock-rechts'); dockRechts.appendChild(tempoPille());
  var dockLinie = el('div', 'sp-dock-linie'); dockLinie.setAttribute('aria-hidden', 'true'); dockLinie.innerHTML = '<i></i>';
  dock.append(dockLinks, dockMitte, dockRechts, dockLinie);

  var jetzt = el('div', 'sp-jetzt'); jetzt.hidden = true;
  jetzt.setAttribute('role', 'dialog'); jetzt.setAttribute('aria-modal', 'true'); jetzt.setAttribute('aria-labelledby', 'sp-jetzt-titel');
  var jInnen = el('div', 'sp-jetzt-innen');
  var jOben = el('div', 'sp-jetzt-oben');
  var schliessen = knopf('sp-icon sp-schliessen', ICON.runter, 'Player schließen');
  var quelle = el('p', 'sp-jetzt-quelle');
  var quelleKlein = el('span'); quelleKlein.textContent = typ === 'Podcast' ? 'Aus dem Podcast' : 'Aus der Hörfassung';
  var quelleName = el('b'); quelleName.textContent = titel;
  quelle.append(quelleKlein, quelleName);
  jOben.append(schliessen, quelle, el('span'));
  var jInfo = el('div', 'sp-jetzt-info');
  var jBadge = el('span', 'badge'), jTitel = el('h2'), jVon = el('p');
  jTitel.id = 'sp-jetzt-titel'; jVon.textContent = von;
  jInfo.append(jBadge, jTitel, jVon);
  var jZeiten = el('div', 'sp-jetzt-zeiten');
  var jJetzt = el('span', 'sp-t-jetzt'), jRest = el('span', 'sp-t-rest');
  jZeiten.append(jJetzt, jRest);
  var jK = knopfReihe('sp-play-jetzt');
  jK.reihe.classList.add('sp-knoepfe-gross');
  var jUnten = el('div', 'sp-jetzt-unten');
  var zurListe = knopf('sp-icon sp-zur-liste', ICON.liste, 'Zur Liste aller Folgen');
  jUnten.append(tempoPille(), zurListe);
  var jKarte = el('section', 'sp-jetzt-karte');
  var jKarteH = el('h3'); jKarteH.textContent = 'Über diese Folge';
  var jMeta = el('p');
  jKarte.append(jKarteH, jMeta);
  jInnen.append(jOben, cover(true), jInfo, balken(), jZeiten, jK.reihe, jUnten, jKarte);
  jetzt.appendChild(jInnen);

  d.body.append(dock, jetzt);

  /* ---------- Abspielen ---------- */
  var aktuell = null;
  function istAn() { return !!aktuell && (!aktuell.audio.paused || !!aktuell.wunsch); }
  function melde(s, t) { text(s.status, t); s.status.hidden = !t; }
  function laed(s, an) { s.laedt = an; zeichne(); }

  function holen(s) {
    if (!s || s.aus || s.geholt) return;
    s.geholt = true;
    fetch(s.src).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(function (blob) {
      s.versuche = [
        function () { setzeQuelle(s, URL.createObjectURL(blob)); },
        function () {
          var fr = new FileReader();
          fr.onload = function () { setzeQuelle(s, fr.result); };
          fr.onerror = function () { setzeQuelle(s, s.src); };
          fr.readAsDataURL(blob);
        },
        function () { setzeQuelle(s, s.src); }
      ];
      s.versuche.shift()();
    }).catch(function () { s.versuche = []; setzeQuelle(s, s.src); });
  }
  function setzeQuelle(s, url) {
    s.audio.src = url;
    s.audio.defaultPlaybackRate = tempo;
    s.audio.playbackRate = tempo;
    if (s.wunsch && s === aktuell) starte(s, true);
  }
  function starte(s, mitMeldung) {
    s.audio.defaultPlaybackRate = tempo;
    s.audio.playbackRate = tempo;
    var p;
    try { p = s.audio.play(); } catch (e) { p = null; }
    if (p && p.then) {
      p.then(function () { s.wunsch = false; melde(s, ''); zeichne(); }).catch(function (e) {
        if (!mitMeldung || !s.audio.getAttribute('src') || (e && e.name === 'AbortError')) return;
        s.wunsch = false; laed(s, false);
        melde(s, 'Wiedergabe nicht möglich (' + ((e && e.name) || 'Fehler') + '). Bitte noch einmal tippen.');
      });
    }
  }
  function waehle(s) {
    if (aktuell && aktuell !== s) { aktuell.wunsch = false; aktuell.laedt = false; if (!aktuell.audio.paused) aktuell.audio.pause(); }
    if (aktuell === s) return;
    aktuell = s;
    zeigeAktuell();
  }
  function abspielen(s) {
    if (!s || s.aus) return;
    waehle(s);
    melde(s, '');
    s.wunsch = true;
    var hatQuelle = !!s.audio.getAttribute('src');
    if (!hatQuelle) { holen(s); s.laedt = true; }
    /* auch ohne Datei im selben Tipp aufrufen: so geben iPhones das spätere Abspielen frei */
    starte(s, hatQuelle);
    coverBildErzeugen();
    zeichne();
  }
  function pausiere() { if (!aktuell) return; aktuell.wunsch = false; aktuell.laedt = false; aktuell.audio.pause(); zeichne(); }
  function umschalten(s) { if (!s) return; if (s === aktuell && istAn()) pausiere(); else abspielen(s); }
  function dauerVon(s) { var x = s && s.audio && s.audio.duration; return isFinite(x) && x > 0 ? x : (s && s.dauer) || 0; }
  function springe(sek, s) {
    s = s || aktuell; if (!s || !s.audio || !s.audio.getAttribute('src')) return;
    var dur = dauerVon(s);
    s.audio.currentTime = Math.max(0, Math.min(dur ? dur - .2 : Infinity, (s.audio.currentTime || 0) + sek));
    fortschritt(true);
  }
  function nachbar(r) { var i = spielbar.indexOf(aktuell); return i < 0 ? null : spielbar[i + r] || null; }
  function vorher() {
    if (aktuell && aktuell.audio.currentTime > 3) { aktuell.audio.currentTime = 0; fortschritt(true); return; }
    var n = nachbar(-1); if (n) abspielen(n);
  }
  function naechste() { var n = nachbar(1); if (n) abspielen(n); }
  function tempoWechseln() {
    tempo = tempo === 1 ? .85 : 1;
    spielbar.forEach(function (s) { s.audio.defaultPlaybackRate = tempo; s.audio.playbackRate = tempo; });
    zeichneTempo();
  }
  function zeichneTempo() {
    d.querySelectorAll('.sp-tempo').forEach(function (b) {
      b.textContent = 'Tempo ' + (tempo === 1 ? '1×' : '0,85×');
      b.setAttribute('aria-pressed', String(tempo !== 1));
      b.title = tempo === 1 ? 'Langsamer abspielen' : 'Wieder im normalen Tempo abspielen';
    });
  }

  /* ---------- Anzeige ---------- */
  function setzeKnopf(b, an, name) {
    var zustand = an ? 'pause' : 'play';
    if (b.dataset.zustand !== zustand) { b.innerHTML = an ? ICON.pause : ICON.play; b.dataset.zustand = zustand; }
    b.setAttribute('aria-label', (name ? name + ' ' : '') + (an ? 'pausieren' : 'abspielen'));
  }
  function dauerZeile(s) {
    if (s.aus) return;
    var dur = dauerVon(s), ct = s.audio.currentTime || 0;
    var begonnen = dur > 0 && ct > .5 && ct < dur - .5;
    text(s.dauerEl, begonnen ? dauerText(dur - ct) + ' übrig' : (dur ? dauerText(dur) : ''));
    s.balkenEl.hidden = !begonnen;
    if (begonnen) s.balkenEl.style.setProperty('--p', (ct / dur * 100).toFixed(1) + '%');
  }
  function zeigeAktuell() {
    var s = aktuell; if (!s) return;
    if (dock.hidden) { dock.hidden = false; wurzel.classList.add('sp-dock-an'); }
    text(dockTitel, s.titel || s.name);
    text(jTitel, s.titel || s.name);
    text(jBadge, s.name); jBadge.hidden = !s.name;
    text(jMeta, s.meta); jKarte.hidden = !s.meta;
    setzeMedien();
    zeichne(); fortschritt(true);
  }
  function zeichne() {
    var an = istAn();
    spuren.forEach(function (s) {
      if (s.aus) return;
      var akt = s === aktuell;
      s.art.classList.toggle('sp-aktiv', akt);
      s.art.classList.toggle('sp-spielt', akt && an);
      setzeKnopf(s.knopf, akt && an, s.name || s.titel);
      s.knopf.classList.toggle('sp-laedt', akt && !!s.laedt);
    });
    var name = aktuell ? (aktuell.name || aktuell.titel) : (spielbar[0] ? spielbar[0].name || spielbar[0].titel : '');
    [playGross, playLeiste, dockK.play, jK.play].forEach(function (b) {
      setzeKnopf(b, an, name);
      b.classList.toggle('sp-laedt', !!(aktuell && aktuell.laedt));
      b.disabled = !spielbar.length;
    });
    if (aktuell) {
      mitPunkten(dockUnter, aktuell.laedt ? ['Lädt …'] : [aktuell.name, von]);
      var i = spielbar.indexOf(aktuell);
      [dockK, jK].forEach(function (k) { k.vorher.disabled = false; k.naechste.disabled = i >= spielbar.length - 1; });
    }
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = aktuell ? (an ? 'playing' : 'paused') : 'none'; } catch (e) { /* alt */ } }
  }

  var ziehAnteil = null, letzteSek = -1;
  function fortschritt(alles) {
    var s = aktuell; if (!s) return;
    var dur = dauerVon(s);
    var ct = ziehAnteil !== null && dur ? ziehAnteil * dur : (s.audio.currentTime || 0);
    var p = (dur ? Math.min(100, ct / dur * 100) : 0).toFixed(2) + '%';
    balkenListe.forEach(function (b) { b.style.setProperty('--p', p); });
    dockLinie.style.setProperty('--p', p);
    var sek = Math.floor(ct);
    if (!alles && sek === letzteSek) return;
    letzteSek = sek;
    text(dockJetzt, zeit(ct)); text(jJetzt, zeit(ct));
    text(dockGesamt, dur ? zeit(dur) : '–:––'); text(jRest, dur ? '-' + zeit(dur - ct) : '–:––');
    balkenListe.forEach(function (b) {
      b.setAttribute('aria-valuemax', String(Math.round(dur)));
      b.setAttribute('aria-valuenow', String(sek));
      b.setAttribute('aria-valuetext', zeit(ct) + ' von ' + zeit(dur));
    });
    dauerZeile(s);
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && dur && isFinite(s.audio.duration)) {
      try { navigator.mediaSession.setPositionState({ duration: s.audio.duration, playbackRate: s.audio.playbackRate || 1, position: Math.min(s.audio.currentTime, s.audio.duration) }); } catch (e) { /* egal */ }
    }
  }
  var schleife = 0;
  function lauf() { schleife = 0; fortschritt(); if (aktuell && !aktuell.audio.paused) schleife = requestAnimationFrame(lauf); }
  function startLauf() { if (!schleife) schleife = requestAnimationFrame(lauf); }

  /* Fortschrittsbalken: tippen, ziehen, Pfeiltasten */
  function balkenSteuern(b) {
    function anteil(ev) { var r = b.getBoundingClientRect(); return r.width ? Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) : 0; }
    b.addEventListener('pointerdown', function (ev) {
      if (!aktuell || !dauerVon(aktuell)) return;
      ev.preventDefault();
      try { b.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ }
      b.classList.add('sp-zieht'); ziehAnteil = anteil(ev); fortschritt(true);
    });
    b.addEventListener('pointermove', function (ev) {
      if (!b.classList.contains('sp-zieht')) return;
      ziehAnteil = anteil(ev); fortschritt(true);
    });
    function los() {
      if (!b.classList.contains('sp-zieht')) return;
      b.classList.remove('sp-zieht');
      var s = aktuell, dur = dauerVon(s);
      if (s && dur && s.audio.getAttribute('src')) s.audio.currentTime = Math.min(dur - .2, ziehAnteil * dur);
      ziehAnteil = null; fortschritt(true);
    }
    b.addEventListener('pointerup', los);
    b.addEventListener('pointercancel', los);
    b.addEventListener('lostpointercapture', los);
    b.addEventListener('keydown', function (ev) {
      var schritte = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -10, PageUp: 10 };
      if (ev.key in schritte) { ev.preventDefault(); springe(schritte[ev.key]); }
      else if (ev.key === 'Home' && aktuell) { ev.preventDefault(); aktuell.audio.currentTime = 0; fortschritt(true); }
      else if (ev.key === 'End' && aktuell) { ev.preventDefault(); springe(Infinity); }
    });
  }

  /* ---------- Großer Player auf und zu ---------- */
  var offen = false;
  function jetztAuf() {
    if (offen || !aktuell) return;
    offen = true;
    jetzt.classList.remove('sp-zu'); jetzt.hidden = false; jetzt.scrollTop = 0;
    main.inert = true; dock.inert = true;
    wurzel.style.overflow = 'hidden';
    try { history.pushState({ spJetzt: true }, ''); } catch (e) { /* egal */ }
    fortschritt(true);
    schliessen.focus();
  }
  function jetztZu(ausVerlauf) {
    if (!offen) return;
    offen = false;
    main.inert = false; dock.inert = false;
    wurzel.style.overflow = '';
    var fertig = function () { if (!offen) { jetzt.hidden = true; jetzt.classList.remove('sp-zu'); } };
    jetzt.classList.add('sp-zu');
    setTimeout(fertig, reduziert ? 0 : 260);
    dockOeffnen.focus();
    if (!ausVerlauf && history.state && history.state.spJetzt) history.back();
  }
  dockOeffnen.addEventListener('click', jetztAuf);
  schliessen.addEventListener('click', function () { jetztZu(false); });
  zurListe.addEventListener('click', function () {
    jetztZu(false);
    if (aktuell) setTimeout(function () { aktuell.art.scrollIntoView({ block: 'center', behavior: reduziert ? 'auto' : 'smooth' }); }, 300);
  });
  window.addEventListener('popstate', function () { if (offen) jetztZu(true); });

  d.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && offen) { jetztZu(false); return; }
    if ((ev.key === ' ' || ev.code === 'Space') && !ev.target.closest('button, a, input, textarea, select, summary, [role="slider"], [contenteditable]')) {
      if (!spielbar.length) return;
      ev.preventDefault();
      umschalten(aktuell || spielbar[0]);
    }
  });
  playGross.addEventListener('click', function () { umschalten(aktuell || spielbar[0]); });
  playLeiste.addEventListener('click', function () { umschalten(aktuell || spielbar[0]); });

  /* ---------- Sperrbildschirm und Kopfhörertasten ---------- */
  var coverBild = null, coverBildLaeuft = false;
  function setzeMedien() {
    if (!('mediaSession' in navigator) || !aktuell || typeof MediaMetadata === 'undefined') return;
    try {
      var md = { title: (aktuell.name ? aktuell.name + ': ' : '') + (aktuell.titel || ''), artist: von, album: titel };
      if (coverBild) md.artwork = [{ src: coverBild, sizes: '512x512', type: 'image/png' }];
      navigator.mediaSession.metadata = new MediaMetadata(md);
    } catch (e) { /* alt */ }
  }
  if ('mediaSession' in navigator) {
    [['play', function () { if (aktuell) abspielen(aktuell); }], ['pause', pausiere],
      ['seekbackward', function () { springe(-10); }], ['seekforward', function () { springe(10); }],
      ['previoustrack', vorher], ['nexttrack', naechste]].forEach(function (h) {
      try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) { /* nicht unterstützt */ }
    });
  }
  /* Cover als PNG für den Sperrbildschirm: Zeichnung mit aufgelösten Farben, Titel unten links */
  function umbrechen(g, t, breite) {
    var zeilen = [], z = '';
    t.split(/\s+/).forEach(function (w) {
      var probe = z ? z + ' ' + w : w;
      if (g.measureText(probe).width > breite && z) { zeilen.push(z); z = w; } else { z = probe; }
    });
    if (z) zeilen.push(z);
    return zeilen;
  }
  function coverBildErzeugen() {
    if (coverBild || coverBildLaeuft || !('mediaSession' in navigator) || !window.XMLSerializer) return;
    coverBildLaeuft = true;
    try {
      var N = 512, c = el('canvas'); c.width = c.height = N;
      var g = c.getContext('2d'); if (!g) return;
      g.fillStyle = farbe; g.fillRect(0, 0, N, N);
      var v = g.createLinearGradient(0, 0, 0, N);
      v.addColorStop(.45, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.3)');
      g.fillStyle = v; g.fillRect(0, 0, N, N);
      var fertig = function () {
        var gr = 52;
        g.fillStyle = '#fff';
        g.font = '800 ' + gr + 'px "Hanken Grotesk", Helvetica, Arial, sans-serif';
        var zeilen = umbrechen(g, titel, N * .84).slice(0, 3);
        var y = N * .92 - (zeilen.length - 1) * gr * 1.04;
        zeilen.forEach(function (z, i) { g.fillText(z, N * .08, y + i * gr * 1.04); });
        try { coverBild = c.toDataURL('image/png'); setzeMedien(); } catch (e) { /* ohne Bild */ }
      };
      var svg = coverGross.querySelector('svg');
      if (!svg) { fertig(); return; }
      var kopie = svg.cloneNode(true);
      var alt = svg.querySelectorAll('*'), neu = kopie.querySelectorAll('*');
      for (var i = 0; i < alt.length; i++) {
        var cs = getComputedStyle(alt[i]);
        var namen = Array.prototype.map.call(neu[i].attributes, function (at) { return at.name; });
        namen.forEach(function (n) {
          var wert = neu[i].getAttribute(n);
          if (wert && wert.indexOf('var(') >= 0) neu[i].setAttribute(n, cs.getPropertyValue(n) || '');
        });
      }
      var vb = svg.viewBox && svg.viewBox.baseVal;
      var vw = (vb && vb.width) || 150, vh = (vb && vb.height) || 122;
      kopie.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      kopie.setAttribute('width', String(vw)); kopie.setAttribute('height', String(vh));
      var img = new Image();
      img.onload = function () { var w = N * .66, h = w * vh / vw; g.drawImage(img, N - w - N * .07, N * .08, w, h); fertig(); };
      img.onerror = fertig;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(kopie));
    } catch (e) { /* ohne Bild */ }
  }

  /* ---------- Titelgröße am Rechner, Leiste oben, Cover beim Scrollen ---------- */
  var GROESSEN = ['sp-h96', 'sp-h72', 'sp-h56', 'sp-h48', 'sp-h40', 'sp-h32'];
  function titelAnpassen() {
    if (!h1) return;
    GROESSEN.forEach(function (k) { h1.classList.remove(k); });
    if (!window.matchMedia('(min-width: 768px)').matches) return;
    for (var i = 0; i < GROESSEN.length; i++) {
      h1.classList.add(GROESSEN[i]);
      var lh = parseFloat(getComputedStyle(h1).lineHeight) || 0;
      var zeilen = lh ? Math.round(h1.offsetHeight / lh) : 1;
      if (h1.scrollWidth <= h1.clientWidth + 1 && zeilen <= (i < 2 ? 1 : 2)) return;
      h1.classList.remove(GROESSEN[i]);
    }
    h1.classList.add('sp-h32');
  }
  var wartet = 0;
  window.addEventListener('resize', function () { clearTimeout(wartet); wartet = setTimeout(titelAnpassen, 120); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(titelAnpassen);

  if ('IntersectionObserver' in window && h1) {
    new IntersectionObserver(function (e) {
      var weg = !e[0].isIntersecting && e[0].boundingClientRect.top < 80;
      leiste.classList.toggle('sp-sichtbar', weg);
      leiste.setAttribute('aria-hidden', String(!weg));
    }, { rootMargin: '-72px 0px 0px 0px' }).observe(h1);
  }
  leiste.setAttribute('aria-hidden', 'true');

  var scrollWunsch = 0;
  function coverScroll() {
    scrollWunsch = 0;
    if (reduziert || window.innerWidth >= 768) { coverGross.style.transform = ''; coverGross.style.opacity = ''; return; }
    var t = Math.min(1, Math.max(0, window.scrollY / 280));
    coverGross.style.transform = 'scale(' + (1 - .16 * t).toFixed(3) + ')';
    coverGross.style.opacity = (1 - .7 * t).toFixed(3);
  }
  window.addEventListener('scroll', function () { if (!scrollWunsch) scrollWunsch = requestAnimationFrame(coverScroll); }, { passive: true });

  /* Dateien vorab holen: die erste sofort, die anderen, sobald sie in die Nähe kommen */
  if (spielbar[0]) holen(spielbar[0]);
  if ('IntersectionObserver' in window) {
    var vorab = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        vorab.unobserve(e.target);
        spielbar.forEach(function (s) { if (s.art === e.target) holen(s); });
      });
    }, { rootMargin: '300px 0px' });
    spielbar.forEach(function (s) { vorab.observe(s.art); });
  } else { spielbar.forEach(holen); }

  /* Abschnitts-Sprünge (lange Seiten): aktuellen Abschnitt markieren */
  var sprung = liste.querySelectorAll('.sprung a[href^="#"]');
  if (sprung.length && 'IntersectionObserver' in window) {
    var abschnittIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        sprung.forEach(function (a) { a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + e.target.id)); });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    liste.querySelectorAll('.abschnitt[id]').forEach(function (a) { abschnittIO.observe(a); });
  }

  zeichneTempo();
  zeichne();
  titelAnpassen();
  wurzel.classList.add('sp-an');

  /* Adresse mit #<id>: Folge vorwählen (Station), sonst nur dorthin scrollen */
  function zurMarke() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var ziel = d.getElementById(id);
    if (!ziel) return;
    var s = null;
    spielbar.forEach(function (x) { if (x.art === ziel || x.art.contains(ziel)) s = x; });
    if (s && s !== aktuell) { holen(s); waehle(s); }
    requestAnimationFrame(function () { ziel.scrollIntoView({ block: s ? 'center' : 'start' }); });
  }
  zurMarke();
  window.addEventListener('hashchange', zurMarke);
})();
