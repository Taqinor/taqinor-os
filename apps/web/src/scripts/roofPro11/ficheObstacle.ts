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

/** D-C — amène la fiche en haut de SA zone qui défile (tiroir, colonne) : jamais `scrollIntoView`, qui ferait aussi glisser
 *  la coque quand le tiroir est replié au téléphone. Déjà visible, ou sans zone qui défile : rien ne bouge. */
export function montrerFiche(fiche: HTMLElement | null): void {
  const fenetre = fiche?.ownerDocument.defaultView;
  if (!fiche || fiche.hidden || !fenetre) return;
  for (let zone = fiche.parentElement; zone; zone = zone.parentElement) {
    if (!/auto|scroll/.test(fenetre.getComputedStyle(zone).overflowY) || zone.scrollHeight <= zone.clientHeight) continue;
    const [f, z] = [fiche.getBoundingClientRect(), zone.getBoundingClientRect()];
    if (f.top < z.top || f.bottom > z.bottom) zone.scrollTop += f.top - z.top;
    return;
  }
}
