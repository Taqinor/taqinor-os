/** La fiche « Obstacle sélectionné » au doigt : ses zones tactiles et sa mise en vue. */

/** D-A — posée par l'outil lui-même : la page publique et l'ERP l'habillent chacun à leur façon (champs de 36 px et moins). */
const REGLE = '@media (pointer: coarse) { #rp9-obs-edit :is(input:not([type="checkbox"], [type="radio"]), select, button), '
  + ':is(#rp9-shade-batiment, #rp11-batiment) :is(input, select, button) { min-height: 44px; } }';

export function poserZonesTactiles(doc: Document): void {
  if (!doc.head || doc.getElementById('rp9-zones-tactiles')) return;
  const style = doc.createElement('style');
  style.id = 'rp9-zones-tactiles';
  style.textContent = REGLE;
  doc.head.appendChild(style);
}
