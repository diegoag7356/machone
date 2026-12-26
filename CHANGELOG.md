# CHANGELOG — noche del 25 al 26 de diciembre de 2026

Resumen breve de lo hecho en `main`. Ordenado de lo más antiguo a lo más reciente.

## 25/12 (tarde): mundo Harpia Voronoi y gráficos PBR
- Mundo Harpia Voronoi (heightmap real 257×257, biomas, `groundY`), integrado en misiones, carreras, showcase, cabina y online (`a622f10`, `4e12db6`, `0544e64`, `c9b52d4`, `a93a19e`).
- Terreno comprimido por trozos `.partN` y script que genera el heightmap (`9c55461`, `746710d`, `a41abcd`..`215a3c7`).
- Gráficos R6: PBR, cristal transmisivo, bosque instanciado, rayos y gradación (`0966e95`).
- Arreglos de mar (shader) e interfaz de Harpia (`8f1db7b`, `b4c0958`).

## 26/12 (madrugada 00:30–01:32): visor, aviones y circuito propio
- Ruta `/visor`: escena 3D, anillos, panel, exportación JSON y recolocación de anillos (`aaa4bd9`, `eb7ba0f`, `c9ecb0f`, `d9d4c22`..`f7dcbc4`).
- Catálogo de 12 cazas reales con prestaciones y siluetas propias (`cd52625`, `1811b3c`, `2f420d5`, `32bce87`, `4bfe40c`).
- Circuito propio desde JSON del visor, puertas con radio propio, opción de contador de FPS (`0303005`, `84a1647`, `3bb92b1`, `e1ac7d6`).

## Fase 5 (01:45–01:55): móvil legible y ligero
- Opción de tamaño de controles táctiles, HUD con más contraste, mira en el visor y panel táctil usable en 390 px, calidad baja más ligera, sin MSAA en móvil (`d790f98`..`e511546`).

## Fase 6 (02:04–02:21): rendimiento y ayuda táctil
- Ayuda de controles táctiles la primera vez y opción para releerla (`1289d7b`, `49c6b85`, `73195e6`).
- Menos draw calls: portaaviones, torres, cabina y cazas fusionados por material, escenarios perezosos en la primera carga (`a2d71dd`..`167e76f`).
- Foco del anillo en el visor corregido (`e3c6f2d`, `9dfa2c3`).

## Fase 7 (02:38–03:09): rendimiento en combate y HUD
- Trazadoras instanciadas, tripulación instanciada, presupuesto de efectos en baja, escenarios asíncronos por mapa (`7f7d689`..`0fa8a0c`).
- Arreglos: creador de Japón, `toLowerCase`, cámara de catapulta negra al salir (`dec2b0e`, `057d5c6`, `3c78636`).
- HUD: RUMBO arriba al centro, avisos de misil/fijado por encima de los botones táctiles (`5ff5822`, `42bf881`).

## Fase 8 (03:22–03:24): look, auto-degrade y online
- Pasada visual barata (cielo, mar, luz cálida) sin mallas nuevas (`98c695b`).
- Auto-degrade con margen de calentamiento y tercer paso de resolución (`1f5311b`).
- Online: al salir un jugador se quita su avión, se avisa al resto y el anfitrión siguiente hereda la sala (`fd75ccb`).
- Marcadores de objetivo apartados del bloque de estado del HUD (`b1335aa`).

## Fase 9 (03:37–04:04): vuelo, resumen y calidad baja
- Giro desde el banqueo, pérdida de sustentación al tirar fuerte, viento lateral, postquemador con más cuerpo (`3de61bb`, `fc5b513`).
- Joystick táctil solo manda cabeceo y alabeo (`fc5b513`).
- Resumen de partida legible en móvil (carrera y duelo, también en horizontal) con puntos y derribos (`5a0d9c7`, `c524455`, `1ab5d06`, `a4a4cb9`).
- Equilibrio de pérdida y timón (`9907765`).

