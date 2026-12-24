import { formatNumber } from '../../../lib/format'

/* ============================================================================
   Maquettes Électrique / Schéma (22/11) — CE QUE LA CARTE ET LE SCHÉMA DISENT DU RACCORDEMENT.
   ----------------------------------------------------------------------------
   Lu sur `GET resultat/` (contrat `calepinage_resultat.json`) : la table d'affectation SERVIE
   (`electrique.affectation[]`, avec `couleur_chaine`), l'onduleur dimensionné
   (`electrique.onduleurs[]`) et le cheminement mesuré (`troncons`, CALX228). Aucun chiffre
   n'est inventé : une grandeur que le serveur ne sert pas rend `null`, et l'écran OMET la case.
   ========================================================================== */

const nb = (v, decimals = 0) => formatNumber(v, { decimals, locale: 'fr' })
const estNombre = (v) => typeof v === 'number' && Number.isFinite(v)

/** L66R-G1-02 (lot 67) — la conception servie est EN RECALCUL (`resultat/` › `conception.en_recalcul` : périmée ET sa
    relance en file ou en cours) : les chaînes et l'onduleur servis sont ceux de l'ancienne version et vont changer sans
    geste ; l'écran ne les montre pas. Clé absente ou illisible : faux (rien n'est supposé). */
export function conceptionEnRecalcul(resultat) {
  return resultat?.conception?.en_recalcul === true
}

/** Les chaînes de la table servie : `[{chaine, nombre, couleur, mppt}]`, rangées par numéro de chaîne
    (F3 : la table servie les donne dans l'ordre des modules — « Chaîne 3, 1, 4, 2 » sur la carte). */
export function chainesServies(resultat) {
  const lignes = resultat?.electrique?.affectation
  if (!Array.isArray(lignes)) return []
  const parChaine = new Map()
  for (const ligne of lignes) {
    if (!ligne || ligne.chaine == null) continue
    const cle = String(ligne.chaine)
    if (!parChaine.has(cle)) {
      parChaine.set(cle, {
        chaine: ligne.chaine,
        ...(ligne.chaine_affichee != null ? { chaineAffichee: ligne.chaine_affichee } : {}),
        nombre: 0,
        couleur: typeof ligne.couleur_chaine === 'string' && ligne.couleur_chaine ? ligne.couleur_chaine : null,
        mppt: ligne.mppt ?? null,
      })
    }
    parChaine.get(cle).nombre += 1
  }
  return [...parChaine.values()]
    .sort((a, b) => Number(a.chaine) - Number(b.chaine) || String(a.chaine).localeCompare(String(b.chaine)))
}

/** « 2 × 6 panneaux » (chaînes égales) ou « 6 + 5 panneaux » ; `null` sans chaîne servie. */
export function texteChaines(chaines) {
  if (!chaines.length) return null
  const tailles = chaines.map((c) => c.nombre)
  if (tailles.every((t) => t === tailles[0])) {
    return `${chaines.length} × ${tailles[0]} panneau${tailles[0] > 1 ? 'x' : ''}`
  }
  return `${tailles.join(' + ')} panneaux`
}

/** « 6 kW » ou « 2 × 6 kW » : l'onduleur DIMENSIONNÉ servi ; `null` s'il n'est pas servi. */
export function texteOnduleur(resultat) {
  const onduleur = resultat?.electrique?.onduleurs?.[0]
  if (!onduleur || !estNombre(onduleur.taille_kw)) return null
  const kw = `${nb(onduleur.taille_kw, Number.isInteger(onduleur.taille_kw) ? 0 : 1)} kW`
  return estNombre(onduleur.nombre) && onduleur.nombre > 1 ? `${onduleur.nombre} × ${kw}` : kw
}

/** La longueur de câble côté panneaux (somme des tronçons `dc` MESURÉS), en mètres ; `null` si un
    tronçon DC n'a pas de longueur servie, ou si aucun cheminement n'est tracé (`troncons: null`). */
export function longueurCableDc(resultat) {
  const troncons = resultat?.troncons?.troncons
  if (!Array.isArray(troncons)) return null
  const dc = troncons.filter((t) => t?.cote === 'dc')
  if (!dc.length || !dc.every((t) => estNombre(t.longueur_m))) return null
  return dc.reduce((somme, t) => somme + t.longueur_m, 0)
}

/** Liaison DC tracée (suite ACAL1317) — la ligne de provenance sous « Câble côté panneaux » : quelle longueur la
    simulation et la chute de tension COMPTENT (`longueurs.source_dc` et `longueurs.dc.valeur_m` de `GET resultat/`,
    contrat `calepinage_resultat.json` › `liaison_dc_tracee`). `null` quand le serveur ne le dit pas. */
