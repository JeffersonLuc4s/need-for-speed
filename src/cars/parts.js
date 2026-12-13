// Catálogo de peças visuais (dados). A geometria está em models/kits.js e models/addons.js; as rodas em wheels.js; os vinis em vinyls.js.
import { RIM_DESIGNS } from './wheels.js';
import { VINYLS } from './vinyls.js';

const list = rows => rows.map(([name, price = 0, minRep = 0, desc = ''], id) => ({ id, name, price, minRep, desc }));
const color = (id, name, price, minRep) => ({ id, name, price, minRep, color: id });

/**
 * Cada opção: { id, name, price, minRep, desc? }. id é o valor gravado em `custom` (inteiro; nas cores de néon, o próprio '#rrggbb' ou null;
 * nos tipos de pintura, a chave 'solida'|'metalica'|…). Preço 0 = original.
 */
export const PART_OPTIONS = {
  rims: RIM_DESIGNS.map((r, id) => ({ id, name: r.name, price: r.price, minRep: r.minRep })),
  bumperF: list([['Original'], ['Lábio Esporte', 350, 0, 'Uma aba discreta rente ao chão.'], ['Boca de Rua', 900, 200, 'Entrada central larga e faróis auxiliares.'], ['Três Cortes', 1600, 1200, 'Rasgos verticais e aletas de fibra.'], ['Divisor de Pista', 2900, 3500, 'Boca inteira, divisor em fibra e tirantes.'], ['Mandíbula', 4200, 7000, 'O maior para-choque que passa na lombada. Quase.']]),
  bumperR: list([['Original'], ['Aba Traseira', 350], ['Difusor', 1100, 600, 'Painel escuro com duas aletas.'], ['Saída Dupla', 1900, 2000, 'Respiros laterais e difusor de três aletas.'], ['Difusor de Pista', 3300, 5000, 'Quatro aletas fundas em fibra.']]),
  skirts: list([['Original'], ['Lâmina', 300], ['Saia de Rua', 850, 300], ['Prancha de Pista', 1700, 2200, 'Prancha em fibra com aleta vertical.'], ['Alargado Parafusado', 3600, 4500, 'Para-lamas largos presos por fora.'], ['Alargado Rubro', 5800, 9000, 'Para-lamas moldados na lata.']]),
  spoiler: list([['Original'], ['Lábio', 300], ['Rabo de Pato', 700, 100], ['Ponte', 950, 400], ['Asa de Rali', 1500, 1000], ['Asa GT', 2400, 2500], ['Asa Dupla', 2900, 3500], ['Pescoço de Cisne', 4100, 6000], ['Chapa de Arrancada', 1800, 1500], ['Aba de Teto', 650, 100], ['Alça', 1900, 1800], ['Bandeja', 2200, 2400], ['Sem Aerofólio', 150]]),
  hood: list([['Original'], ['Ressalto', 600, 100], ['Tomada Central', 1100, 600], ['Narinas', 1500, 1500], ['Fibra Ventilada', 2800, 3500], ['Torre', 3300, 4500, 'Para deixar claro o que mora embaixo.'], ['Fibra Lisa', 1900, 1200]]),
  roof: list([['Original'], ['Tomada de Teto', 800, 800], ['Aletas de Vórtice', 650, 500], ['Barra de Faróis', 1200, 1800], ['Teto de Fibra', 2600, 3200]]),
  exhaust: list([['Original'], ['Canhão', 400], ['Ponteira Dupla', 650, 200], ['Quádrupla', 1300, 1500], ['Central', 1700, 2200], ['Saída Lateral', 2100, 3000], ['Titânio Azulado', 3200, 5000]]),
  mirrors: list([['Original'], ['Esporte', 300], ['Lâmina de Fibra', 850, 1200], ['Corrida', 600, 600]]),
  rideHeight: list([['Original'], ['Rebaixado', 400], ['Colado', 900, 500], ['No Chão', 1600, 1800]]),
  rimSize: list([['Aro de fábrica'], ['+1 polegada', 400], ['+2 polegadas', 900, 600], ['+3 polegadas', 1700, 2000]]),
  neon: [{ id: null, name: 'Sem néon', price: 0, minRep: 0, color: null }, color('#ff2b2b', 'Vermelho Faixa', 900, 400), color('#00e0ff', 'Ciano', 900, 400), color('#2a5cff', 'Azul Porto', 900, 400), color('#8a3dff', 'Violeta', 1100, 800), color('#ff2fb0', 'Rosa Choque', 1100, 800), color('#35ff6a', 'Verde Ácido', 1100, 800), color('#ffb020', 'Âmbar', 1300, 1200), color('#f4f6ff', 'Branco Lua', 1600, 2000)],
  paintTypes: [['solida', 'Sólida', 250, 0], ['metalica', 'Metálica', 500, 0], ['perolada', 'Perolada', 1400, 1500], ['fosca', 'Fosca', 1800, 2500], ['cromada', 'Cromada', 5200, 8000]].map(([id, name, price, minRep]) => ({ id, name, price, minRep })),
  vinyls: VINYLS.map((v, id) => ({ id, name: v.name, price: v.price, minRep: v.minRep })),
};

/** Opção por campo e id, ou undefined. */
export const partOption = (slot, id) => PART_OPTIONS[slot]?.find(o => o.id === id);
/** Cores sugeridas para pintura, vinil e rodas (a interface aceita qualquer cor). */
export const PAINT_COLORS = ['#c8202c', '#ff3b1f', '#d8541c', '#f08a12', '#f0c419', '#e0e23a', '#5fb52a', '#0d7a52', '#0fa3a3', '#39a7e0', '#1d58c4', '#142a7a', '#4a2a9c', '#8a2fa0', '#e0438f', '#6e1423', '#5a3a26', '#b59a6a', '#f2f3f0', '#d9dde2', '#8b9098', '#4a4e55', '#1b1d21', '#08090b'];
