// Codificação de `seed` para KIND.TRAFFIC (puro JS: pode ser importado pelos módulos de mundo).
//   seed = fase(0..31) * 8 + braço(0|1) * 4 + lente(0 verde, 1 amarela, 2 vermelha, 3 âmbar piscante)
// fase = nó * .37 * 16 (mod 32): o mesmo ciclo de World.trafficLight, arredondado a 1/16 de fase (erro máx. 0,4 s).
export const LENS = { green: 0, yellow: 1, red: 2, blink: 3 };
/** @param nodeIdx índice do nó; @param arm posição da aresta em node.edges; @param lens LENS.* */
export const trafficSeed = (nodeIdx, arm, lens) => (Math.round(nodeIdx * .37 * 16) & 31) << 3 | (arm & 1) << 2 | lens;