export function provenanceLiaisonDc(resultat) {
  const source = resultat?.longueurs?.source_dc
  const dc = resultat?.longueurs?.dc
  // Sans longueur, la perte du câble est la valeur de conception de la société (`ohmique_dc_conception_pct`,
  // dite « supposé ») quand elle en a une — jamais « aucune » : on ne le dit donc pas.
  if (source === 'defaut') return 'Longueur inconnue de la simulation : la perte de ce câble y est supposée, ou non comptée'
  if (!estNombre(dc?.valeur_m)) return null
  // La liaison comptée est la PIRE (module le plus éloigné → onduleur, descente comprise) : elle n'est pas la
  // somme des tronçons de la pastille, et n'y est jamais comparée. Une longueur SAISIE l'emporte toujours sur
  // le plan (descente avant l'altitude du tracé, coffret → onduleur avant le tracé) : la phrase le dit.
  const textes = {
    saisie: 'longueurs saisies',
    trace: 'relevée sur le plan',
    trace_et_saisie: 'tracé du plan et longueurs saisies — une longueur saisie l’emporte sur le plan',
  }
  if (!Object.hasOwn(textes, source)) return null
  // Simulation fraîche : le W1 servi est celui qu'elle a calculé ; sinon celui que la prochaine comptera.
  const verbe = resultat?.simule === true && !resultat?.simulation_perimee ? 'compte' : 'comptera'
  const metres = (v) => `${nb(v, Number.isInteger(v) ? 0 : 1)} m`
  const parts = (Array.isArray(dc.composantes) ? dc.composantes : [])
    .filter((c) => c && estNombre(c.valeur_m) && c.poste)
    .map((c) => `${metres(c.valeur_m)} ${c.poste}${c.origine ? ` (${c.origine})` : ''}`)
  return `La simulation ${verbe} ${metres(dc.valeur_m)} (${textes[source]})${parts.length ? ` : ${parts.join(' + ')}` : ''}`
}

/** P102-03 — les chutes de tension servies (`cables[]` de `GET resultat/`), chacune AVEC la longueur qui l'a donnée :
    « Courant continu (panneaux → onduleur) : 1,62 % sur 28 m, câble 6 mm² ». Un câble sans longueur ou sans chute servie
    est omis (jamais « 0,00 % »). `ecart` : au-dessus de la cible ou du maximum SERVIS, sinon `null`. */
export function lignesChute(resultat) {
  const cables = Array.isArray(resultat?.cables) ? resultat.cables : []
  const juste = (v) => nb(v, Number.isInteger(v) ? 0 : 1)
  const cote = (repere) => (/^W1/.test(repere) ? 'Courant continu (panneaux → onduleur)' : /^W2/.test(repere) ? 'Courant alternatif (onduleur → tableau)' : repere)
  const retenus = cables.filter((c) => c?.repere && estNombre(c.longueur_m) && c.longueur_m > 0 && estNombre(c.chute_tension_pct))
  return retenus.map((c) => {
    const nom = cote(c.repere)
    const plusieurs = retenus.filter((x) => cote(x.repere) === nom).length > 1 && nom !== c.repere
    const seuil = estNombre(c.chute_max_pct) && c.chute_tension_pct > c.chute_max_pct ? `au-dessus du maximum de ${juste(c.chute_max_pct)} %`
      : estNombre(c.chute_cible_pct) && c.chute_tension_pct > c.chute_cible_pct ? `au-dessus de la cible de ${juste(c.chute_cible_pct)} %` : null
    return {
      cle: c.repere,
      texte: `${nom}${plusieurs ? ` ${c.repere}` : ''} : ${nb(c.chute_tension_pct, 2)} % sur ${juste(c.longueur_m)} m${estNombre(c.section_mm2) ? `, câble ${juste(c.section_mm2)} mm²` : ''}`,
      ecart: seuil,
    }
  })
}

/** P102-03 — les longueurs saisies que ce calcul ne compte pas encore : la phrase SERVIE, avec la longueur utilisée. */
export function saisiesNonComptees(resultat) {
  const servies = resultat?.longueurs?.saisies_non_comptees
  return Array.isArray(servies) ? servies.filter((s) => typeof s?.phrase === 'string' && s.phrase) : []
}

/** ACAL1317 — le libellé de la case du câble : la provenance du tracé de l'onduleur s'y range dessous. */
export const CASE_CABLE = 'Câble côté panneaux'

