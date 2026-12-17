/* Kingdoms Open World – Blockarten.
   Die Welt ist ein Raster aus 1×1×1-Blöcken. Jede Art sagt, wie sie aussieht (Textur, Form),
   ob man durch sie hindurchlaufen kann und welche Farbe sie auf der Minikarte hat. */
(function (OW) {
  'use strict';

  const B = {};          // Name → Nummer
  const DEFS = [];       // Nummer → Beschreibung

  // Aussehen im Kingdoms-Stil: flache Farbflächen (col), nur wenige Blöcke haben gezeichnete Details (detail).
  // nat: natürlicher Boden (wird als weiche Geländefläche gezeichnet), pin: fester Belag, an den das Gelände anschließt,
  // tree: Teil eines Baums (wird als runder Baum gezeichnet, nicht als Block)
  // shape: cube (voller Block), cross (Pflanze aus zwei gekreuzten Flächen), flat (liegt flach, z. B. Seerose),
  //        boxes (Möbel aus Quadern), torch (Fackel), fence (Zaun), water, none
  // layer: opaque (Gelände, Häuser), plant (Pflanzen, wiegen im Wind), water, flame (leuchtet immer)
  function def(name, o) {
    const d = Object.assign({
      shape: 'cube', layer: 'opaque', solid: true, opaque: true, tex: name.toLowerCase(), map: '#888', sound: 'stone',
    }, o);
    if (d.shape !== 'cube') d.opaque = false;
    if (d.shape === 'cross' || d.shape === 'flat') { d.solid = d.solid === 'yes'; d.layer = d.layer === 'opaque' ? 'plant' : d.layer; }
    d.id = DEFS.length; DEFS.push(d); B[name] = d.id;
    return d.id;
  }

  def('AIR', { shape: 'none', solid: false, tex: null, map: null });
  // Gelände
  def('GRASS', { col: { top: '#8cb258', side: '#9a7350', bottom: '#9a7350' }, nat: true, tex: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, map: '#7fae52', sound: 'grass', tint: 'grass' });
  def('DIRT', { col: '#9a7350', nat: true, map: '#8a6440', sound: 'grass' });
  def('STONE', { col: '#a89d8a', nat: true, map: '#8e8a82' });
  def('COBBLE', { col: '#9c968b', map: '#7d7a74' });
  def('SAND', { col: '#e3c98c', nat: true, map: '#dcc184', sound: 'sand' });
  def('GRAVEL', { col: '#a39d93', nat: true, map: '#8f8a84', sound: 'sand' });
  def('SNOW', { col: { top: '#f3f5f7', side: '#e3e8ec', bottom: '#9a7350' }, nat: true, tex: { top: 'snow', side: 'snow_side', bottom: 'dirt' }, map: '#eef2f6', sound: 'snow' });
  def('SNOWBLOCK', { col: '#f3f5f7', nat: true, tex: 'snow', map: '#eef2f6', sound: 'snow' });
  def('DARKSTONE', { col: '#77705f', nat: true, map: '#5d5853' });
  def('ORE', { detail: true, nat: true, map: '#b07a55', interact: 'ore' });
  def('SANDSTONE', { col: { top: '#e6cf98', side: '#dcc088', bottom: '#e6cf98' }, tex: { top: 'sandstone_top', side: 'sandstone', bottom: 'sandstone_top' }, map: '#d8be85' });
  def('TERRACOTTA', { col: '#c46c44', map: '#b8673f' });
  def('ICE', { col: '#c6e3f1', pin: true, map: '#a8d0e8' });
  def('CLAY', { col: '#b6a896', nat: true, map: '#a59a8e', sound: 'sand' });
  // Bäume
  def('LOG', { col: { top: '#a8804f', side: '#6b4a2c', bottom: '#a8804f' }, tex: { top: 'log_top', side: 'log', bottom: 'log_top' }, map: '#5a3a1e', sound: 'wood' });
  def('LEAVES', { col: '#4a8a3a', map: '#4a7838', sound: 'grass', tint: 'leaves', leaves: true });
  def('PINE_LOG', { col: '#5a3e26', tree: true, tex: { top: 'log_top', side: 'pine_log', bottom: 'log_top' }, map: '#4a331f', sound: 'wood' });
  def('PINE_LEAVES', { col: '#35624b', map: '#2f5a3c', sound: 'grass', leaves: true });
  def('SNOW_LEAVES', { col: '#eef2f4', tex: { top: 'snow', side: 'pine_leaves_snow', bottom: 'pine_leaves' }, map: '#dfe8e6', sound: 'snow', leaves: true });
  def('BIRCH_LOG', { col: '#e8e0d0', tree: true, tex: { top: 'log_top', side: 'birch_log', bottom: 'log_top' }, map: '#e0dccf', sound: 'wood' });
  def('BIRCH_LEAVES', { col: '#7fae4a', map: '#79a648', sound: 'grass', tint: 'leaves', leaves: true });
  def('AUTUMN_LEAVES', { col: '#d08a35', map: '#c98a32', sound: 'grass', leaves: true });
  def('PALM_LEAVES', { col: '#5f9a3a', map: '#5f9a3a', sound: 'grass', leaves: true });
  // Bauten
  def('PLANKS', { col: '#c39466', map: '#b08550', sound: 'wood', build: true });
  def('DARK_PLANKS', { col: '#80573a', map: '#6e4a2a', sound: 'wood', build: true });
  def('PLASTER', { col: '#f1e9d7', map: '#e9e2cf', build: true });
  def('TIMBER', { col: '#5e3d22', map: '#5a3a1e', sound: 'wood', build: true });
  def('ROOF_RED', { col: '#c4553a', map: '#c4553a', build: true, roof: true });
  def('ROOF_BROWN', { col: '#8f5d3b', map: '#8a5a3a', build: true, roof: true });
  def('ROOF_SLATE', { col: '#64727f', map: '#5d6b7a', build: true, roof: true });
  def('ROOF_SNOW', { col: { top: '#f3f5f7', side: '#8f5d3b', bottom: '#8f5d3b' }, tex: { top: 'snow', side: 'roof_brown', bottom: 'roof_brown' }, map: '#e8ecef', build: true, roof: true, sound: 'snow' });
  def('STONEBRICK', { col: '#e2dbcb', map: '#a29d92', build: true });
  def('MOSSY_BRICK', { col: '#c9c7ad', map: '#8a9a78', build: true });
  def('PATH', { col: '#cdb084', nat: true, tex: { top: 'path', side: 'dirt', bottom: 'dirt' }, map: '#b39a76', sound: 'sand' });
  def('PLAZA', { col: '#c9c1ae', pin: true, tex: { top: 'plaza', side: 'cobble', bottom: 'cobble' }, map: '#a7a092' });
  def('FARMLAND', { detail: true, pin: true, tex: { top: 'farmland', side: 'dirt', bottom: 'dirt' }, map: '#6b4a30', sound: 'grass' });
  def('HAY', { detail: true, tex: { top: 'hay_top', side: 'hay', bottom: 'hay_top' }, map: '#d9b84a', sound: 'grass' });
  def('WINDOW', { detail: true, map: '#3a4a60', build: true, glow: true });
  def('BOOKSHELF', { detail: true, tex: { top: 'planks', side: 'bookshelf', bottom: 'planks' }, map: '#8a5a3a', sound: 'wood', build: true });
  def('BANNER', { detail: true, map: '#c33', sound: 'grass' });
  def('WOOL_WHITE', { col: '#f2ede3', map: '#ece8e0', sound: 'grass' });
  def('WOOL_RED', { col: '#c0443a', map: '#b33a3a', sound: 'grass' });
  def('WOOL_BLUE', { col: '#3f62b5', map: '#3a5fb3', sound: 'grass' });
  def('WOOL_YELLOW', { col: '#e6b93f', map: '#e0b43a', sound: 'grass' });
  def('GOLD', { col: '#e8b64c', map: '#e8b64c' });
  def('PUMPKIN', { detail: true, tex: { top: 'pumpkin_top', side: 'pumpkin', bottom: 'pumpkin_top' }, map: '#d9822b', sound: 'wood' });
  def('MELON', { detail: true, tex: { top: 'melon_top', side: 'melon', bottom: 'melon_top' }, map: '#5c9a3a', sound: 'wood' });
  def('CACTUS', { col: '#5f9c45', tree: true, shape: 'boxes', boxes: [[0.07, 0, 0.07, 0.93, 1, 0.93]], tex: { top: 'cactus_top', side: 'cactus', bottom: 'cactus_top' }, map: '#4f8a3a', sound: 'grass' });
  // Möbel und Kleinkram (Quader innerhalb eines Blocks)
  def('CARPET', { detail: true, shape: 'boxes', boxes: [[0, 0, 0, 1, 0.06, 1]], solid: false, tex: 'carpet', map: '#9b2a2a', sound: 'grass' });
  def('BED', { detail: true, shape: 'boxes', boxes: [[0.02, 0, 0.02, 0.98, 0.55, 0.98]], tex: { top: 'bed_top', side: 'bed_side', bottom: 'planks' }, map: '#a33', sound: 'grass' });
  def('BED_HEAD', { detail: true, shape: 'boxes', boxes: [[0.02, 0, 0.02, 0.98, 0.55, 0.98]], tex: { top: 'bed_pillow', side: 'bed_side', bottom: 'planks' }, map: '#a33', sound: 'grass' });
  def('TABLE', { col: '#b8875a', shape: 'boxes', boxes: [[0, 0.78, 0, 1, 0.92, 1], [0.4, 0, 0.4, 0.6, 0.78, 0.6]], tex: 'planks', map: '#b08550', sound: 'wood' });
  def('STOOL', { col: '#b8875a', shape: 'boxes', boxes: [[0.22, 0.42, 0.22, 0.78, 0.52, 0.78], [0.42, 0, 0.42, 0.58, 0.42, 0.58]], tex: 'planks', map: '#b08550', sound: 'wood', solid: false });
  def('BARREL', { detail: true, shape: 'boxes', boxes: [[0.1, 0, 0.1, 0.9, 1, 0.9]], tex: { top: 'barrel_top', side: 'barrel', bottom: 'barrel_top' }, map: '#8a5a30', sound: 'wood' });
  def('CRATE', { detail: true, shape: 'boxes', boxes: [[0.06, 0, 0.06, 0.94, 0.88, 0.94]], tex: 'crate', map: '#a07a48', sound: 'wood' });
  def('ANVIL', { col: '#4d5056', shape: 'boxes', boxes: [[0.12, 0.62, 0.28, 0.88, 0.92, 0.72], [0.32, 0, 0.36, 0.68, 0.62, 0.64]], tex: 'iron', map: '#3d3f44' });
  def('SHELF', { detail: true, shape: 'boxes', boxes: [[0, 0, 0.55, 1, 1, 1]], tex: { top: 'planks', side: 'bookshelf', bottom: 'planks' }, map: '#8a5a3a', sound: 'wood' });
  def('TRUNK', { detail: true, shape: 'boxes', boxes: [[0.1, 0, 0.15, 0.9, 0.7, 0.85]], tex: { top: 'chest_top', side: 'chest_side', bottom: 'planks' }, map: '#8a5a30', sound: 'wood' });
  def('SLAB_STONE', { col: '#e2dbcb', shape: 'boxes', boxes: [[0, 0, 0, 1, 0.5, 1]], tex: 'stonebrick', map: '#a29d92', noStep: false });
  def('THRONE', { col: '#e3b04a', shape: 'boxes', boxes: [[0.1, 0, 0.1, 0.9, 0.55, 0.9], [0.1, 0.55, 0.08, 0.9, 1.6, 0.25]], tex: { top: 'gold', side: 'gold', bottom: 'gold' }, map: '#e8b64c' });
  def('LANTERN', { detail: true, shape: 'boxes', boxes: [[0.3, 0.05, 0.3, 0.7, 0.55, 0.7], [0.42, 0.55, 0.42, 0.58, 1, 0.58]], tex: 'lantern', layer: 'flame', solid: false, map: '#ffd27a' });
  def('FORGE', { detail: true, tex: { top: 'embers', side: 'cobble', bottom: 'cobble' }, map: '#d9622b', layer: 'flame' });
  def('TORCH', { detail: true, shape: 'torch', solid: false, tex: 'torch', map: '#ffb347' });
  def('FENCE', { col: '#a87c4e', shape: 'fence', tex: 'planks', map: '#9a7448', sound: 'wood', noStep: true });
  def('STONE_FENCE', { col: '#9c968b', shape: 'fence', tex: 'cobble', map: '#7d7a74', noStep: true });
  def('WATER', { shape: 'water', layer: 'water', solid: false, tex: null, map: '#3d7fae', sound: 'water' });
  // Pflanzen
  def('TALLGRASS', { shape: 'cross', tex: 'tallgrass', h: 0.8, map: null, tint: 'grass' });
  def('FERN', { shape: 'cross', tex: 'fern', h: 0.85, map: null, tint: 'grass' });
  def('FLOWER_RED', { shape: 'cross', tex: 'flower_red', h: 0.7, map: null });
  def('FLOWER_YELLOW', { shape: 'cross', tex: 'flower_yellow', h: 0.65, map: null });
  def('FLOWER_BLUE', { shape: 'cross', tex: 'flower_blue', h: 0.7, map: null });
  def('FLOWER_WHITE', { shape: 'cross', tex: 'flower_white', h: 0.6, map: null });
  def('LAVENDER', { shape: 'cross', tex: 'lavender', h: 0.8, map: null });
  def('HERB', { shape: 'cross', tex: 'herb', h: 0.8, map: null, interact: 'herb', glow: true });
  def('WHEAT', { shape: 'cross', tex: 'wheat', h: 1, map: '#d8b54c', grid: true });
  def('CARROTS', { shape: 'cross', tex: 'carrots', h: 0.6, map: '#6f9a3a', grid: true });
  def('REED', { shape: 'cross', tex: 'reed', h: 1.6, map: null });
  def('MUSHROOM_RED', { shape: 'cross', tex: 'mushroom_red', h: 0.45, map: null, interact: 'mushroom' });
  def('MUSHROOM_BROWN', { shape: 'cross', tex: 'mushroom_brown', h: 0.4, map: null, interact: 'mushroom' });
  def('DEADBUSH', { shape: 'cross', tex: 'deadbush', h: 0.8, map: null });
  def('BERRYBUSH', { shape: 'cross', tex: 'berrybush', h: 0.95, map: null, interact: 'berry', wide: true });
  def('BUSH', { shape: 'cross', tex: 'bush', h: 0.95, map: null, wide: true });
  def('LILYPAD', { shape: 'flat', tex: 'lilypad', map: null });
  def('SAPLING', { shape: 'cross', tex: 'sapling', h: 0.8, map: null });
  def('WEB', { shape: 'cross', tex: 'web', h: 1, map: null });
  def('BONES', { shape: 'flat', tex: 'bones', map: null });
  def('LEAFPILE', { shape: 'flat', tex: 'leafpile', map: null });
  // Stamm eines Baums: wie LOG, wird aber als runder Stamm gezeichnet (Bäume.js)
  def('TREE_LOG', { tex: { top: 'log_top', side: 'log', bottom: 'log_top' }, map: '#5a3a1e', sound: 'wood', tree: true });
  // Markisen der Marktstände: schräg wie Dächer, rot-cremefarben gestreift
  def('AWNING_RED', { col: '#c4553a', map: '#c4553a', roof: true, sound: 'grass' });
  def('ROOF_TERRA', { col: '#c8704a', map: '#c06a45', build: true, roof: true });   // Ziegeldach der Wüstenhäuser
  def('AWNING_CREAM', { col: '#f2ead8', map: '#ece4d2', roof: true, sound: 'grass' });
  // Sumpf: Matschboden und Strohdächer (am Ende, damit gespeicherte Blocknummern gleich bleiben)
  def('MUD', { col: { top: '#5e5039', side: '#54452f', bottom: '#54452f' }, nat: true, map: '#5a4c36', sound: 'grass' });
  def('ROOF_THATCH', { col: '#b89a58', map: '#b09050', build: true, roof: true, sound: 'grass' });

  // schnelle Nachschlagetabellen für Gittersuche und Kollision
  const N = 256;
  const SOLID = new Uint8Array(N), OPAQUE = new Uint8Array(N), BUILD = new Uint8Array(N), NOSTEP = new Uint8Array(N), PLANT = new Uint8Array(N);
  const NAT = new Uint8Array(N), PIN = new Uint8Array(N), TREE = new Uint8Array(N), ROOF = new Uint8Array(N);
  for (const d of DEFS) {
    SOLID[d.id] = d.solid ? 1 : 0;
    OPAQUE[d.id] = d.opaque && d.shape === 'cube' ? 1 : 0;
    BUILD[d.id] = d.build ? 1 : 0;
    NOSTEP[d.id] = d.noStep ? 1 : 0;
    PLANT[d.id] = d.layer === 'plant' ? 1 : 0;
    NAT[d.id] = d.nat ? 1 : 0; PIN[d.id] = d.pin ? 1 : 0; TREE[d.id] = d.tree || d.leaves ? 1 : 0; ROOF[d.id] = d.roof ? 1 : 0;
  }

  // Namen der Dinge, die man aufsammeln kann (Inventar)
  const ITEMS = {
    wood: { name: 'Holz', icon: '🪵' },
    stone: { name: 'Stein', icon: '🪨' },
    iron: { name: 'Eisenerz', icon: '⛓️' },
    herb: { name: 'Mondkraut', icon: '🌿' },
    berry: { name: 'Beeren', icon: '🫐' },
    mushroom: { name: 'Pilze', icon: '🍄' },
    wheat: { name: 'Weizen', icon: '🌾' },
    fish: { name: 'Fisch', icon: '🐟' },
    letter: { name: 'Versiegelter Brief', icon: '📜', quest: true },
    potion: { name: 'Heiltrank', icon: '🧪' },
    sword: { name: 'Geschmiedetes Schwert', icon: '🗡️' },
    relic: { name: 'Uraltes Amulett', icon: '🧿' },
    bread: { name: 'Brot', icon: '🍞' },
    egg: { name: 'Ei', icon: '🥚' },
  };

  OW.B = B;
  OW.BLOCKS = DEFS;
  OW.BL = { SOLID, OPAQUE, BUILD, NOSTEP, PLANT, NAT, PIN, TREE, ROOF };
  OW.ITEMS = ITEMS;
})(window.OW = window.OW || {});
