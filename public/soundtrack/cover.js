/* Eigene Cover für den „Soundtrack der Stunde“: abstrakte Flächen und Linien, je Song gleich.
   Keine Plattencover der Originale (die sind geschützt), nur eigene Muster in den Farben des Rückblicks. */
(function () {
  'use strict';
  var PAARE = [
    ['#1e1bd6', '#ff9ee8'], ['#ff5a1f', '#ffd35c'], ['#c8f53a', '#1e1bd6'], ['#ff3cac', '#3a005f'],
    ['#12c3a6', '#003e5c'], ['#ffd23f', '#ff3d00'], ['#7a2cff', '#c8f53a'], ['#1b1b1d', '#1ed760'],
    ['#f3727f', '#2a0a12'], ['#4fc9d2', '#0b2a40'], ['#e9d48a', '#5a49c9'], ['#9a97f7', '#1b1440'],
    ['#0f6e5c', '#ffd23f'], ['#2a1f6e', '#ff6a5c'], ['#ffb3f0', '#1e1bd6'], ['#3fbf62', '#0c2410'],
    ['#ff6a5c', '#fff3e0'], ['#1e3fd6', '#4fc9d2'], ['#5a49c9', '#f3d48b'], ['#d9ecec', '#e8475f']
  ];
  function zufall(saat) { var r = saat * 7919 + 13; return function () { r = (r * 9301 + 49297) % 233280; return r / 233280; }; }
  function welle(cx, cy, rad, z, phase) {
    var p = [], i;
    for (i = 0; i < 36; i++) {
      var a = i / 36 * Math.PI * 2, w = 1 + .14 * Math.sin(3 * a + phase) + .06 * Math.sin(5 * a - phase * 1.3);
      p.push([cx + Math.cos(a) * rad * w, cy + Math.sin(a) * rad * w]);
    }
    var d = 'M' + p[0][0].toFixed(1) + ',' + p[0][1].toFixed(1);
    for (i = 1; i <= p.length; i++) {
      var q = p[i % p.length], v = p[i - 1];
      d += 'Q' + v[0].toFixed(1) + ',' + v[1].toFixed(1) + ' ' + ((v[0] + q[0]) / 2).toFixed(1) + ',' + ((v[1] + q[1]) / 2).toFixed(1);
    }
    return d + 'Z';
  }
  function songCover(i) {
    var paar = PAARE[i % PAARE.length], bg = paar[0], fg = paar[1], z = zufall(i + 3), innen = '', k;
    var art = i % 6;
    if (art === 0) { /* Ringe */
      var cx = 30 + z() * 40, cy = 30 + z() * 40;
      for (k = 1; k <= 7; k++) innen += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (k * 9) + '" fill="none" stroke="' + fg + '" stroke-width="3.2"/>';
    } else if (art === 1) { /* Höhenlinien */
      var hx = 40 + z() * 30, hy = 35 + z() * 30, ph = z() * 6;
      for (k = 1; k <= 8; k++) innen += '<path d="' + welle(hx, hy, k * 8, z, ph + k * .3) + '" fill="none" stroke="' + fg + '" stroke-width="2.4"/>';
    } else if (art === 2) { /* Streifen */
      var winkel = Math.round(z() * 4) * 22.5;
      innen += '<g transform="rotate(' + winkel + ' 50 50)">';
      for (k = -60; k < 160; k += 14) innen += '<rect x="-60" y="' + k + '" width="220" height="7" fill="' + fg + '"/>';
      innen += '</g>';
    } else if (art === 3) { /* Sonne und Mond */
      innen += '<circle cx="' + (34 + z() * 20).toFixed(1) + '" cy="' + (38 + z() * 16).toFixed(1) + '" r="30" fill="' + fg + '"/>' +
        '<circle cx="' + (64 + z() * 14).toFixed(1) + '" cy="' + (66 + z() * 10).toFixed(1) + '" r="14" fill="none" stroke="' + fg + '" stroke-width="4"/>';
    } else if (art === 4) { /* Punkte */
      for (var x = 12; x < 100; x += 16) for (var y = 12; y < 100; y += 16) {
        var r = 2 + z() * 4.5;
        innen += '<circle cx="' + x + '" cy="' + y + '" r="' + r.toFixed(1) + '" fill="' + fg + '"/>';
      }
    } else { /* Halbkreise */
      for (k = 0; k < 4; k++) innen += '<path d="M0,' + (100 - k * 22) + ' A50,50 0 0 1 100,' + (100 - k * 22) + '" fill="none" stroke="' + fg + '" stroke-width="6"/>';
    }
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="100" fill="' + bg + '"/>' + innen + '</svg>';
  }
  /* Playlist-Cover wie üblich aus den ersten vier Songs */
  function mosaik(liste) {
    var teile = (liste || [0, 1, 2, 3]).slice(0, 4);
    return '<div class="mosaik">' + teile.map(function (i) { return '<span>' + songCover(i) + '</span>'; }).join('') + '</div>';
  }
  window.SoundtrackCover = { song: songCover, mosaik: mosaik };
})();
