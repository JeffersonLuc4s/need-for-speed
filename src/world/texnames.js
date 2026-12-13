// Camadas do texture array do mundo (512x512 RGBA, mipmaps). Índice = posição na lista (máx. 128).
// [nome, cor-base sRGB, metros por repetição sugeridos, significado do canal alpha]
// alpha: 'r' = brilho/lisura (asfalto: pintura e poças), 'w' = máscara de janela (FACADE), 'c' = recorte (FOLIAGE), '1' = opaco
export const TEX_LIST = [
  ['white', [255, 255, 255], 1, '1'],
  // pisos
  ['asphalt', [62, 63, 67], 8, 'r'], ['asphalt_old', [74, 72, 70], 8, 'r'], ['concrete_road', [120, 118, 112], 8, 'r'], ['runway', [84, 84, 86], 12, 'r'],
  ['sidewalk', [138, 134, 126], 4, 'r'], ['sidewalk_wave', [150, 146, 140], 6, 'r'], ['curb', [150, 148, 142], 2, 'r'], ['cobble', [98, 92, 88], 4, 'r'],
  ['marks', [235, 232, 220], 1, 'c'],  // folha de marcações viárias (ver MARKS em roads)
  ['dirt', [112, 88, 62], 8, '1'], ['grass', [66, 88, 44], 10, '1'], ['rock', [104, 98, 92], 14, '1'], ['sand', [204, 184, 142], 8, '1'], ['gravel', [128, 122, 114], 6, '1'],
  // estruturas
  ['concrete', [138, 136, 130], 6, 'r'], ['concrete_dark', [88, 88, 88], 6, 'r'], ['tunnel_tile', [196, 192, 178], 4, 'r'], ['rail', [170, 174, 178], 2, 'r'], ['jersey', [160, 158, 150], 4, 'r'],
  ['metal', [120, 124, 130], 4, 'r'], ['rust', [128, 78, 50], 4, '1'], ['corrugated', [150, 150, 150], 3, 'r'], ['container', [180, 180, 180], 6, '1'], ['wood', [122, 88, 58], 3, '1'],
  ['brick', [134, 76, 60], 3, '1'], ['plaster', [206, 198, 182], 6, '1'], ['roof_tile', [152, 78, 54], 4, '1'], ['roof_flat', [92, 90, 88], 8, '1'], ['fence', [150, 154, 158], 2, 'c'],
  // fachadas (alpha = janelas). Repetição: 1 unidade de uv = 1 módulo de 4 janelas x 4 andares (12 m x 14 m)
  ['fac_glass_blue', [48, 72, 98], 12, 'w'], ['fac_glass_dark', [30, 34, 42], 12, 'w'], ['fac_glass_gold', [112, 92, 58], 12, 'w'], ['fac_office', [146, 142, 134], 12, 'w'], ['fac_office2', [110, 116, 124], 12, 'w'],
  ['fac_residential', [178, 162, 142], 12, 'w'], ['fac_residential2', [148, 108, 92], 12, 'w'], ['fac_balcony', [198, 194, 186], 12, 'w'], ['fac_old', [160, 148, 124], 12, 'w'], ['fac_hotel', [212, 206, 194], 12, 'w'],
  ['fac_neon', [72, 62, 84], 12, 'w'], ['fac_industrial', [124, 118, 108], 12, 'w'], ['fac_warehouse', [134, 128, 120], 12, 'w'], ['house_wall', [204, 190, 166], 6, 'w'], ['house_wall2', [172, 186, 176], 6, 'w'],
  ['shop_a', [90, 84, 92], 12, 'w'], ['shop_b', [104, 92, 80], 12, 'w'], ['shop_c', [70, 82, 96], 12, 'w'], ['garage_door', [140, 142, 146], 4, '1'],
  // letreiros/outdoors (EMISSIVE): folhas com vários anúncios fictícios (ver SIGNS em signs)
  ['signs_a', [200, 60, 120], 1, '1'], ['signs_b', [60, 160, 220], 1, '1'], ['signs_c', [230, 180, 60], 1, '1'], ['signs_v', [220, 70, 90], 1, '1'], ['billboard_a', [190, 170, 150], 1, '1'], ['billboard_b', [150, 170, 190], 1, '1'],
  ['road_signs', [40, 110, 70], 1, 'c'], ['chevron', [255, 120, 30], 1, '1'], ['light', [255, 240, 210], 1, '1'],
  // vegetação (alpha = recorte)
  ['leaves', [64, 92, 42], 1, 'c'], ['leaves2', [84, 104, 46], 1, 'c'], ['palm', [78, 104, 48], 1, 'c'], ['pine', [44, 68, 40], 1, 'c'], ['bush', [70, 92, 46], 1, 'c'], ['grass_blades', [92, 112, 56], 1, 'c'], ['bark', [92, 74, 58], 2, '1'],
  ['water', [20, 44, 62], 24, '1'], ['checker', [235, 235, 235], 2, '1'], ['track_curb', [200, 50, 44], 2, 'r'], ['crowd', [140, 120, 110], 8, '1'], ['banner', [210, 40, 50], 1, '1'],
];
/** TEX.asphalt → índice da camada */
export const TEX = Object.fromEntries(TEX_LIST.map(([n], i) => [n, i]));
/** metros por repetição: uv = metros / TEX_M.asphalt */
export const TEX_M = Object.fromEntries(TEX_LIST.map(([n, , m]) => [n, m]));
export const TEX_SIZE = 512;
