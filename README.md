# MachOne

Juego web de combate de jets en el navegador, inspirado en *Air Dominance* / *Last Squadron* (Gamelarp). Three.js + Vite + WebGL 2, todo el arte generado por código (modelos, texturas, cielos, ciudades, portaviones y efectos). Funciona en móvil y en PC, con calidad gráfica automática (alta / media / baja) y sonido opcional.

## Cómo jugar

```bash
npm install
npm run dev      # http://localhost:3000 (descarga los modelos GLB si faltan)
npm run build    # dist/ (prebuild descarga y verifica los GLB)
npm test         # pruebas (vitest)
```

Para el online, copia `.env.example` a `.env.local` y rellena `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY` (clave publishable de Supabase). Sin esas claves el resto del juego funciona igual; solo se desactiva el botón de salas.

## Controles

| Acción | PC | Táctil |
| --- | --- | --- |
| Mirar / virar | Ratón (con clic en la pantalla queda fijado en el centro: atrás sube, adelante baja, lados inclinan) | Arrastrar el dedo en la pantalla |
| Cabeceo | W / S o ↑ / ↓ | Stick izquierdo: arriba / abajo |
| Alabeo | A / D o ← / → | Stick izquierdo: izquierda / derecha |
| Guiñada | Q / E | Botones Q / E |
| Acelerador | Shift (subir) / Ctrl (bajar) | Botones + / − |
| Postquemador | Espacio (o mantener Shift arriba) | Botón AB |
| Aerofreno | B | Botón FRENO |
| Cañón | Clic izquierdo o J | Botón CAÑÓN |
| Misil (con fijado) | Clic derecho o X | Botón MISIL |
| Bengalas | F | Botón BENG. |
| Cambiar objetivo | C o Tab | Botón OBJ |
| Vista cabina / persecución | V | Botón VISTA |
| Pausa | P o Esc | Botón ❚❚ |
| Sonido | M | Botón de sonido en Opciones |

Ajustes en **Opciones**: indicativo, sonido sí/no, calidad gráfica (Automática, Alta, Media, Baja), sensibilidad y eje Y invertido. El cambio de calidad se aplica al momento, sin salir de la partida (también desde la pausa). También puedes forzar la calidad con `?calidad=alta`, `?calidad=media` o `?calidad=baja` en la URL.

## Modos

- **Campaña**: 12 misiones (patrulla, interceptar, ataque a tierra, carrera y duelo final) por Japón, Nueva York de día y de noche, la tormenta del Pacífico y el Cañón Rojo. Se desbloquean en orden y el progreso se guarda en el navegador.
- **Duelo rápido**: contra bots en Japón, Nueva York (día / noche) o tormenta. Eliges dificultad, nº de rivales y caza.
- **Carreras**: 4 circuitos de puertas (Japón, Nueva York, Nueva York de noche y Cañón Rojo) con 1, 3 o 5 rivales.
- **Hangar**: 12 cazas con estadísticas y aspecto propios.
- **Online con amigos**: salas de hasta 8 pilotos con código de 6 caracteres o enlace directo (`?sala=CODIGO`). Duelo (primero en llegar a 5, 8 o 12 derribos) o carrera (circuito compartido, generado de forma determinista a partir del código). El anfitrión es el primer piloto que entra y decide modo, zona y cuándo empezar.

## Escenarios

- **Japón**: portaviones con catapulta, bahía de Tokio, ciudad con Tokyo Tower y Monte Fuji al fondo, al atardecer.
- **Nueva York**: Manhattan, One WTC, puentes colgantes, río Hudson y versión nocturna con ventanas encendidas.
- **Cañón Rojo**: cañón de roca roja con río y puertas de carrera.
- **Tormenta**: nubes densas, torre de nube, lluvia y rayos.

## Inmersión y rendimiento

