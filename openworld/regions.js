/* Kingdoms Open World – der Kontinent.
   Eine feste Karte für alle: zwölf Regionen in einem Raster von 4 × 3, jede so groß wie früher eine ganze Welt.
   Jede Region hat eigene Landschaft, eigene Orte, eigene Gegner, eigenes Wetter und eine Gefahrenstufe.
   Über Grenzwege an den Rändern reist man in die Nachbarregion. Alle Werte sind fest: Jeder Spieler bekommt
   dieselbe Welt. Koordinaten der Orte beziehen sich auf die Grundvorlage (siehe worldgen.js), die je Region
   gespiegelt werden kann. */
(function (OW) {
  'use strict';

  const COLS = 4, ROWS = 3, SIZE = 320;
  // Wetter: Anteile je Wetterart
  const WX = {
    mild: { clear: 5, cloudy: 2.5, rain: 2, storm: 0.6, fog: 0.8 },
    coast: { clear: 5, cloudy: 2, rain: 1.6, storm: 1, fog: 1.2 },
    swamp: { clear: 1.5, cloudy: 2, rain: 2.2, storm: 0.8, fog: 4.5 },
    forest: { clear: 3.5, cloudy: 2.5, rain: 2.4, storm: 0.7, fog: 1.6 },
    desert: { clear: 9, cloudy: 1.2, rain: 0.2, storm: 0.25, fog: 0 },
    snow: { clear: 3, cloudy: 2, snow: 4, fog: 1.2, storm: 0 },
    peaks: { clear: 3, cloudy: 3, snow: 2.5, fog: 1.6, storm: 0.8 },
    ash: { clear: 2.5, cloudy: 3, rain: 1.4, storm: 1.6, fog: 2 },
  };

  // col/row: Lage im Raster (row 0 = Norden). lvl: Gefahrenstufe (Gegner, Beute).
  // feats: was es gibt. at: verschobene Orte der Vorlage. extra: Dinge, die nur diese Region hat.
  const REGIONS = [
    // ---------- Norden ----------
    { id: 'frostmark', name: 'Frostmark', col: 0, row: 0, biome: 'snow', lvl: 3, seed: 7101, icon: '❄️', color: '#cfe0ec', wx: 'snow',
      scale: 'town', vname: 'Nordheim', cname: 'Frostburg', flip: false, mount: 1.15, forest: 0.9,
      feats: { castle: true, mine: true, lake: true, falls: true, farms: false, stones: true, ruin: true, giant: false, lookout: true, hermit: true, lair: 'wolves' },
      camps: 1, lairs: { goblin: 0, wolf: 3, troll: 2 },
      desc: 'Verschneite Täler, eine Stadt aus dunklem Holz und die Frostburg über dem Eissee. Wölfe jagen in Rudeln.' },
    { id: 'eisenzinnen', name: 'Eisenzinnen', col: 1, row: 0, biome: 'mountain', lvl: 4, seed: 7102, icon: '⛏️', color: '#9aa0a6', wx: 'peaks',
      scale: 'hamlet', vname: 'Erzhausen', cname: 'Bergfeste Eisenwacht', flip: true, mount: 1.45, forest: 0.6,
      at: { C: [232, 150] },
      feats: { castle: true, mine: true, lake: false, falls: true, farms: false, stones: false, ruin: true, giant: false, lookout: true, hermit: false, lair: 'trolls' },
      camps: 1, lairs: { goblin: 2, wolf: 0, troll: 3 },
      extra: { mines: [[42, 232, 'Tiefe Grube'], [200, 74, 'Kristallhöhle']] },
      desc: 'Hohe Gipfel, alte Minen voller Erz und Kristall, eine Bergfeste auf dem Felsen. Hier hausen Trolle.' },
    { id: 'drachenkamm', name: 'Drachenkamm', col: 2, row: 0, biome: 'mountain', lvl: 5, seed: 7103, icon: '🐉', color: '#8a6a5a', wx: 'ash', ash: true,
      scale: 'hamlet', vname: 'Drachenwacht', cname: null, flip: false, mount: 1.6, forest: 0.35,
      feats: { castle: false, mine: true, lake: false, falls: false, farms: false, stones: true, ruin: true, giant: false, lookout: true, hermit: true, lair: 'dragon' },
      camps: 1, lairs: { goblin: 1, wolf: 1, troll: 2 },
      desc: 'Verbrannte Hänge unter rußigem Himmel. Ganz oben schläft ein Drache auf seinem Hort.' },
    { id: 'weisstann', name: 'Weißtannwald', col: 3, row: 0, biome: 'snow', lvl: 5, seed: 7104, icon: '🌲', color: '#b8d0c8', wx: 'snow',
      scale: 'hamlet', vname: 'Tannweiler', cname: null, flip: true, mount: 0.8, forest: 1.45,
      feats: { castle: false, mine: false, lake: true, falls: true, farms: false, stones: true, ruin: true, giant: true, lookout: true, hermit: true, lair: 'wolves' },
      camps: 3, lairs: { goblin: 1, wolf: 3, troll: 1 },
      desc: 'Ein endloser, verschneiter Nadelwald. Räuber verstecken sich zwischen den Stämmen, Leitwölfe heulen nachts.' },
    // ---------- Mitte ----------
    { id: 'dunkelwald', name: 'Dunkelwald', col: 0, row: 1, biome: 'forest', lvl: 3, seed: 7201, icon: '🌳', color: '#3f6a3a', wx: 'forest',
      scale: 'hamlet', vname: 'Hirschfurt', cname: null, flip: false, mount: 0.75, forest: 1.5, wonder: 'tree',
      feats: { castle: false, mine: false, lake: true, falls: true, farms: false, stones: true, ruin: true, giant: true, lookout: true, hermit: true, lair: null },
      camps: 4, lairs: { goblin: 4, wolf: 2, troll: 0 },
      extra: { hamlets: [{ c: [236, 120], name: 'Ruine von Eichenhall', n: 6, ruined: true }] },
      desc: 'Uralte Bäume, der Weltenbaum, versteckte Räuberlager und Goblinhorden. Wer sich verirrt, findet Schätze – oder Ärger.' },
    { id: 'kronland', name: 'Kronland', col: 1, row: 1, biome: 'plain', lvl: 2, seed: 7202, icon: '👑', color: '#c9b46a', wx: 'mild',
      scale: 'capital', vname: 'Kronstadt', cname: 'Königsburg', flip: false, mount: 0.95, forest: 0.8, walls: true,
      feats: { castle: true, mine: true, lake: true, falls: true, farms: true, stones: false, ruin: true, giant: false, lookout: true, hermit: true, lair: null },
      camps: 2, lairs: { goblin: 1, wolf: 1, troll: 1 },
      desc: 'Das Herz des Kontinents: die ummauerte Kronstadt mit Markt und Königsburg, Felder und eine alte Mine.' },
    { id: 'grenzmark', name: 'Grenzmark', col: 2, row: 1, biome: 'forest', lvl: 3, seed: 7203, icon: '⚔️', color: '#6a8a4a', wx: 'forest',
      scale: 'village', vname: 'Grenzbrück', cname: null, flip: false, mount: 0.45, forest: 0.85,
      feats: { castle: false, mine: false, lake: true, falls: false, farms: true, stones: true, ruin: true, giant: false, lookout: false, hermit: true, lair: null },
      camps: 2, lairs: { goblin: 2, wolf: 1, troll: 0 },
      kingdoms: [
        { c: [44, 112], dir: 1, name: 'Valdoria', ruler: 'Leopold', female: false, color: '#2f6fb5', style: 'hoch' },
        { c: [276, 106], dir: 3, name: 'Rabenstein', ruler: 'Kunigunde', female: true, color: '#7b3fa0', style: 'wald' },
      ],
      desc: 'Zwischen zwei stolzen Königreichen: Valdoria im Westen, Rabenstein im Osten. Händler, Söldner und Spannungen.' },
    { id: 'aschelande', name: 'Aschelande', col: 3, row: 1, biome: 'ash', lvl: 4, seed: 7204, icon: '💀', color: '#7a7068', wx: 'ash', ash: true,
      scale: 'hamlet', vname: 'Letzte Wacht', cname: null, flip: true, mount: 0.8, forest: 0.5, wonder: 'stones',
      feats: { castle: false, mine: true, lake: false, falls: false, farms: false, stones: true, ruin: true, giant: false, lookout: true, hermit: true, lair: null },
      camps: 2, lairs: { goblin: 0, wolf: 2, troll: 1 },
      extra: { hamlets: [{ c: [248, 246], name: 'Graufurt (verlassen)', n: 8, ruined: true }, { c: [214, 150], name: 'Verfallener Weiler', n: 4, ruined: true }] },
      desc: 'Verlassene Dörfer, verdorrte Bäume und Nebel. Nachts steigen die Toten aus den Ruinen.' },
    // ---------- Süden ----------
    { id: 'nebelsumpf', name: 'Nebelsumpf', col: 0, row: 2, biome: 'swamp', lvl: 2, seed: 7301, icon: '🐸', color: '#5a6a40', wx: 'swamp',
      scale: 'hamlet', vname: 'Moorbrück', cname: null, flip: true, mount: 0.12, forest: 1.0,
      feats: { castle: false, mine: false, lake: true, falls: false, farms: false, stones: true, ruin: true, giant: true, lookout: false, hermit: true, lair: 'trolls' },
      camps: 2, lairs: { goblin: 3, wolf: 0, troll: 1 },
      desc: 'Moor, Nebel und schwarzes Wasser. Im Schilf lauern Goblins, und tief im Sumpf haust ein Moortroll.' },
    { id: 'goldfelder', name: 'Goldfelder', col: 1, row: 2, biome: 'plain', lvl: 1, seed: 7302, icon: '🌾', color: '#d8c060', wx: 'mild', start: true,
      scale: 'village', vname: 'Lindenau', cname: 'Burg Falkenstein', flip: false, mount: 0.6, forest: 0.9,
      feats: { castle: true, mine: true, lake: true, falls: true, farms: true, stones: true, ruin: true, giant: true, lookout: true, hermit: true, lair: 'wolves' },
      camps: 2, lairs: { goblin: 2, wolf: 1, troll: 1 },
      extra: { hamlets: [{ c: [62, 292], name: 'Mühlbach', n: 4 }] },
      desc: 'Weite Felder, Windmühlen und das Dorf Lindenau. Hier beginnt Eure Reise.' },
    { id: 'kueste', name: 'Sonnenküste', col: 2, row: 2, biome: 'plain', lvl: 2, seed: 7303, icon: '⚓', color: '#6ab0c8', wx: 'coast', coast: true,
      scale: 'town', vname: 'Möwenhafen', cname: 'Seewacht', flip: true, mount: 0.5, forest: 0.6, wonder: 'lighthouse',
      feats: { castle: true, mine: true, lake: true, falls: true, farms: true, stones: false, ruin: true, giant: false, lookout: true, hermit: true, lair: null },
      camps: 2, lairs: { goblin: 1, wolf: 1, troll: 1 },
      desc: 'Weiße Strände, ein Leuchtturm und die Hafenstadt Möwenhafen. Auf den Straßen ziehen Söldner.' },
    { id: 'gluthwueste', name: 'Glutwüste', col: 3, row: 2, biome: 'desert', lvl: 3, seed: 7304, icon: '🏜️', color: '#e0c080', wx: 'desert',
      scale: 'town', vname: 'Sandheim', cname: 'Sonnenfeste', flip: false, mount: 0.75, forest: 0.5, wonder: 'pyramids',
      feats: { castle: true, mine: true, lake: true, falls: false, farms: false, stones: true, ruin: true, giant: false, lookout: true, hermit: true, lair: null },
      camps: 3, lairs: { goblin: 0, wolf: 0, troll: 1 },
      desc: 'Sand, Hitze und eine Oase. In der Pyramide soll eine Schatzkammer liegen – bewacht von Untoten.' },
  ];

  const byId = {}; for (const r of REGIONS) byId[r.id] = r;
  const at = (c, r) => REGIONS.find(x => x.col === c && x.row === r) || null;
  // Grenzübergänge: auf beiden Seiten an derselben Stelle (Weg führt hinüber)
  const EXIT_Z = [196, 200, 204];          // senkrechte Grenzen, je Zeile
  const EXIT_X = [156, 164, 158, 162];     // waagrechte Grenzen, je Spalte
  const SIDES = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  function exits(reg) {
    const out = [];
    for (const [side, [dc, dr]] of Object.entries(SIDES)) {
      const nb = at(reg.col + dc, reg.row + dr);
      if (!nb) continue;
      const vertical = side === 'E' || side === 'W';
      const t = vertical ? EXIT_Z[reg.row] : EXIT_X[reg.col];
      const x = side === 'E' ? SIZE - 1 : side === 'W' ? 0 : t, z = side === 'S' ? SIZE - 1 : side === 'N' ? 0 : t;
      out.push({ side, to: nb.id, name: nb.name, t, x, z });
    }
    return out;
  }
  // Neue Spieler beginnen immer in den Goldfeldern (Stufe 1)
  function startFor() { return 'goldfelder'; }

  OW.Regions = { LIST: REGIONS, byId, at, exits, OPP, SIZE, COLS, ROWS, WX, startFor };
})(window.OW = window.OW || {});
