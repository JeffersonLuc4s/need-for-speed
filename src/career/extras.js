// Extras do modo livre: emblemas escondidos, radares fixos e trechos de drift. Coordenadas sobre as vias (x, z).
const emb = (id, x, z, name) => ({ id, x, z, name });
export const EMBLEMS = [
  emb('e01', -1400, -1930, 'Pico do Corvo'), emb('e02', -1090, -1820, 'Curva da Santinha'), emb('e03', -1860, -2160, 'Cotovelo Norte'), emb('e04', -2480, -1480, 'Garimpo Velho'),
  emb('e05', 400, -2060, 'Barranco da Represa'), emb('e06', -380, -1850, 'Meio do Túnel da Serra'), emb('e07', 1170, -2170, 'Grampo do Autódromo'), emb('e08', 1580, -1940, 'Parabólica'),
  emb('e09', 2440, -200, 'Pista de Pouso'), emb('e10', 2140, -640, 'Cerca do Aeroclube'), emb('e11', 2560, 880, 'Farol do Porto'), emb('e12', 2560, 1690, 'Ponta do Cais'),
  emb('e13', 1500, 1660, 'Balsa Parada'), emb('e14', 1150, 1190, 'Topo da Ponte Rubra'), emb('e15', 850, 1330, 'Curva da Enseada'), emb('e16', -2420, 1445, 'Fim da Beira-Mar'),
  emb('e17', -560, 860, 'Mirante da Sentinela'), emb('e18', -500, 1035, 'Meio do Túnel da Sentinela'), emb('e19', -2880, 400, 'Trevo da Vila'), emb('e20', -2070, 760, 'Campinho'),
  emb('e21', -2400, -240, 'Açude'), emb('e22', 934, -717, 'Fliperama Arcádia'), emb('e23', -114, -522, 'Rua Sakura'), emb('e24', 133, 139, 'Marco Zero'),
];
const rad = (id, x, z, target, name) => ({ id, x, z, target, name });
export const RADARS = [
  rad('r01', 0, -1085, 200, 'Viaduto Norte'), rad('r02', 1610, -250, 220, 'Viaduto Leste'), rad('r03', -1310, -200, 220, 'Viaduto Oeste'), rad('r04', 420, 760, 210, 'Viaduto Sul'),
  rad('r05', 1150, 1190, 230, 'Ponte Rubra'), rad('r06', -1100, 1495, 190, 'Beira-Mar'), rad('r07', -380, -1850, 250, 'Túnel da Serra'), rad('r08', -2880, 150, 260, 'Contorno Oeste'),
  rad('r09', 700, -2400, 270, 'Contorno Norte'), rad('r10', 2440, -200, 280, 'Pista de Pouso'), rad('r11', 133, 139, 160, 'Marco Zero'), rad('r12', 2150, 1310, 170, 'Porto Velho'),
];
const dz = (id, x, z, r, target, name) => ({ id, x, z, r, target, name });
export const DRIFT_ZONES = [
  dz('d01', -1750, -1400, 420, 12000, 'Grampos do Corvo'), dz('d02', -1000, -1620, 400, 12000, 'Curvas do Mirante'), dz('d03', 90, -1500, 330, 10000, 'Laços do Vale'), dz('d04', -600, 980, 330, 9000, 'Estrada da Sentinela'),
  dz('d05', -1650, -2220, 320, 10000, 'Descida Norte'), dz('d06', 1480, -1900, 520, 14000, 'Autódromo'), dz('d07', 2150, 1200, 480, 11000, 'Porto Velho'), dz('d08', 500, -560, 460, 9000, 'Bairro Néon'),
];
