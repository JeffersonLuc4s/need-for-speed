// Rádio da polícia de Porto Rubro: falas por situação, com via, bairro e sentido reais. Puro JS.
import { CAR_BY_ID } from '../cars/catalog.js';

// {via} "na Avenida Central" · {bairro} "no Porto Velho" · {sent} "sentido Centro" · {carro} "um Pardal 1.6" · {vel} km/h · {un} "Rubro 12" · {nivel}
// c: central · u: unidade. Frases curtas, de rádio: sem gritaria, cada um com sua manha.
const L = {
  inicio: [
    ['u', '{un} para Central, veículo em alta velocidade {via}, {sent}. Iniciando acompanhamento.'], ['u', 'Central, {un}. Tenho {carro} a {vel} por hora {via}. Vou atrás.'], ['u', 'Central, {un}: não obedeceu à ordem de parada {via}, {sent}. Solicito apoio.'],
    ['c', 'Atenção, rede: acompanhamento em andamento {bairro}. Suspeito conduz {carro}, {via}.'], ['u', '{un} na escuta. Suspeito {via}, {sent}. Já estou no vácuo dele.'], ['c', 'Viaturas {bairro}: prioridade. {Carro} em fuga {via}, {sent}.'],
  ],
  posicao: [
    ['u', 'Central, suspeito {via}, {sent}.'], ['u', 'Segue {via}, {sent}, a {vel} por hora.'], ['u', '{un}: continua {via}. Trânsito moderado, ele está costurando.'], ['c', 'Copiado. Todas as unidades: suspeito {via}, {sent}.'],
    ['u', 'Ainda no visual. {Bairro}, {via}.'], ['u', 'Velocidade {vel}, {sent}. Esse aí não tira o pé.'], ['c', 'Central ciente: {via}, {bairro}. Mantenham distância segura.'], ['u', '{un}, dois comprimentos atrás dele {via}.'], ['u', 'Entrou {via}. Alguém fecha {sent}?'], ['u', 'Suspeito {via}, {sent}. O homem conhece o caminho.'],
  ],
  virou: [
    ['u', 'Virou! Agora {via}, {sent}.'], ['u', 'Mudou de rota: pegou {via}.'], ['u', 'Central, entrou {via}. Repito: {via}, {sent}.'], ['u', 'Dobrou {via}. Estou junto.'], ['u', 'Olha a curva... pegou {via}, {sent}.'], ['c', 'Atualizando: suspeito {via}, {sent}.'],
  ],
  reforco: [
    ['c', 'Reforço a caminho. Mais duas unidades convergindo {bairro}.'], ['u', '{un} em deslocamento {via}.'], ['c', 'Negativo para desistir. Apoio chega {sent} em instantes.'], ['u', '{un} se apresentando. Onde vocês me querem?'], ['u', '{un} entrando na ocorrência {via}.'], ['c', 'Unidades livres {bairro}, desloquem {via}.'],
  ],
  nivel2: [['c', 'Ocorrência subiu para nível dois. Todas as unidades {bairro}.'], ['c', 'Nível dois. O cavalheiro quer companhia: mandem companhia.'], ['c', 'Elevando para dois. Reforço autorizado {via}.']],
  nivel3: [['c', 'Nível três. Bloqueios autorizados, repito, bloqueios autorizados.'], ['c', 'Subiu para três. Quero a rua fechada na frente dele.'], ['c', 'Nível três. Preparem bloqueio {sent}.']],
  nivel4: [['c', 'Nível quatro. Interceptadores na rua e tapete de pregos liberado.'], ['c', 'Nível quatro, atenção: PR-40 a caminho. Furem esses pneus.'], ['c', 'Quatro! Interceptadores, ele é de vocês.']],
  nivel5: [['c', 'Nível cinco. Rinocerontes autorizados. Encerrem isso.'], ['c', 'Nível máximo. Blindados na rua, saiam da frente deles.'], ['c', 'Cinco. A cidade inteira está olhando. Parem esse carro.']],
  bloqueio: [['u', 'Bloqueio montado {via}. Pode trazer.'], ['u', '{un}: fechamos {via}. Deixa vir.'], ['c', 'Bloqueio pronto {via}, {bairro}. Conduzam o suspeito.'], ['u', 'Viaturas atravessadas {via}. Daqui ele não passa.'], ['u', 'Pista fechada {via}. Quem vem atrás, alivia.']],
  furou: [['u', 'Passou! Passou pelo bloqueio!'], ['u', 'Furou o bloqueio {via}. Inacreditável.'], ['u', 'Central, ele achou a brecha. Segue {sent}.'], ['c', 'Bloqueio vencido. Remontem mais adiante, {sent}.'], ['u', 'Passou raspando no meu para-choque!']],
  pregos: [['u', 'Tapete de pregos na pista {via}.'], ['u', '{un}: tapete estendido. Colegas, cuidado com o de vocês.'], ['c', 'Pregos {via}. Viaturas, mantenham a direita.']],
  pneu: [['u', 'Pegou! Furou o pneu dele!'], ['u', 'Pneu estourado, pneu estourado! Está sambando {via}.'], ['u', 'Pisou nos pregos. Agora vai.']],
  blindado: [['u', 'Rinoceronte {via}, de frente. Segura.'], ['u', 'Blindado em rota de encontro {via}.'], ['u', '{un}, peso pesado, {via}. Saiam da minha frente.']],
  batida: [['u', 'Ele me bateu! Suspeito jogou o carro em cima de mim!'], ['u', '{un}: fui atingido, ainda rodando.'], ['u', 'Contato, contato! {via}!'], ['u', 'Lá se foi o meu para-lama. Agora é pessoal.']],
  pressao: [['u', 'Vou encostar. Segura atrás.'], ['u', 'Fechando pela esquerda.'], ['u', 'Emparelhei. Quando eu contar três...'], ['u', 'Monta a caixa, monta a caixa!'], ['u', 'Estou na frente dele, vou tirar o pé.'], ['u', 'Encosta na guia, encosta!']],
  baixa: [['u', '{un} fora de combate {via}. Estou inteiro, o carro não.'], ['c', 'Perdemos uma viatura {via}. Alguém assume a ponta.'], ['u', 'Rodei, rodei! {un} fora.'], ['u', 'Viatura parada {via}, radiador já era.'], ['c', 'Mais uma. Quem vai explicar isso para o contribuinte?']],
  perdeu: [['u', 'Perdi o visual {via}.'], ['u', 'Central, sumiu. Último ponto: {via}, {sent}.'], ['u', 'Cadê ele? Estava bem aqui {via}.'], ['c', 'Sem contato visual. Vasculhem {bairro}.'], ['u', 'Negativo no visual. Deve ter apagado os faróis.']],
  busca: [['c', 'Continuem a busca {bairro}. Ele não foi longe.'], ['u', '{un} varrendo as paralelas.'], ['u', 'Nada {via}. Vou dar mais uma volta.'], ['c', 'Olhem postos e garagens {bairro}.'], ['u', 'Cidadão diz que viu {carro} passar voando. Grande ajuda.'], ['u', 'Silêncio {via}. Silêncio demais.']],
  achou: [['u', 'Achei! {via}, {sent}!'], ['u', 'Contato visual {via}. Retomando.'], ['u', 'Olha ele aí! {un} na cola, {via}.'], ['c', 'Suspeito localizado {via}. Todas as unidades, {sent}.']],
  escapou: [['c', 'Encerrar acompanhamento. Suspeito evadiu-se {bairro}.'], ['u', 'Central, perdemos. Pode anotar mais uma para ele.'], ['c', 'Todas as unidades, voltem à ronda. Fica para a próxima.'], ['c', 'Ocorrência encerrada sem detenção. Relatórios na minha mesa.']],
  pego: [['u', 'Suspeito detido {via}. Motor desligado.'], ['u', 'Acabou. {un} com o condutor sob custódia {via}.'], ['c', 'Suspeito detido {bairro}. Bom trabalho. Chamem o guincho.'], ['u', 'Mão no volante e chave no painel. Pegamos.']],
  cercado: [['u', 'Está cercado. Desce do carro!'], ['u', 'Fecha, fecha! Não deixa sair!'], ['u', 'Parou {via}. Encosta todo mundo.']],
  infracao: [['c', 'Denúncia de direção perigosa {via}. Unidade mais próxima, verifique.'], ['u', '{un}: {carro} a {vel} {via}. Vou ficar de olho.'], ['c', 'Moradores reclamam de racha {bairro}. Alguém passa lá.']],
  contramao: [['u', 'Está na contramão {via}! Cuidado aí!'], ['u', 'Contramão! Ele vai matar alguém!'], ['c', 'Suspeito na contramão {via}. Abram o trânsito.']],
};
export const RADIO_TOPICS = Object.keys(L);
const MASC = /^(Túnel|Cais|Mirante|Acesso|Autódromo|Viaduto|Morro|Porto|Bairro|Centro|Campo|Largo|Beco)/;
const no = n => (MASC.test(n) ? 'no ' : 'na ') + n;