- **Efectos de vuelo**: vapor en las puntas de ala y cono transónico al maniobrar fuerte, postcombustidor con núcleo y diamantes de choque, trazadoras (cruz de quads alineados con la velocidad), impactos con chispas, explosiones con flash, núcleo incandescente, bola de fuego, humo, ascuas, restos y doble onda de choque, humo y fuego en el avión dañado, rocío de mar o polvo al volar bajo, y fogonazos en la boca del cañón.
- **Cámara y sonido**: sacudida por velocidad, postcombustidor, disparos, daños y explosiones cercanas; motor, viento, compresor, cañón, misil, explosión y avisos procedurales con WebAudio.
- **Cabina**: asiento, palanca, gases, pedales, asa de eyección, luces de aviso vivas, MFD de radar y mapa táctico, pantalla de radio con datos reales (misión, rumbo, velocidad, altitud, tiempo, objetivo), desgaste, cristal con reflejos del cielo y suciedad en los bordes, y fogonazo cálido en el cristal al derribar.
- **Mundo**: nubes en capas con billboards instanciados (3 draw calls por capa), niebla por chunks, reflejos de cielo en `scene.environment`, y espuma/brillo solar suavizados en el mar, con rizo fino cerca de la cámara; terreno con textura de grano y relieve sin más triángulos.
- **LOD y draw calls**: las piezas estáticas de cada caza se fusionan por material al construirlo (de ~80 mallas a ~15), el tren se oculta al retraerse, y en los GLB remotos el interior solo se dibuja por debajo de 950 m.

## Créditos de modelos 3D

Los aviones de los **demás pilotos en el online** usan modelos GLB reales (con cabina interior: asiento, panel y pantalla). La cabina y el avión del jugador siguen siendo procedurales.

- **"Fighter Jets" by vinish.dev (https://vinish.dev/free-3d-models/fighter-jets), CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/).
- Cambios hechos para MachOne: escala al tamaño de cada caza, giro para mirar al morro, recorte del tren de aterrizaje y tinte de librea enemiga. Los GLB no se guardan en git: `npm run models` (y el `prebuild` de Vercel) los descarga a `public/models/` desde el CDN de vinish.dev y comprueba tamaño y SHA-256 (`scripts/fetch-models.mjs`). Son GLB sin texturas externas, de 131 a 460 KB, y se cargan bajo demanda.
- El intento con el F-15 de Innerscene (CC0) se descartó: su descarga pública devuelve un archivo señuelo, no el modelo.

## Estructura

```
src/
  main.js, app.js       arranque, pantallas, bucle, online, táctil
  core/                 rng, formato, almacenamiento, entrada (ratón/teclado/táctil)
  audio/audio.js        sonido procedural con WebAudio (opcional)
  game/
    aircraft.js         12 cazas y estadísticas
    flight.js           física de vuelo, postquemador, pérdida
    jetmodel.js         modelo 3D de caza por código
    remotemodel.js      carga los GLB reales de los pilotos remotos (online)
    remotemap.js        mapa avión -> GLB y crédito CC BY
    cockpit.js          cabina, MFD (radar y mapa), HUD en cristal, espejos
    effects.js          partículas, explosiones, trazadoras, bengalas
    renderer.js         renderer + postprocesado (ACES, bloom)
    session-base.js     simulación: clase base (constructor, vuelo, armas, daño, cuentas)
    session-rest.js     mixin de sesión: bots, online, puertas, cámara, estelas, cabina
    session.js          sesión completada con los aviones GLB de los pilotos remotos
    missions.js         campaña, duelos, carreras
    course.js           circuitos deterministas de puertas
    showcase.js         fondo animado de los menús
  world/                texturas, cielo, mar, nubes, terreno, edificios, portaviones y mapas
  net/                  cliente Supabase, sala (Broadcast + Presence), protocolo
  ui/                   HUD 2D y utilidades de lienzo
tests/                  pruebas de física, protocolo, misiones, circuitos e inmersión
```

## Online (arquitectura)

Se usa Supabase Realtime con canales públicos `machone:room:<CÓDIGO>` (Broadcast + Presence, sin tablas ni backend propio):

- **Presence** mantiene la lista de pilotos (nombre, caza, hora de entrada) y el anfitrión (el más antiguo).
- **Broadcast** envía la configuración del lobby, la salida, el estado de cada avión (10 veces por segundo), impactos (`hit`), derribos (`kill`) y llegadas (`fin`). El daño lo aplica el cliente del objetivo.
- El circuito de las carreras online se genera con una semilla derivada del código, así todos vuelan el mismo.

## Publicación

- Repositorio: https://github.com/diegoag7356/machone
- Producción: https://machone-theta.vercel.app (la URL `machone.vercel.app` es de otro proyecto; los enlaces de sala usan el dominio desde el que se abre el juego)