## Fase 10 (04:11–04:12): pérdida, sonido y sensibilidad táctil
- Pérdida con morro que cae claro y recuperación al soltar; aviso «PÉRDIDA» en el HUD (`b7f7c8d`).
- Sonido: viento según velocidad, paso de misil, explosión lejana con retardo (`c84a9c5`).
- Sensibilidad del joystick táctil (Suave / Normal / Rápida) guardada en Opciones (`b7f7c8d`, `c84a9c5`).

## Fase 11 (04:27): sensibilidad y disparo con ratón
- Sensibilidad táctil dentro del tope del eje: Suave 0,6 / Normal 0,8 / Rápida 1,0 (`727359e`).
- Corrige el disparo con ratón (`input.mouseFire`) (`109baa0`).

## Fase 12 (26/12, cierre): repaso y changelog
- Comprobaciones finales en navegador (disparo con ratón y táctil, auto-degrade, regresiones, visor) y este `CHANGELOG.md`.
- Verificado en `109baa0`: `npm test` 60/60, `npm run build` correcto, deploy de producción listo.

## Fase 13 (cierre): revisión visual de los 12 cazas
- Materiales de los cazas: plano metálico con reflejo del entorno y mapa de desgaste también de rugosidad (manchas, regueros, juntas de panel y remaches) en cuerpo, acento, trim y toberas (`25433e9`).
- Cabina: marcos de la cúpula y largueros más gruesos y cristal más claro (`25433e9`).
- Silueta afinada en los tres peores (F-22 `fantasma`, Su-57 `espectro`, J-20 `arpia`): colores con más contraste, morro con caída, doble deriva más alta y girada, canards más grandes en el J-20 (`25433e9`).
- Capturas antes/después de los tres y tiras de los 12 en `shots/f13-*`.

## Fase 14 (cierre): visor más cerca y repaso en vuelo
- Visor: distancia por defecto de la cámara `len × 2,0` (antes `len × 2,7`), con tope 28–60; los 12 cazas se ven más grandes de entrada y sin recortes (`5fe4a1`).
- Repaso en vuelo y en calidad baja: persecución y cabina sin metal negro ni quemado (en la captura de persecución, ningún píxel del caza por encima de 245 de brillo; máximo 234). Sin cambios de código.
- Capturas nuevas en `shots/f14-*` y tira final `shots/f14-tira-12-visor.png`.

## Fase 16 (26/12): Harpia más grande y con picos más altos
- Heightmap ampliado de 257×257 a 513×513. `scripts/harpia-expand.mjs` expande el terreno original (trozos delta por filas + brotli de `data/`) y `scripts/prepare-harpia.mjs` genera `public/worlds/harpia-terrain-voronoi-513.bin` en el build; `scripts/expand-harpia.mjs` permite volcarlo también a trozos `data/harpia-terrain-voronoi-513.delta.br.partN` (3600 bytes, mismo formato). El centro 257×257 es el terreno original celda a celda; alrededor se extiende la misma tesela Voronoi (periódica, sin costura) fundida con una copia desplazada de sí misma.
- Mundo 2× por lado (4× superficie): 200×200 unidades de heightmap × `SCALE` 8 = 1600×1600 m (antes 800×800 m). `HARPIA_SIZE` 513, `HARPIA_X0/X1/Z0/Z1` ±100, `HARPIA_URL` al `.bin` nuevo.
- Escala vertical estirada al doble: `HARPIA_MAX_Y` 22 → 44, pico máximo 352 m (antes 176 m), con la misma forma de valles y macizos. Colores (arena, roca, nieve, verde) ajustados a la nueva altura.
- Ajustes al mundo nuevo: `spawn` (0, 640, 380), `bounds` de sala `{ x: 900, zMin: -900, zMax: 900 }`, base del avión en el menú, circuito de carrera y anillos de «Vuelta a Harpia» (`public/circuitos/harpia-vuelta.json`: radio ×1,8, altura 600 m), radar de cabina y textos del menú.
- Mismos triángulos y draw calls: el terreno sigue siendo una sola malla con los mismos `terrainSeg` por calidad. Pruebas nuevas del heightmap, centro conservado, costura, anillos y puertas en `tests/harpia-world.test.js`.
