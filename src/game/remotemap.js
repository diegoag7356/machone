// Mapa avión -> modelo GLB real (solo para mostrar a otros pilotos en el online).
// Modelos: "Fighter Jets" de vinish.dev (https://vinish.dev/free-3d-models/fighter-jets), CC BY 4.0.
// Se recortan/recolorean para el juego (cambios permitidos por la licencia).

export const REMOTE_MODELS = {
  halcon: 'carrier-jet-fighter.glb',
  lanza: 'tandem-jet-trainer.glb',
  fantasma: 'faceted-stealth-jet.glb',
  relampago: 'multirole-fighter.glb',
  felino: 'swing-wing-fighter-bomber.glb',
  titan: 'straight-wing-attack-jet.glb',
  grifo: 'vtol-jump-jet.glb',
  tifon: 'canard-delta-fighter.glb',
  dardo: 'delta-wing-interceptor.glb',
  aguila: 'multirole-fighter.glb',
  espectro: 'faceted-stealth-jet.glb',
  arpia: 'canard-delta-fighter.glb',
};

export const REMOTE_CREDIT =
  '"Fighter Jets" by vinish.dev (https://vinish.dev/free-3d-models/fighter-jets), CC BY 4.0. ' +
  'Cambios: escala, giro, recorte de tren de aterrizaje y tinte de librea.';

export function remoteModelFor(aircraftId) {
  return REMOTE_MODELS[aircraftId] || REMOTE_MODELS.halcon;
}
