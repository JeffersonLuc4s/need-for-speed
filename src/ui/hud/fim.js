// Como cada prova acaba e o que ela pedia: um só lugar para o aviso do HUD e a tela de resultado dizerem a mesma coisa. Puro JS.

const fmtInt = n => Math.round(n || 0).toLocaleString('pt-BR');
const SOLO = new Set(['contrarrelogio', 'pedagio', 'radar', 'drift', 'fuga']);
const clock = t => { const c = Math.round(Math.max(0, t || 0) * 100), m = Math.floor(c / 6000), s = c % 6000 / 100; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2).replace('.', ',')}`; };
export const modeOf = (res, ev) => res?.mode || ev?.mode || '';
/** Prova sem rivais: não existe colocação, existe meta. */
export const isSolo = (res, ev) => SOLO.has(modeOf(res, ev)) && !(ev?.opponents?.length) && (res?.standings?.length || 1) <= 1;
export const isBusted = res => !!(res?.pursuit?.busted && !res.win);

/** → { kind, tag, title, sub } para a faixa final do HUD. */
export function ending(res, ev) {
  const mode = modeOf(res, ev), time = res.time ? `TEMPO ${clock(res.time)}` : '';
  if (isBusted(res)) return { kind: 'pego', tag: 'CAPTURADO PELA POLÍCIA', title: 'PEGO', sub: '' };
  if (mode === 'eliminacao' && !res.win) return { kind: 'eliminado', tag: 'FORA DA PROVA', title: 'ELIMINADO', sub: `${res.pos}º LUGAR` };
  if (!isSolo(res, ev)) return res.dnf ? { kind: 'eliminado', tag: 'FORA DA PROVA', title: 'TEMPO ESGOTADO', sub: 'Todos já tinham chegado' } : { kind: res.win ? 'chegada' : 'derrota', tag: 'LINHA DE CHEGADA', title: `${res.pos || 1}º LUGAR`, sub: time };
  const g = reached(res, ev);
  if (!res.win) return { kind: 'eliminado', tag: 'FIM DA PROVA', title: res.dnf ? 'TEMPO ESGOTADO' : 'META NÃO ATINGIDA', sub: res.dnf ? '' : g.text };
  return { kind: 'chegada', tag: mode === 'fuga' ? 'PERSEGUIÇÃO ENCERRADA' : 'LINHA DE CHEGADA', title: 'META CUMPRIDA', sub: g.text };
}

const KM = v => `${fmtInt(v)} km/h`, PTS = v => `${fmtInt(v)} pts`, SEC = v => `${(+v || 0).toFixed(1).replace('.', ',')} s`;
/** O que o jogador fez na prova solo: { label, text }. */
export function reached(res, ev) {
  const P = res.pursuit || {}, type = ev?.goal?.type;
  switch (modeOf(res, ev)) {
    case 'contrarrelogio': return { label: 'Seu tempo', text: res.dnf ? 'Não terminou' : clock(res.time) };
    case 'pedagio': return { label: 'Tempo que sobrou', text: res.dnf ? 'Nenhum' : SEC(res.timeLeft) };
    case 'radar': return { label: 'Soma dos radares', text: KM(res.radarSum) };
    case 'drift': return { label: 'Pontos', text: PTS(res.score) };
    case 'fuga': return type === 'recompensa' ? { label: 'Recompensa acumulada', text: `R$ ${fmtInt(P.bounty ?? res.score)}` } : type === 'bloqueios' ? { label: 'Bloqueios furados', text: fmtInt(P.roadblocks) } : type === 'viaturas' ? { label: 'Viaturas fora de combate', text: fmtInt(P.disabled) } : { label: 'Tempo de perseguição', text: clock(P.time ?? res.time) };
    default: return { label: 'Tempo', text: clock(res.time) };
  }
}
/** Meta em uma frase, para provas sem medalha por número. */
export function goalText(ev) {
  const g = ev?.goal || {}, v = g.value, t = { tempo: `Sobreviver ${v} s à perseguição`, recompensa: `Acumular R$ ${fmtInt(v)} de recompensa`, bloqueios: `Furar ${v} bloqueios`, viaturas: `Tirar ${v} viaturas de combate` }[g.type];
  return t ? t + (g.escape ? ' e despistar' : '') : 'Despistar a polícia';
}
/** Degraus de medalha da prova solo, do ouro ao bronze: [{ m, text }]; vazio se o modo não tem. */
export function medalSteps(res, ev) {
  const M = res.medals, mode = modeOf(res, ev);
  if (mode === 'fuga') return [{ m: 3, text: 'Dano abaixo de 35%' }, { m: 2, text: 'Dano abaixo de 70%' }, { m: 1, text: 'Cumprir a meta' }];
  if (!Array.isArray(M) || M.length !== 3) return [];
  const f = { contrarrelogio: v => `Até ${clock(v)}`, pedagio: v => v > 0 ? `Sobrar ${SEC(v)}` : 'Chegar a tempo', radar: KM, drift: PTS }[mode];
  return f ? [3, 2, 1].map(m => ({ m, text: f(M[m - 1]) })) : [];
}
/** Progresso da meta no HUD ("R$ 3.200 / R$ 6.000"); vazio quando número não ajuda (posição, "despiste"). */
export function goalProgress(g) {
  if (!g || g.target == null || g.unit === 'º' || (g.target === 1 && !g.unit)) return '';
  if (g.unit === 'R$') return `R$ ${fmtInt(g.value)} / R$ ${fmtInt(g.target)}`;
  if (g.unit === 's' && g.medals) return `${['', 'Prata', 'Ouro'][Math.max(0, (g.medal || 0) - 1)] || 'Bronze'} até ${clock(g.target).slice(0, -3)}`; // contrarrelógio: medalha que ainda dá para levar
  return `${fmtInt(g.value)} / ${fmtInt(g.target)}${g.unit ? ' ' + g.unit : ''}`;
}
