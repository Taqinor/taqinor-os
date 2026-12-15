/**
 * P1 (page publique) — remet le sélecteur de type de toit (`lib/roofTypeSelect`, propriétaire des puces `[data-rooftype]`)
 * d'accord avec le type du pan AFFICHÉ. Il garde son propre état ; « Voir », un chargement, l'hydratation d'un document et
 * l'annulation écrivent `roofType` de l'outil sans l'en informer : le clic sur l'autre puce tombait alors dans « déjà ce
 * type » — la puce s'allumait, rien ne changeait, aucun refus. Atelier ERP : pas de sélecteur, rien à faire.
 *
 * `select.set` notifie l'abonné de l'outil (`setRoofType`), qui sort aussitôt car `roofType` vaut déjà ce type : aucun
 * re-pavage, aucun garde de pan existant déclenché par un simple reflet.
 */
import type { RoofType, RoofTypeSelect } from '../../lib/roofTypeSelect';

export function refleterTypeDeToit(select: Pick<RoofTypeSelect, 'get' | 'set'> | undefined, roofType: RoofType): void {
  if (select && select.get() !== roofType) select.set(roofType);
}
