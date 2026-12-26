import '@fontsource/bebas-neue';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource-variable/inter';
import './styles.css';
import './mobile.css';
import './fase4.css';

// /visor abre el visor de desarrollo (sin menú ni partida). El resto, el juego normal.
const path = location.pathname.replace(/\/+$/, '');
const isVisor = path === '/visor' || new URLSearchParams(location.search).has('visor');

if (isVisor) {
  document.title = 'MachOne — Visor';
  import('./visor.js')
    .then((m) => m.initVisor())
    .catch((err) => {
      console.error('[visor]', err);
      const box = document.createElement('pre');
      box.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;background:#04101b;color:#ff9c90;font:14px monospace;white-space:pre-wrap;z-index:99999';
      box.textContent = 'No se pudo abrir el visor: ' + ((err && err.message) || err);
      document.body.appendChild(box);
    });
} else {
  import('./app.js').then((m) => m.init());
}
