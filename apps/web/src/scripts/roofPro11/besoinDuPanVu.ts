/**
 * « Voir » un pan ne change jamais le mode de son besoin (auto ou à la main).
 *
 * Charger un pan relance le calcul ; pendant ce calcul, la consommation (`applyConsumptionToSizing`) peut figer le besoin
 * (`neededAuto = false`) dès que la facture dicte un nombre différent de celui du pan. Ce gel appartient à un geste de la
 * personne, jamais au simple fait de regarder le pan : un besoin automatique le reste. Le nombre affiché, lui, reste celui
 * que la facture dérive tant que le mode est automatique.
 */
export function modeDuBesoinApresChargement(etaitAuto: boolean, estAutoApres: boolean): boolean {
  return etaitAuto ? true : estAutoApres;
}