/** Para onde o carro aponta, em palavras: o próximo bairro naquela direção ou o ponto cardeal. */
export function headingName(world, x, z, dx, dz) {
  const here = world.districtAt(x, z).id; for (const d of [500, 900, 1400]) { const t = world.districtAt(x + dx * d, z + dz * d); if (t.id !== here) return t.name; }
  return Math.abs(dx) > Math.abs(dz) ? dx > 0 ? 'leste' : 'oeste' : dz > 0 ? 'sul' : 'norte';
}

export class Radio {
  constructor(world, rng) { this.world = world; this.rng = rng; this.last = {}; this.quiet = 0; this.pending = null; this.place = ''; }
  update(dt) { this.quiet -= dt; }
  /** Fala sobre um assunto, se a rede estiver livre (pri fura a fila). subj: veículo do suspeito. → evento { type:'radio', from, unit, text, topic } ou null */
  say(topic, subj, unit = 'Rubro 12', pri = 0) {
    if (this.quiet > (pri ? 1.2 * (2 - pri) : 0)) return null; const list = L[topic], prev = this.last[topic] || (this.last[topic] = []); let k = this.rng.int(0, list.length - 1); for (let n = 0; n < list.length && prev.includes(k); n++) k = (k + 1) % list.length;
    prev.push(k); if (prev.length > Math.min(4, list.length - 1)) prev.shift(); const w = this.world, x = subj.pos[0], z = subj.pos[2], r = w.network.nearest(x, z, subj.pos[1] + 1, 80), sp = Math.hypot(subj.vel[0], subj.vel[2]), dx = sp > 3 ? subj.vel[0] / sp : -Math.sin(subj.yaw), dz = sp > 3 ? subj.vel[2] / sp : -Math.cos(subj.yaw);
    const via = r ? no(r.edge.name) : 'fora da pista', bairro = no(w.districtAt(x, z).name), car = CAR_BY_ID[subj.carId], carro = 'um ' + (car ? car.name : 'carro preparado'), cap = s => s[0].toUpperCase() + s.slice(1);
    const text = cap(list[k][1].replace('{via}', via).replace('{via}', via).replace('{bairro}', bairro).replace('{Bairro}', cap(bairro)).replace('{sent}', 'sentido ' + headingName(w, x, z, dx, dz)).replace('{carro}', carro).replace('{Carro}', cap(carro)).replace('{vel}', String(Math.max(30, Math.round(sp * 3.6 / 10) * 10))).replace('{un}', unit));
    this.quiet = 2.2 + text.length * .045; return { type: 'radio', from: list[k][0] === 'c' ? 'central' : 'unidade', unit: list[k][0] === 'c' ? 'Central' : unit, text, topic };
  }
}