/** ACAL1317 — la valeur de la case du câble tant qu'un geste sur l'onduleur n'est pas enregistré et relu. */
export const CABLE_A_MESURER = 'à mesurer à l’enregistrement'

/** Pourquoi la longueur du câble côté panneaux n'est pas donnée — le MOTIF, jamais un chiffre. Sans cheminement tracé :
    la phrase de l'écran « Cheminement des câbles » ; avec un tracé dont une longueur manque : le motif que le serveur
    publie dans `troncons.omissions[]` (champ `longueur_m`), mot pour mot ; à défaut, le constat. */
export function motifCableAbsent(resultat) {
  const troncons = resultat?.troncons?.troncons
  if (!Array.isArray(troncons)) return 'aucun cheminement tracé sur ce plan'
  const dc = troncons.filter((t) => t?.cote === 'dc')
  if (!dc.length) return 'aucune liaison côté panneaux tracée'
  const omissions = Array.isArray(resultat.troncons.omissions) ? resultat.troncons.omissions : []
  const servi = omissions.find((o) => o?.champ === 'longueur_m' && typeof o.motif === 'string' && o.motif)
  return servi ? servi.motif : 'longueur non mesurée sur le plan'
}

/** Les trois cases de la pastille de carte (« Chaînes | Onduleur | Câble côté panneaux ») : les cases servies, plus la
    case du câble TOUJOURS (maquette) dès qu'une autre case existe — sa valeur est la longueur mesurée, ou « — » avec sa
    raison courte (`court`) et le motif (`motif`), jamais un nombre inventé. `cableEnAttente` (ACAL1317) : la longueur servie décrit
    l'ancien tracé, elle est retenue. */
export function casesPastille(resultat, { cableEnAttente = false } = {}) {
  const metres = cableEnAttente ? null : longueurCableDc(resultat)
  const cases = [
    { libelle: 'Chaînes', valeur: texteChaines(chainesServies(resultat)) },
    { libelle: 'Onduleur', valeur: texteOnduleur(resultat) },
  ].filter((c) => c.valeur)
  if (!cases.length) return []
  if (cableEnAttente || metres !== null) return [...cases, { libelle: CASE_CABLE, valeur: cableEnAttente ? CABLE_A_MESURER : `${nb(metres)} m` }]
  // Rejeu 24 (ACAL2028, maquette v2) — sans longueur : un tiret et une raison COURTE, le motif replié à côté. Le moteur du
  // calepinage ne suppose aucune longueur côté panneaux (`services/cables.py` : `longueurs.dc` nul, source « defaut ») :
  // aucune valeur supposée n'est donc dite ici.
  const motif = motifCableAbsent(resultat)
  const trace = Array.isArray(resultat?.troncons?.troncons) && resultat.troncons.troncons.some((t) => t?.cote === 'dc')
  return [...cases, { libelle: CASE_CABLE, valeur: '—', court: trace ? 'non mesuré' : 'non tracé',
    motif: `${motif.charAt(0).toUpperCase()}${motif.slice(1)}${/[.!?]$/.test(motif) ? '' : '.'}` }]
}

/** « Chaîne 1 · entrée 2 » — le libellé d'une chaîne de la légende (l'entrée MPPT seulement si servie). */
export function libelleChaine(c) {
  const numero = c.chaineAffichee ?? c.chaine
  return c.mppt == null ? `Chaîne ${numero}` : `Chaîne ${numero} · entrée ${c.mppt}`
}

/** La phrase sous le schéma : « Dessiné tout seul à partir du raccordement : 2 chaînes de 6 panneaux,
    52 m de câble côté panneaux au total. » — seulement les morceaux servis ; `null` sans chaîne. */
export function phraseRaccordement(resultat) {
  const chaines = chainesServies(resultat)
  if (!chaines.length) return null
  const tailles = chaines.map((c) => c.nombre)
  const egales = tailles.every((t) => t === tailles[0])
  const morceaux = [egales
    ? `${chaines.length} chaîne${chaines.length > 1 ? 's' : ''} de ${tailles[0]} panneau${tailles[0] > 1 ? 'x' : ''}`
    : `${chaines.length} chaînes (${tailles.join(', ')} panneaux)`]
  const metres = longueurCableDc(resultat)
  if (metres !== null) morceaux.push(`${nb(metres)} m de câble côté panneaux au total`)
  return `Dessiné tout seul à partir du raccordement : ${morceaux.join(', ')}.`
}
