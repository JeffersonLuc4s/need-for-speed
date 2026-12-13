// Ambientes (hora do dia + clima). Chaves usadas pelos eventos da carreira. Cores lineares, direções apontam PARA o sol/lua.
const env = (o) => ({
  name: '', night: 0,               // 0 dia … 1 noite (postes, janelas e faróis acendem proporcionalmente)
  sunDir: [0.4, 0.7, 0.3], sunColor: [3, 2.8, 2.4], ambientSky: [.35, .45, .6], ambientGround: [.18, .16, .14],
  skyTop: [.12, .28, .6], skyHorizon: [.6, .7, .8], skyGlow: [1, .6, .3], // skyGlow: halo ao redor do sol / da cidade
  fogColor: [.55, .62, .7], fogDensity: .00035, clouds: .4, stars: 0,
  wet: 0,                           // 0 seco … 1 encharcado (reflexo no asfalto)
  rain: 0,                          // intensidade da chuva 0..1
  exposure: 1, bloom: .5, grade: { tint: [1, 1, 1], contrast: 1.05, saturation: 1.05, lift: [0, 0, 0] }, ...o,
});
export const ENVIRONMENTS = {
  noite: env({ name: 'Noite', night: 1, sunDir: [-.4, .75, -.5], sunColor: [.13, .18, .32], ambientSky: [.036, .052, .1], ambientGround: [.034, .026, .022], skyTop: [.003, .008, .026], skyHorizon: [.03, .034, .062], skyGlow: [.2, .098, .04], fogColor: [.05, .04, .046], fogDensity: .0007, clouds: .4, stars: 1, wet: .45, exposure: 1.25, bloom: .9, grade: { tint: [.96, 1, 1.06], contrast: 1.1, saturation: 1.15, lift: [0, .004, .012] } }),
  noite_chuva: env({ name: 'Noite de chuva', night: 1, sunDir: [-.4, .75, -.5], sunColor: [.06, .08, .14], ambientSky: [.04, .055, .09], ambientGround: [.03, .03, .035], skyTop: [.01, .014, .03], skyHorizon: [.07, .06, .085], skyGlow: [.25, .13, .1], fogColor: [.05, .05, .07], fogDensity: .0013, clouds: 1, wet: 1, rain: .8, exposure: 1.3, bloom: 1.1, grade: { tint: [.92, 1, 1.08], contrast: 1.08, saturation: 1.05, lift: [0, .006, .014] } }),
  entardecer: env({ name: 'Entardecer', night: .25, sunDir: [-.8, .22, .35], sunColor: [3.4, 1.7, .7], ambientSky: [.32, .28, .42], ambientGround: [.2, .13, .09], skyTop: [.1, .14, .36], skyHorizon: [1, .5, .24], skyGlow: [1.6, .7, .25], fogColor: [.72, .42, .28], fogDensity: .0005, clouds: .5, wet: .1, exposure: 1, bloom: .7, grade: { tint: [1.06, 1, .92], contrast: 1.1, saturation: 1.12, lift: [.01, .004, 0] } }),
  amanhecer: env({ name: 'Amanhecer', night: .35, sunDir: [.85, .18, -.2], sunColor: [2.4, 1.5, 1.1], ambientSky: [.26, .3, .48], ambientGround: [.14, .12, .13], skyTop: [.08, .16, .4], skyHorizon: [.85, .5, .48], skyGlow: [1.2, .6, .45], fogColor: [.52, .42, .48], fogDensity: .0008, clouds: .4, wet: .3, exposure: 1.1, bloom: .7, grade: { tint: [1, .99, 1.04], contrast: 1.05, saturation: 1.05, lift: [.006, .004, .012] } }),
  dia: env({ name: 'Dia', sunDir: [.45, .72, .4], sunColor: [3.4, 3.1, 2.6], clouds: .35, exposure: .95, bloom: .4, grade: { tint: [1.03, 1, .93], contrast: 1.1, saturation: .98, lift: [0, 0, 0] } }),
  nublado: env({ name: 'Nublado', night: .08, sunDir: [.2, .8, .35], sunColor: [.9, .92, .95], ambientSky: [.55, .6, .68], ambientGround: [.25, .25, .25], skyTop: [.42, .48, .56], skyHorizon: [.66, .7, .74], skyGlow: [.4, .4, .4], fogColor: [.6, .64, .68], fogDensity: .0009, clouds: 1, wet: .5, exposure: .95, bloom: .35, grade: { tint: [1, 1, .97], contrast: 1.1, saturation: .85, lift: [0, 0, 0] } }),
  chuva: env({ name: 'Chuva', night: .3, sunDir: [.2, .8, .35], sunColor: [.4, .43, .48], ambientSky: [.3, .35, .42], ambientGround: [.16, .17, .18], skyTop: [.2, .24, .3], skyHorizon: [.36, .4, .45], skyGlow: [.2, .2, .22], fogColor: [.34, .38, .43], fogDensity: .0018, clouds: 1, wet: 1, rain: 1, exposure: 1.05, bloom: .6, grade: { tint: [.94, 1, 1.04], contrast: 1.08, saturation: .85, lift: [0, .003, .006] } }),
};
export const ENV_KEYS = Object.keys(ENVIRONMENTS);
