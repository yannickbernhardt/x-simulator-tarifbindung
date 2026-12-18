/* Bild-Detektiv: selbst gezeichnete Szenen, 1000 × 625 Einheiten. Beamer und Handys zeichnen dieselbe Szene,
   die Zielfelder stehen in quiz.ts (Runde „detektiv-p“). Nur eigene Zeichnungen, keine fremden Bilder. */
(function () {
  'use strict';
  function streifen(x0, x1, schritt, breite, y, h, farbe) {
    var s = '';
    for (var x = x0; x < x1; x += schritt) s += '<rect x="' + x + '" y="' + y + '" width="' + breite + '" height="' + h + '" fill="' + farbe + '"/>';
    return s;
  }
  function falten(x0, x1, y0, y1, n, farbe, hell) {
    // Vorhang: senkrechte Falten aus abwechselnd helleren und dunkleren Bahnen
    var s = '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" fill="' + farbe + '"/>', w = (x1 - x0) / n;
    for (var i = 0; i < n; i += 2) s += '<rect x="' + (x0 + i * w).toFixed(1) + '" y="' + y0 + '" width="' + (w * 0.55).toFixed(1) + '" height="' + (y1 - y0) + '" fill="' + hell + '"/>';
    return s;
  }

  /* 1) Zimmer im Seniorenheim: Die Teppichecke vorne rechts steht hoch */
  var zimmer =
    '<rect width="1000" height="424" fill="#F2E3CC"/>' + streifen(10, 1000, 64, 22, 0, 410, '#ECD9BD') +
    '<rect y="404" width="1000" height="20" fill="#D8BF9B"/>' +
    '<rect y="424" width="1000" height="201" fill="#C8935E"/>' +
    '<g stroke="#B27E4D" stroke-width="3"><line x1="0" y1="472" x2="1000" y2="472"/><line x1="0" y1="524" x2="1000" y2="524"/><line x1="0" y1="580" x2="1000" y2="580"/>' +
    '<line x1="210" y1="424" x2="210" y2="472"/><line x1="560" y1="424" x2="560" y2="472"/><line x1="880" y1="424" x2="880" y2="472"/><line x1="90" y1="472" x2="90" y2="524"/>' +
    '<line x1="420" y1="472" x2="420" y2="524"/><line x1="760" y1="472" x2="760" y2="524"/><line x1="250" y1="524" x2="250" y2="580"/><line x1="610" y1="524" x2="610" y2="580"/>' +
    '<line x1="940" y1="524" x2="940" y2="580"/><line x1="140" y1="580" x2="140" y2="625"/><line x1="480" y1="580" x2="480" y2="625"/><line x1="830" y1="580" x2="830" y2="625"/></g>' +
    // Fenster mit Vorhängen
    '<rect x="96" y="70" width="232" height="226" fill="#CFE6F5" stroke="#FFFFFF" stroke-width="12"/>' +
    '<path d="M96 210 Q170 170 240 200 T328 190 V296 H96Z" fill="#B7DDB0"/><circle cx="270" cy="118" r="22" fill="#FFE08A"/>' +
    '<line x1="212" y1="70" x2="212" y2="296" stroke="#FFFFFF" stroke-width="10"/><line x1="96" y1="183" x2="328" y2="183" stroke="#FFFFFF" stroke-width="10"/>' +
    '<rect x="70" y="52" width="284" height="10" rx="5" fill="#8C5A36"/>' +
    falten(58, 112, 58, 318, 6, '#7E9CC7', '#94AFD3') + falten(312, 366, 58, 318, 6, '#7E9CC7', '#94AFD3') +
    '<rect x="84" y="296" width="256" height="14" rx="4" fill="#E9D8BE"/>' +
    // Bild und Uhr an der Wand
    '<rect x="460" y="104" width="136" height="100" fill="#9C6B3F"/><rect x="472" y="116" width="112" height="76" fill="#F9E3BB"/>' +
    '<path d="M472 192 L510 150 L540 174 L560 158 L584 182 V192Z" fill="#8DB48E"/><circle cx="560" cy="134" r="10" fill="#F2B84B"/>' +
    '<circle cx="770" cy="132" r="40" fill="#FFFFFF" stroke="#6B4A2E" stroke-width="8"/>' +
    '<line x1="770" y1="132" x2="770" y2="106" stroke="#2E2A26" stroke-width="5" stroke-linecap="round"/><line x1="770" y1="132" x2="790" y2="142" stroke="#2E2A26" stroke-width="5" stroke-linecap="round"/>' +
    // Sessel links
    '<rect x="66" y="330" width="176" height="92" rx="22" fill="#5E8C6A"/><rect x="58" y="380" width="40" height="88" rx="14" fill="#4E7A59"/>' +
    '<rect x="210" y="380" width="40" height="88" rx="14" fill="#4E7A59"/><rect x="92" y="398" width="124" height="48" rx="14" fill="#6E9C7A"/>' +
    '<rect x="78" y="462" width="12" height="26" fill="#6B4A2E"/><rect x="220" y="462" width="12" height="26" fill="#6B4A2E"/>' +
    // Rollator, ordentlich an der Wand geparkt
    '<g stroke="#4A4F57" stroke-width="8" fill="none" stroke-linecap="round"><path d="M282 352 L298 486"/><path d="M342 352 L356 486"/><path d="M282 352 H342"/><path d="M290 420 H350"/></g>' +
    '<rect x="270" y="340" width="26" height="14" rx="6" fill="#E05A47"/><rect x="330" y="340" width="26" height="14" rx="6" fill="#E05A47"/>' +
    '<circle cx="298" cy="488" r="15" fill="#2E3238"/><circle cx="356" cy="488" r="15" fill="#2E3238"/>' +
    // Nachttisch mit Lampe und Pflanze
    '<rect x="546" y="364" width="78" height="108" rx="6" fill="#A8764A"/><line x1="556" y1="410" x2="614" y2="410" stroke="#8C5E36" stroke-width="4"/>' +
    '<circle cx="585" cy="388" r="5" fill="#6B4A2E"/><circle cx="585" cy="436" r="5" fill="#6B4A2E"/>' +
    '<rect x="566" y="338" width="20" height="26" fill="#E9C46A"/><path d="M552 340 L600 340 L590 300 L562 300Z" fill="#F6E3A6"/>' +
    '<rect x="598" y="342" width="22" height="22" rx="4" fill="#C96B4B"/><path d="M609 342 C600 322 602 312 609 300 C616 312 618 322 609 342Z" fill="#5E9C5E"/>' +
    // Bett rechts
    '<rect x="642" y="262" width="40" height="214" rx="8" fill="#8C5A36"/><rect x="942" y="320" width="26" height="156" rx="8" fill="#8C5A36"/>' +
    '<rect x="660" y="380" width="300" height="66" fill="#9C6B3F"/><rect x="664" y="356" width="292" height="36" rx="10" fill="#FFFFFF"/>' +
    '<path d="M720 350 H950 V412 H720Z" fill="#7FA7C9"/><path d="M720 350 H760 V412 H720Z" fill="#9CBEDB"/>' +
    '<rect x="684" y="334" width="80" height="36" rx="16" fill="#F5F7FA" stroke="#DDE3EA" stroke-width="3"/>' +
    '<rect x="668" y="446" width="16" height="30" fill="#6B4A2E"/><rect x="936" y="446" width="16" height="30" fill="#6B4A2E"/>' +
    // Teppich in der Mitte, die vordere rechte Ecke ist hochgeklappt
    '<ellipse cx="495" cy="592" rx="225" ry="14" fill="#9B6D43" opacity=".35"/>' +
    '<path d="M340 488 H640 L682 540 L640 582 H300Z" fill="#8E6BBF"/>' +
    '<path d="M356 498 H630 L664 540 L632 570 H322Z" fill="none" stroke="#B79BE0" stroke-width="6"/>' +
    '<path d="M410 520 H590 M396 546 H596" stroke="#B79BE0" stroke-width="5" stroke-dasharray="14 10"/>' +
    '<path d="M682 540 L640 582 L708 598Z" fill="#6E4A2C" opacity=".45"/>' +
    '<path d="M682 540 L640 582 Q646 528 664 496Z" fill="#E9DCC2" stroke="#8E6BBF" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M672 520 L650 556 M662 512 L646 540" stroke="#CDBB98" stroke-width="3" stroke-linecap="round"/>' +
    '<g stroke="#D8C6F0" stroke-width="3" stroke-linecap="round"><line x1="310" y1="584" x2="304" y2="596"/><line x1="350" y1="584" x2="346" y2="596"/><line x1="390" y1="584" x2="388" y2="596"/>' +
    '<line x1="430" y1="584" x2="430" y2="596"/><line x1="470" y1="584" x2="470" y2="596"/><line x1="510" y1="584" x2="511" y2="596"/><line x1="550" y1="584" x2="552" y2="596"/>' +
    '<line x1="590" y1="584" x2="594" y2="596"/><line x1="628" y1="584" x2="632" y2="596"/></g>';

  /* 2) Advent: Eine brennende Kerze steht auf der Fensterbank direkt am Vorhang (die Kerzen am Kranz brennen nicht) */
  var advent =
    '<rect width="1000" height="440" fill="#F4E7D7"/>' + streifen(30, 1000, 70, 26, 0, 430, '#EFDDC8') +
    '<rect y="430" width="1000" height="195" fill="#B5835A"/>' +
    '<g stroke="#A06F48" stroke-width="3"><line x1="0" y1="490" x2="1000" y2="490"/><line x1="0" y1="556" x2="1000" y2="556"/>' +
    '<line x1="300" y1="430" x2="300" y2="490"/><line x1="720" y1="430" x2="720" y2="490"/><line x1="140" y1="490" x2="140" y2="556"/><line x1="520" y1="490" x2="520" y2="556"/>' +
    '<line x1="880" y1="490" x2="880" y2="556"/><line x1="330" y1="556" x2="330" y2="625"/><line x1="700" y1="556" x2="700" y2="625"/></g>' +
    // Fenster bei Nacht
    '<rect x="96" y="64" width="232" height="250" fill="#2E3E66" stroke="#FFFFFF" stroke-width="12"/>' +
    '<circle cx="268" cy="120" r="24" fill="#F6EFC9"/><circle cx="278" cy="112" r="22" fill="#2E3E66"/>' +
    '<g fill="#FFFFFF"><circle cx="140" cy="110" r="4"/><circle cx="190" cy="160" r="3"/><circle cx="150" cy="230" r="4"/><circle cx="240" cy="250" r="3"/><circle cx="296" cy="200" r="4"/><circle cx="200" cy="96" r="3"/></g>' +
    '<line x1="212" y1="64" x2="212" y2="314" stroke="#FFFFFF" stroke-width="10"/>' +
    '<rect x="60" y="46" width="320" height="10" rx="5" fill="#7A4A2C"/>' +
    // Fensterbank mit Kerze, rechts hängt der Vorhang bis fast an die Flamme
    '<rect x="70" y="314" width="290" height="16" rx="4" fill="#E8D8C0"/>' +
    '<rect x="278" y="262" width="24" height="52" rx="3" fill="#FFF3D6" stroke="#E6D3AE" stroke-width="2"/>' +
    '<ellipse cx="290" cy="256" rx="7" ry="3" fill="#E6D3AE"/><line x1="290" y1="256" x2="290" y2="248" stroke="#3A2A20" stroke-width="2"/>' +
    '<defs><radialGradient id="kerzenschein"><stop offset="0" stop-color="#FFE3A0" stop-opacity=".9"/><stop offset=".45" stop-color="#FFC75A" stop-opacity=".35"/>' +
    '<stop offset="1" stop-color="#FFC75A" stop-opacity="0"/></radialGradient></defs><circle cx="290" cy="232" r="58" fill="url(#kerzenschein)"/>' +
    '<path d="M290 214 C300 228 300 240 290 248 C280 240 280 228 290 214Z" fill="#FFA62B"/><path d="M290 226 C295 233 295 240 290 245 C285 240 285 233 290 226Z" fill="#FFE27A"/>' +
    falten(36, 104, 52, 420, 6, '#B8432F', '#CC5A45') + falten(304, 372, 52, 420, 6, '#B8432F', '#CC5A45') +
    // Papierstern an der Wand
    '<path d="M790 118 L806 154 L846 156 L815 180 L826 218 L790 196 L754 218 L765 180 L734 156 L774 154Z" fill="#F2C14E" stroke="#D9A43A" stroke-width="3"/>' +
    '<line x1="790" y1="40" x2="790" y2="118" stroke="#8C6A4A" stroke-width="2"/>' +
    // Tisch mit Adventskranz (Kerzen aus)
    '<rect x="530" y="396" width="380" height="20" rx="6" fill="#8C5A36"/><rect x="556" y="416" width="18" height="140" fill="#7A4A2C"/><rect x="866" y="416" width="18" height="140" fill="#7A4A2C"/>' +
    '<ellipse cx="720" cy="392" rx="128" ry="12" fill="#E9E2D6"/>' +
    '<ellipse cx="720" cy="378" rx="112" ry="26" fill="#2F6B45"/><ellipse cx="720" cy="374" rx="80" ry="14" fill="#E9E2D6"/>' +
    '<g fill="#245A39"><circle cx="630" cy="380" r="10"/><circle cx="668" cy="396" r="10"/><circle cx="720" cy="400" r="10"/><circle cx="772" cy="396" r="10"/><circle cx="810" cy="380" r="10"/><circle cx="798" cy="362" r="9"/><circle cx="642" cy="362" r="9"/></g>' +
    '<g fill="#C8382E"><circle cx="650" cy="390" r="6"/><circle cx="742" cy="398" r="6"/><circle cx="806" cy="372" r="6"/><circle cx="690" cy="356" r="5"/></g>' +
    '<g fill="#C8382E"><rect x="648" y="318" width="20" height="50" rx="3"/><rect x="694" y="310" width="20" height="56" rx="3"/><rect x="740" y="314" width="20" height="54" rx="3"/><rect x="784" y="320" width="20" height="48" rx="3"/></g>' +
    '<g stroke="#3A2A20" stroke-width="2"><line x1="658" y1="318" x2="658" y2="310"/><line x1="704" y1="310" x2="704" y2="302"/><line x1="750" y1="314" x2="750" y2="306"/><line x1="794" y1="320" x2="794" y2="312"/></g>' +
    // Geschenk am Boden
    '<rect x="900" y="500" width="76" height="62" rx="4" fill="#3E7CB1"/><rect x="932" y="500" width="12" height="62" fill="#F2C14E"/><rect x="900" y="524" width="76" height="12" fill="#F2C14E"/>' +
    '<path d="M938 500 C920 480 906 492 938 500 C970 492 956 480 938 500Z" fill="none" stroke="#F2C14E" stroke-width="5"/>';

  /* 3) SMS: angeblich vom Paketdienst, mit fremdem Link */
  var sms =
    '<rect width="1000" height="625" fill="#EEF1F5"/>' +
    '<rect width="1000" height="96" fill="#FFFFFF"/><line x1="0" y1="96" x2="1000" y2="96" stroke="#D9DEE6" stroke-width="3"/>' +
    '<path d="M46 30 L28 48 L46 66" fill="none" stroke="#1D63ED" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="104" cy="48" r="30" fill="#7A8CA8"/><text x="104" y="59" text-anchor="middle" font-size="30" font-weight="700" fill="#FFFFFF">P</text>' +
    '<text x="152" y="44" font-size="32" font-weight="700" fill="#1F2937">Paket-Info</text><text x="152" y="76" font-size="22" fill="#6B7280">Textnachricht</text>' +
    '<rect x="440" y="120" width="120" height="38" rx="19" fill="#DDE3EA"/><text x="500" y="146" text-anchor="middle" font-size="22" fill="#4B5563">Heute</text>' +
    '<path d="M70 196 Q70 176 98 176 H840 Q868 176 868 204 V470 Q868 498 840 498 H112 L76 520 L88 486 Q70 480 70 460Z" fill="#FFFFFF"/>' +
    '<g font-size="33" fill="#1F2937"><text x="104" y="238">Ihr Paket konnte heute nicht zugestellt</text><text x="104" y="284">werden. Bitte bestätigen Sie Ihre</text>' +
    '<text x="104" y="330">Adresse innerhalb von 24 Stunden:</text></g>' +
    '<text x="104" y="398" font-size="33" fill="#1D63ED">paket-zustellung24.top/x7Kq</text><line x1="104" y1="406" x2="548" y2="406" stroke="#1D63ED" stroke-width="3"/>' +
    '<text x="836" y="476" text-anchor="end" font-size="22" fill="#9CA3AF">14:32</text>' +
    '<rect x="40" y="548" width="830" height="60" rx="30" fill="#FFFFFF" stroke="#D9DEE6" stroke-width="3"/><text x="80" y="587" font-size="24" fill="#9CA3AF">Textnachricht</text>' +
    '<circle cx="930" cy="578" r="32" fill="#1D63ED"/><path d="M916 578 H944 M932 566 L944 578 L932 590" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';

  /* 4) Dienstplan: Lena hat Dienstag Spätdienst bis 22 Uhr und Mittwoch Frühdienst ab 6 Uhr */
  var plan = [['Lena', 'FSFF-'], ['Tom', 'SS-FF'], ['Aylin', 'FFSS-'], ['Jonas', '-SS-S']];
  var tage = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
  var tabelle = '<rect x="40" y="130" width="920" height="50" rx="6" fill="#2F4858"/><text x="76" y="164" font-size="26" font-weight="700" fill="#FFFFFF">Name</text>' +
    tage.map(function (t, i) { return '<text x="' + (330 + i * 140) + '" y="164" text-anchor="middle" font-size="26" font-weight="700" fill="#FFFFFF">' + t + '</text>'; }).join('');
  plan.forEach(function (z, r) {
    var y = 180 + r * 80;
    tabelle += '<rect x="40" y="' + y + '" width="920" height="80" fill="' + (r % 2 ? '#FFFFFF' : '#F5F1EA') + '"/>' +
      '<text x="76" y="' + (y + 50) + '" font-size="30" font-weight="700" fill="#1F2937">' + z[0] + '</text>';
    z[1].split('').forEach(function (c, i) {
      var cx = 330 + i * 140, cy = y + 40;
      if (c === '-') tabelle += '<text x="' + cx + '" y="' + (cy + 11) + '" text-anchor="middle" font-size="32" fill="#9CA3AF">–</text>';
      else tabelle += '<rect x="' + (cx - 45) + '" y="' + (cy - 23) + '" width="90" height="46" rx="12" fill="' + (c === 'F' ? '#FFE8A3' : '#B9DCF2') + '"/>' +
        '<text x="' + cx + '" y="' + (cy + 11) + '" text-anchor="middle" font-size="30" font-weight="700" fill="#1F2937">' + c + '</text>';
    });
  });
  var dienstplan =
    '<rect width="1000" height="625" fill="#DCE3EA"/><rect x="24" y="14" width="952" height="600" rx="14" fill="#FFFFFF"/>' +
    '<text x="60" y="72" font-size="38" font-weight="800" fill="#1F2937">Dienstplan Wohnbereich 2</text>' +
    '<text x="60" y="108" font-size="24" fill="#6B7280">Montag bis Freitag</text>' + tabelle +
    '<line x1="40" y1="500" x2="960" y2="500" stroke="#D9DEE6" stroke-width="3"/>' +
    '<rect x="60" y="530" width="56" height="40" rx="10" fill="#FFE8A3"/><text x="88" y="559" text-anchor="middle" font-size="24" font-weight="700" fill="#1F2937">F</text>' +
    '<text x="128" y="559" font-size="24" fill="#374151">Frühdienst, 6 bis 14 Uhr</text>' +
    '<rect x="470" y="530" width="56" height="40" rx="10" fill="#B9DCF2"/><text x="498" y="559" text-anchor="middle" font-size="24" font-weight="700" fill="#1F2937">S</text>' +
    '<text x="538" y="559" font-size="24" fill="#374151">Spätdienst, 14 bis 22 Uhr</text>' +
    '<text x="866" y="561" font-size="30" fill="#9CA3AF">–</text><text x="890" y="559" font-size="24" fill="#374151">frei</text>';

  window.QUIZ_SZENEN = { zimmer: zimmer, advent: advent, sms: sms, dienstplan: dienstplan };
})();
