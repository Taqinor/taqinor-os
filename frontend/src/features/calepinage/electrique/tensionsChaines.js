import { formatNumber } from '../../../lib/format'

/* ACAL619 — la mise en forme française des tensions de chaîne servies par `evaluer-electrique`
   (`chaines[]`, contrat `calepinage_evaluation_electrique.json`). L'écran ne calcule ni ne compare
   rien : les nombres et les drapeaux `voc_froid_conforme` / `vmp_chaud_conforme` / `demarrage_conforme` sont
   ceux du serveur. */

export const volts = (v, decimals = 0) => (v === null || v === undefined ? 'non calculable' : `${formatNumber(v, { decimals })} V`)

/* ELEC-EXPERT — une tension et son seuil, écrits pour la phrase ET le tableau : égaux à l'unité, ils passent à une
   décimale (« 159,6 V » face à « 160,0 V »). Le serveur sert à 0,1 V : s'ils restent égaux alors que la limite est
   manquée, `precision` le dit (jamais « 160,0 V < 160,0 V »). */
export function paireTensions(valeur, seuil, conforme) {
  const decimales = valeur != null && seuil != null && volts(valeur) === volts(seuil) ? 1 : 0
  const paire = { valeur: volts(valeur, decimales), seuil: volts(seuil, decimales) }
  const confondus = conforme === false && valeur != null && paire.valeur === paire.seuil
  return { ...paire, precision: confondus ? 'écart inférieur à 0,1 V' : null }
}

/** Une chaîne dont une tension manque n'est jamais affichée avec un nombre inventé. */
export const estIndeterminee = (c) => c.voc_froid_v == null || c.vmp_chaud_v == null

/* ELEC-EXPERT — `vmp_chaud_conforme` est faux sous le démarrage OU sous le bas de plage MPPT : quand le serveur
   dit le démarrage atteint, le seuil manqué est le bas de plage (jamais « 177 V < démarrage 160 V »). */
export const sousPlageMppt = (c) => c.vmp_chaud_conforme === false && c.demarrage_conforme === true

/** « Chaîne 3 : 12 modules — Voc à froid 594 V / 1 000 V, Vmp à chaud 410 V ≥ démarrage 200 V ». */
export function phraseChaine(c) {
  if (estIndeterminee(c)) {
    return `Chaîne ${c.chaine_affichee ?? c.chaine} : tension non calculable : ${(c.indetermine ?? []).join(' ')}`.trim()
  }
  const voc = paireTensions(c.voc_froid_v, c.voc_froid_limite_v, c.voc_froid_conforme)
  const limite = c.voc_froid_conforme === false
    ? ` (au-dessus de la limite${voc.precision ? `, ${voc.precision}` : ''})` : ''
  const sousPlage = sousPlageMppt(c)
  const vmp = paireTensions(c.vmp_chaud_v, sousPlage ? c.mppt_min_v : c.demarrage_v, c.vmp_chaud_conforme)
  const signe = c.vmp_chaud_conforme === true ? '≥' : c.vmp_chaud_conforme === false ? '<' : null
  let demarrage = ', démarrage non renseigné'
  if (c.demarrage_v != null && signe !== null) {
    const seuil = `${sousPlage ? 'bas de plage MPPT' : 'démarrage'} ${vmp.seuil}`
    const atteint = sousPlage ? `démarrage ${volts(c.demarrage_v)} atteint` : null
    if (vmp.precision) demarrage = `, sous le ${seuil} (${[vmp.precision, atteint].filter(Boolean).join(', ')})`
    else demarrage = ` ${signe} ${seuil}${atteint ? ` (${atteint})` : ''}`
  }
  return `Chaîne ${c.chaine_affichee ?? c.chaine} : ${c.nombre_modules} modules — Voc à froid ${voc.valeur} / ${voc.seuil}${limite}, Vmp à chaud ${vmp.valeur}${demarrage}`
}

/** Les phrases des seules chaînes `numeros` (affectées dans la session), dans l'ordre du serveur. */
export const phrasesChaines = (chaines, numeros) => (Array.isArray(chaines) ? chaines : [])
  .filter((c) => numeros.has(c.chaine)).map(phraseChaine)
