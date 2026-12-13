// Ponto de entrada: confere requisitos, cria a aplicação e mostra falhas de forma legível.
import { App } from './game/app.js';

function fail(title, text, retry = true) {
  const box = document.getElementById('falha'); box.dataset.on = '';
  box.querySelector('h1').textContent = title; box.querySelector('p').textContent = text;
  if (retry && !box.querySelector('button')) { const b = document.createElement('button'); b.textContent = 'Recarregar'; b.onclick = () => location.reload(); box.append(b); b.focus(); }
}

async function start() {
  const canvas = document.getElementById('tela');
  const app = new App({ canvas, uiRoot: document.getElementById('ui'), hudRoot: document.getElementById('hud'), onFatal: fail });
  if (new URLSearchParams(location.search).has('dev')) window.app = app;
  try { await app.boot(); } catch (e) {
    console.error(e);
    if (String(e.message).includes('WEBGL2')) fail('Placa de vídeo sem WebGL 2', 'O navegador não liberou o WebGL 2. Atualize o navegador e o driver de vídeo, ou ative a aceleração por hardware nas configurações, e tente de novo.');
    else fail('Motor não pegou', 'Algo falhou ao carregar o jogo. Seu progresso salvo continua guardado. Recarregue a página para tentar de novo.');
  }
}

if (typeof document !== 'undefined') start();
