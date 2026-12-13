// Atalhos das fichas: unidades de farol, neblina, bocas de ar, filetes de led e janelas.
export const proj = (x, y, r = .034) => ({ p: [x, y], r, t: 'proj' });
export const refl = (x, y, r = .045) => ({ p: [x, y], r, t: 'ref' });
export const led = (q, r = .008) => ({ p: q[0], q, r, t: 'bar' });
export const fog = (x, y, r = .045, o = {}) => ({ at: 'f', t: 'lamp', c: [x, y, r], depth: .035, kit: 'f', units: [refl(x, y, r * .8)], ...o });
export const mouth = (p, o = {}) => ({ at: 'f', t: 'grille', tex: 'hex', p, r: .025, depth: .05, kit: 'f', ...o });
/** Janela trapezoidal: base de a até b, topo de d até c. */
export const pane = (a, b, c, d, t = .07, u = .84) => [[a, t], [b, t], [c, u], [d, u]];
