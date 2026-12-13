// Rotas curadas de Porto Rubro. Cada uma é uma sequência de nós da malha viária; entre dois nós vale o menor caminho (ver src/world/route.js).
// Regras da casa: a largada fica numa reta, nenhuma via é usada duas vezes na mesma volta e as alças do anel só são tomadas no sentido da curva:
// entram no sentido horário `alca-ne` e `alca-o2`; entram no anti-horário todas as outras (e saem ao contrário).

const route = (closed, use) => (name, district, waypoints, opt = {}) => ({ name, district, closed, use, waypoints: waypoints.trim().split(/\s+/), ...opt });
const circ = route(true, 'circuito'), sprint = route(false, 'sprint'), drag = route(false, 'arrancada'), drift = route(false, 'drift');

/** chave → { name, district, waypoints, closed, use, avoid?, reverse? } — `use` é a vocação da rota (a mesma rota pode servir a vários modos). */
export const ROUTES = {
  // ---------- Centro ----------
  bolsa: circ('Volta da Bolsa', 'centro', 'r-ourives*av-norte av-central*av-norte av-central*av-matriz av-republica*av-matriz av-republica*av-norte'),
  correio: circ('Circuito do Correio', 'centro', 'r-aurora*r-correio r-cais*r-correio r-cais*r-bolsa av-central*r-bolsa av-central*av-matriz av-republica*av-matriz av-republica*r-correio'),
  mercado: circ('Volta do Mercado', 'centro', 'r-aurora*av-matriz r-cais*av-matriz r-cais*r-mercado r-ourives*r-mercado r-ourives*av-matriz'),
  quarteirao: circ('Quarteirão Grande', 'centro', 'r-ourives*av-norte av-ipe*av-norte av-ipe*av-sul r-barao*av-sul r-barao*av-norte'),
  escadaria: circ('Escadaria do Fórum', 'centro', 'r-aurora*av-norte av-ipe*av-norte av-ipe*r-bolsa r-aurora*r-bolsa r-aurora*av-matriz av-central*av-matriz av-central*r-correio r-ourives*r-correio r-ourives*r-mercado av-republica*r-mercado av-republica*av-norte'),
  motoboy: sprint('Rota do Motoboy', 'centro', 'av-acacias*vila-6 av-sul*vila-s r-barao*av-sul r-barao*r-mercado av-republica*r-mercado av-republica*av-matriz r-imperio*av-matriz r-imperio*r-bolsa r-aurora*r-bolsa r-aurora*av-norte r-lanterna*r-karaoke av-neon*r-karaoke'),

  // ---------- Bairro Néon ----------
  dragao: circ('Quadra do Dragão', 'neon', 'r-lanterna*r-vinil r-lanterna*r-arcadia r-dragao*r-arcadia av-central*r-dragao av-central*r-lanterna'),
  labirinto: circ('Labirinto do Néon', 'neon', 'av-neon*r-karaoke av-ipe*av-neon av-ipe*r-dragao r-dragao*r-vinil r-lanterna*r-vinil r-lanterna*r-arcadia av-norte*r-arcadia av-ipe*av-norte av-ipe*r-lanterna r-lanterna*r-karaoke r-dragao*r-karaoke av-central*r-dragao av-central*r-lanterna r-lanterna*r-sakura av-neon*r-sakura'),
  fliperama: circ('Volta do Fliperama', 'neon', 'av-ipe*av-autodromo r-fliper*r-arcadia r-dragao*r-arcadia r-dragao*r-karaoke av-neon*r-karaoke av-central*av-neon av-central*r-fliper'),
  estacao: circ('Última Estação', 'neon', 'av-neon*r-vinil av-neon*r-estacao av-norte*av-leste av-matriz*r-estacao av-ipe*av-matriz av-ipe*av-neon'),
  ladob: circ('Lado B', 'neon', 'av-norte*r-vinil av-norte*r-arcadia r-fliper*r-arcadia av-central*r-fliper av-central*r-dragao r-dragao*r-karaoke r-aurora*av-norte'),
  duasavenidas: circ('Duas Avenidas', 'neon', 'av-neon*r-sakura av-ipe*av-neon av-ipe*av-sul av-republica*av-sul av-neon*av-republica-n'),

  // ---------- Vila Esperança ----------
  acacias: circ('Volta das Acácias', 'vila', 'av-acacias*vila-5 av-acacias*vila-6 vila-2*vila-6 av-vila*vila-2 av-vila*av-acacias'),
  coreto: circ('Volta do Coreto', 'vila', 'vila-2*vila-4 vila-3*vila-4 vila-3*vila-5 vila-2*vila-5 vila-2*vila-6 vila-1*vila-6 vila-1*vila-4'),
  pinheiros: circ('Circuito dos Pinheiros', 'vila', 'av-pinheiros*vila-2 av-pinheiros*vila-8 vila-7*vila-8 av-vila*vila-7 av-vila*vila-1 av-pinheiros*vila-1'),
  esperanca: circ('Sobe e Desce da Esperança', 'vila', 'av-pinheiros*vila-2 av-pinheiros*vila-3 vila-3*vila-4 av-acacias*vila-4 av-vila*av-acacias av-vila*vila-1 av-pinheiros*vila-1'),
  viladefora: circ('Vila de Fora', 'vila', 'av-pinheiros*vila-8 contorno*av-pinheiros contorno*av-vila vila-3*vila-4 av-pinheiros*vila-3'),
  promar: sprint('Descida pro Mar', 'vila', 'av-pinheiros*vila-2 vila-2*vila-4 vila-2*vila-6 av-palmeiras*vila-2 av-palmeiras*estrada-morro'),
  ladeira: sprint('Ladeira do Padre', 'vila', 'beira-mar*orla-3 av-palmeiras*orla-3 av-palmeiras*av-acacias av-acacias*vila-6 av-sul*vila-s av-central*av-sul r-cais*beira-mar'),

  // ---------- Serra do Corvo ----------
  subida: sprint('Subida do Corvo', 'serra', 'av-norte*av-pinheiros av-pinheiros*vila-1 serra-o*serra-terra serra-o*mirante'),
  mirante: sprint('Mirante Abaixo', 'serra', 'serra-o*mirante av-republica-n*mirante av-neon*av-republica-n av-republica*av-matriz'),
  corvoporcima: sprint('Corvo por Cima', 'serra', 'av-norte*av-pinheiros av-pinheiros*vila-1 serra-o*mirante contorno*serra-n contorno*av-pinheiros'),
  travessiaserra: sprint('Travessia da Serra', 'serra', 'av-norte*av-pinheiros av-pinheiros*vila-1 serra-o*mirante av-republica-n*mirante av-neon*av-republica-n'),
  vale: sprint('Estrada do Vale', 'serra', 'av-neon*av-republica-n av-republica-n*mirante serra-l*acesso-autodromo av-ipe*av-autodromo av-ipe*av-neon'),
  mirantevale: sprint('Do Mirante ao Vale', 'serra', 'serra-o*mirante av-republica-n*mirante serra-l*serra-represa serra-l*acesso-autodromo autodromo*acesso-autodromo'),
  represa: sprint('Túnel e Represa', 'serra', 'r-barao*av-norte av-norte*av-pinheiros av-pinheiros*alca-o2 anel*alca-o2 anel*tunel-serra contorno*tunel-serra contorno*serra-represa serra-l*serra-represa autodromo*acesso-autodromo'),
  garimpo: circ('Trilha do Garimpo', 'serra', 'av-pinheiros*vila-3 av-pinheiros*vila-2 vila-2*vila-7 vila-1*vila-7 av-pinheiros*vila-1 serra-o*serra-terra contorno*serra-terra contorno*av-pinheiros'),
  grampos: drift('Grampos do Corvo', 'serra', 'serra-o*serra-terra serra-o*mirante'),
  descidanorte: drift('Descida Norte', 'serra', 'serra-o*mirante contorno*serra-n'),
  lacodovale: drift('Laços do Vale', 'serra', 'av-republica-n*mirante serra-l*serra-represa'),
  curvasdomirante: drift('Curvas do Mirante', 'serra', 'serra-o*mirante av-republica-n*mirante'),

  // ---------- Morro da Sentinela ----------
  sentinela: drift('Estrada da Sentinela', 'morro', 'av-palmeiras*estrada-morro estrada-morro*alca-so av-sul*vila-s', { avoid: ['tunel-morro', 'ramp'] }),
  voltadomorro: circ('Volta do Morro', 'morro', 'r-barao*av-sul av-republica*av-sul av-palmeiras*tunel-morro av-palmeiras*estrada-morro estrada-morro*alca-so av-sul*vila-s'),
  tunelavenida: circ('Túnel e Avenida', 'morro', 'av-palmeiras*orla-7 av-central*av-palmeiras av-central*av-sul av-republica*av-sul av-palmeiras*tunel-morro'),

  // ---------- Orla Dourada ----------
  calcadao: circ('Volta do Calçadão', 'orla', 'beira-mar*orla-4 beira-mar*orla-6 av-palmeiras*orla-6 av-palmeiras*orla-3 beira-mar*orla-3'),
  orlalonga: circ('Orla de Ponta a Ponta', 'orla', 'beira-mar*orla-4 beira-mar*orla-7 av-palmeiras*orla-7 av-palmeiras*orla-1 beira-mar*orla-1'),
  enseada: circ('Volta da Enseada', 'orla', 'beira-mar*orla-c ponte*beira-mar beira-mar*av-palmeiras beira-mar*orla-n av-central*orla-n av-central*beira-mar'),
  beiramar: sprint('Beira-Mar Inteira', 'orla', 'contorno*beira-mar beira-mar*orla-4 ponte*beira-mar beira-mar*av-palmeiras r-cais*beira-mar'),
  travessia: sprint('Travessia da Ponte Rubra', 'orla', 'beira-mar*orla-3 ponte*beira-mar docas-c*ponte av-docas*docas-n av-docas*r-fiacao'),
  ressaca: sprint('Ressaca', 'orla', 'docas-s*docas-ll docas-s*docas-c docas-c*ponte ponte*beira-mar beira-mar*orla-4 contorno*beira-mar contorno*av-vila'),

  // ---------- Porto Velho ----------
  conteineres: circ('Corredor dos Contêineres', 'porto', 'docas-m*docas-l docas-m*docas-ll docas-s*docas-ll docas-s*docas-c av-docas*docas-m'),
  cais: circ('Volta do Cais', 'porto', 'docas-n*docas-l docas-n*docas-ll cais-s*docas-ll cais-s*docas-o docas-n*docas-o'),
  armazem: circ('Labirinto do Armazém', 'porto', 'docas-s*docas-c docas-s*docas-o docas-m*docas-o docas-m*docas-l docas-n*docas-l docas-n*docas-ll docas-s*docas-ll'),
  refinaria: circ('Volta da Refinaria', 'porto', 'docas-m*docas-l av-docas*docas-m av-docas*r-fiacao av-refinaria*taxi-f docas-n*docas-ll docas-m*docas-ll'),
  cargarapida: sprint('Carga Rápida', 'porto', 'cais-s*docas-l docas-n*docas-l av-docas*docas-n av-docas*r-fiacao av-matriz*r-estacao av-norte*av-leste av-neon*r-estacao av-neon*av-republica-n'),

  // ---------- Campo Velho ----------
  hangar: circ('Volta do Hangar', 'aero', 'pista-pouso*taxi-s pista-pouso*taxi-f av-refinaria*taxi-f av-docas*r-fiacao av-docas*alca-l2 av-matriz*r-estacao av-norte*av-leste av-leste*r-fiacao av-leste*taxi-n pista-pouso*taxi-n'),
  aeroclube: circ('Volta do Aeroclube', 'aero', 'av-leste*alca-l av-leste*r-fiacao av-docas*r-fiacao av-docas*alca-l2 av-matriz*r-estacao av-norte*av-leste'),
  asaeancora: sprint('Asa e Âncora', 'aero', 'contorno*av-leste av-leste*taxi-n av-leste*r-fiacao av-docas*r-fiacao docas-c*ponte cais-s*docas-c cais-s*docas-ll'),

  // ---------- Autódromo ----------
  autodromo: circ('Autódromo de Santa Rita', 'autodromo', 'way:autodromo'),
  saidadosboxes: sprint('Saída dos Boxes', 'autodromo', 'autodromo*acesso-autodromo acesso-autodromo*av-autodromo av-ipe*av-autodromo av-ipe*av-sul r-cais*beira-mar beira-mar*orla-n av-central*orla-n'),

  // ---------- Via Expressa ----------
  anel: circ('Anel Completo', 'centro', 'way:anel'),
  viadutoleste: circ('Viaduto do Leste', 'neon', 'av-neon*r-arcadia r-fliper*r-arcadia anel*alca-ne anel*alca-l av-leste*alca-l av-norte*av-leste av-norte*r-arcadia'),
  viadutooeste: circ('Viaduto do Oeste', 'centro', 'r-barao*av-norte av-republica*av-norte av-republica-n*alca-no anel*alca-no anel*alca-o2 av-pinheiros*alca-o2 av-norte*av-pinheiros'),
  voltadoviaduto: circ('Volta do Viaduto', 'centro', 'r-cais*av-matriz av-matriz*r-estacao av-docas*alca-l2 anel*alca-l2 anel*alca-ne r-fliper*r-arcadia av-neon*r-arcadia av-ipe*av-neon av-ipe*av-matriz'),
  arconorte: circ('Arco Norte', 'centro', 'r-barao*av-norte av-norte*av-pinheiros av-pinheiros*alca-o2 anel*alca-o2 anel*alca-n2 r-fliper*alca-n2 av-central*r-fliper av-central*av-norte'),
  meialua: sprint('Meia-Lua Sul', 'neon', 'av-norte*r-arcadia r-fliper*r-arcadia anel*alca-ne anel*alca-l2 anel*alca-s av-sul*alca-s av-republica*av-sul av-republica*av-norte'),
  porfora: sprint('Volta por Fora', 'centro', 'av-sul*vila-s av-sul*alca-s anel*alca-s anel*alca-l2 anel*alca-ne r-fliper*r-arcadia av-central*r-fliper'),

  // ---------- Contorno e travessias ----------
  contorno: sprint('Contorno Inteiro', 'serra', 'anel*contorno contorno*av-leste contorno*tunel-serra contorno*serra-terra contorno*av-vila contorno*beira-mar'),
  arcodaserra: sprint('Arco da Serra', 'serra', 'contorno*av-leste contorno*serra-represa contorno*serra-n contorno*av-pinheiros'),
  doistuneis: sprint('Dois Túneis', 'centro', 'contorno*serra-represa contorno*tunel-serra anel*tunel-serra anel*alca-n2 r-fliper*alca-n2 av-central*r-fliper av-central*av-neon av-neon*av-republica-n av-republica*av-sul av-palmeiras*tunel-morro av-central*av-palmeiras'),
  cortacidade: sprint('Corta-Cidade', 'centro', 'av-republica-n*mirante av-republica*av-norte av-republica*av-sul av-palmeiras*tunel-morro av-central*av-palmeiras av-central*beira-mar ponte*beira-mar'),
  pontaaponta: sprint('De Ponta a Ponta', 'centro', 'contorno*av-vila av-vila*vila-3 av-matriz*av-vila av-matriz*r-estacao av-docas*r-fiacao av-docas*docas-m'),
  cartaopostal: sprint('Cartão-Postal', 'serra', 'serra-o*mirante av-republica-n*mirante av-republica*av-sul av-palmeiras*tunel-morro av-central*av-palmeiras beira-mar*av-palmeiras beira-mar*orla-n r-cais*beira-mar'),
  centralponte: sprint('Central até a Ponte', 'centro', 'av-central*r-fliper av-central*av-sul av-central*av-palmeiras av-central*beira-mar ponte*beira-mar docas-c*ponte'),
  rubrointeiro: sprint('Porto Rubro Inteiro', 'orla', 'docas-s*docas-l docas-s*docas-c docas-c*ponte ponte*beira-mar contorno*beira-mar contorno*av-vila contorno*serra-terra contorno*tunel-serra anel*tunel-serra'),

  // ---------- Arrancadas ----------
  retabeiramar: drag('Reta da Beira-Mar', 'orla', 'beira-mar*orla-3 beira-mar*orla-5'),
  retapalmeiras: drag('Reta das Palmeiras', 'orla', 'av-palmeiras*vila-1 av-palmeiras*orla-4'),
  retaanel: drag('Reta da Via Expressa', 'centro', 'anel*alca-no anel*tunel-serra'),
  retanorte: drag('Reta do Viaduto Norte', 'neon', 'anel*alca-n2 anel*alca-ne'),
  retaleste: drag('Reta do Viaduto Leste', 'aero', 'anel*alca-l anel*alca-l2'),
  retamatriz: drag('Reta da Matriz', 'centro', 'av-matriz*av-vila av-republica*av-matriz'),
  retaneon: drag('Reta do Néon', 'neon', 'av-neon*av-republica-n av-neon*r-karaoke'),
  retaguindastes: drag('Reta dos Guindastes', 'porto', 'docas-s*docas-c docas-s*docas-ll'),
  retacais: drag('Reta do Cais', 'porto', 'cais-s*docas-o cais-s*docas-l'),
  retarepresa: drag('Reta da Represa', 'serra', 'contorno*tunel-serra contorno*serra-represa'),
  pistadepouso: drag('Pista de Pouso', 'aero', 'pista-pouso*taxi-n pista-pouso*taxi-s'),
};
export const ROUTE_KEYS = Object.keys(ROUTES);
