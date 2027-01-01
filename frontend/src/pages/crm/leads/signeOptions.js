// Logique pure du dialogue « Signé » (SigneDialog.jsx), importable par son test.
import { PAS_ARRONDI_DEVIS } from '../../../features/ventes/remise.js'
import { isBattery } from '../../../features/ventes/calc/classification.js'
import { kwcPanneauxOption } from '../../../features/ventes/solar.js'

// TTC d'une ligne : qté × P.U. HT × (1 − remise ligne) × (1 + TVA), au taux de
// la ligne s'il est défini, sinon le taux du devis.
function ligneTtc(l, devisTva) {
  const qte = parseFloat(l.quantite) || 0
  const pu = parseFloat(l.prix_unitaire) || 0
  const rem = parseFloat(l.remise) || 0
  const tva = (l.taux_tva != null && l.taux_tva !== '')
    ? (parseFloat(l.taux_tva) || 0)
    : (parseFloat(devisTva) || 0)
  return qte * pu * (1 - rem / 100) * (1 + tva / 100)
}

// ARRONDI-100 — tout total de devis finit par deux zéros (palier inférieur).
// ADVS3 (D-ADVS-4) — à moins d'1 MAD sous une centaine, le TTC y remonte, comme le
// noyau (`montee` faux : devis au niveau de règles < 11, il garde le total reçu).
const auPalier = (ttc, montee) => {
  if (ttc < PAS_ARRONDI_DEVIS) return ttc
  const inferieur = Math.floor(ttc / PAS_ARRONDI_DEVIS) * PAS_ARRONDI_DEVIS
  return montee && inferieur + PAS_ARRONDI_DEVIS - ttc < 1 ? inferieur + PAS_ARRONDI_DEVIS : inferieur
}

// Détail par option d'un devis : puissance et total TTC de chacune, chacune sur
// SES lignes : `variante` tranche, sinon la batterie ne compte qu'« avec ». La
// puissance additionne les watts LUS de chaque panneau ; un watt illisible ne
// donne aucun chiffre. Quand le serveur sert `comparaison_options` (mêmes totaux
// que le PDF), ses totaux priment. À une seule option, toutes les lignes comptent.
export function optionsDetail(devis) {
  const lignes = devis?.lignes ?? []
  if (!lignes.length) return null
  const tva = devis?.taux_tva
  const remGlobale = parseFloat(devis?.remise_globale) || 0
  const factor = 1 - remGlobale / 100
  const canon = devis?.comparaison_options
  const montee = (devis?.regles_calcul ?? 0) >= 11
  const deux = devis?.nb_options === 2
  const ttc = (garde) => auPalier(lignes.filter(garde).reduce((s, l) => s + ligneTtc(l, tva), 0) * factor, montee)
  const ttcAvec = canon?.avec?.ttc != null ? parseFloat(canon.avec.ttc)
    : ttc((l) => !(deux && l.variante === 'sans'))
  const ttcSans = canon?.sans?.ttc != null ? parseFloat(canon.sans.ttc)
    : ttc((l) => (deux && l.variante ? l.variante === 'sans' : !isBattery(l.designation)))
  // Le nom du produit lié, servi sur la ligne, dit le watt qu'une désignation retouchée tait.
  const produits = lignes.filter((l) => l.produit).map((l) => ({ id: l.produit, nom: l.produit_nom }))
  const kwc = (option) => kwcPanneauxOption(
    deux ? lignes : lignes.map((l) => ({ ...l, variante: '' })), option, null, produits)
  return {
    sans_batterie: { ttc: ttcSans, kwc: kwc('sans') },
    avec_batterie: { ttc: ttcAvec, kwc: kwc('avec') },
  }
}
