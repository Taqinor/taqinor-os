import { HORS_DOMAINES, LECTURE, PERMISSION_GROUPS, domainesDuRole, enListe, nomDuDroit } from './droitsParDomaine'

/* TR-42 — ce qu'un rôle voit, fait, ne fait jamais : calculé depuis ses droits réels, pour un
   rôle livré comme pour un rôle créé par la société. Aucune phrase n'est écrite pour un rôle. */

const PORTEES = [ // ordre de `core/scoping.py::record_scope_for`
  ['records_scope_sous_arbre', 'Ses dossiers, et ceux de toutes les personnes sous sa responsabilité'],
  ['records_scope_equipe', 'Ses dossiers, ceux de son équipe et ceux des personnes encadrées'],
  ['records_scope_soi', 'Ses dossiers, et ceux des personnes encadrées'],
]
const SENSIBLES = [
  ['prix_vente_voir', 'Les prix de vente'],
  ['client_pii_voir', 'Les coordonnées des clients'],
  ['prix_achat_voir', 'Les prix d\'achat et les marges'],
  ['salaires_voir', 'Les salaires'],
]
/* Les gestes qui comptent : dits s'ils sont permis, dits aussi s'ils manquent. */
const GESTES = [
  [['crm_creer', 'crm_modifier'], 'Créer et modifier un client'],
  [['ventes_creer', 'ventes_modifier'], 'Créer et modifier un devis'],
  [['ventes_valider'], 'Valider un devis'],
  [['encaisser'], 'Encaisser un paiement'],
  [['visites_modifier'], 'Remplir une visite technique'],
  [['installation_gerer'], 'Gérer les chantiers'],
  [['sav_gerer'], 'Traiter les tickets de service'],
  [['stock_modifier'], 'Modifier le stock'],
  [['achats_commander'], 'Commander auprès des fournisseurs'],
  [['crm_supprimer', 'ventes_supprimer'], 'Supprimer un client ou un devis'],
  [['parametres_modifier'], 'Modifier les réglages'],
  [['users_gerer', 'roles_gerer'], 'Gérer les personnes et les rôles'],
]
const DOMAINE_DU_DROIT = new Map(PERMISSION_GROUPS.flatMap((g) => g.codes.map((c) => [c.code, g.label])))

/** Un rôle qui gère les rôles voit tout, même avec un droit de portée (règle du serveur). */
export const porteeDuRole = (droits) => (droits.has('roles_gerer')
  ? null : PORTEES.find(([code]) => droits.has(code)) ?? null)

/** De la plus étroite (1) à la plus large (4, toute la société). */
export const largeurDePortee = (droits) => {
  const portee = porteeDuRole(droits)
  return PORTEES.length + 1 - (portee ? PORTEES.indexOf(portee) + 1 : 0)
}

/** `{ voit, fait, jamais }` : trois listes de phrases courtes. */
export function roleEnClair(role) {
  const droits = new Set(role.permissions ?? [])
  const { agit, lit } = domainesDuRole(role)
  const voit = []
  const fait = []
  const jamais = []
  const dits = new Set()
  if (agit.length + lit.length > 0) voit.push(porteeDuRole(droits)?.[1] ?? 'Tous les dossiers de la société')
  for (const [code, nom] of SENSIBLES) {
    if (droits.has(code)) voit.push(nom)
    else jamais.push(nomDuDroit(code))
  }
  if (lit.length) voit.push(`Sans rien y changer : ${enListe(lit)}`)
  for (const [codes, texte] of GESTES) {
    const tenus = codes.filter((c) => droits.has(c))
    tenus.forEach((c) => dits.add(DOMAINE_DU_DROIT.get(c)))
    if (tenus.length === codes.length) fait.push(texte)
    else if (tenus.length === 0) jamais.push(texte)
    else {
      fait.push(...tenus.map(nomDuDroit))
      jamais.push(...codes.filter((c) => !droits.has(c)).map(nomDuDroit))
    }
  }
  const reste = agit.filter((d) => !dits.has(d))
  if (reste.length) fait.push(`Travailler aussi dans : ${enListe(reste)}`)
  return { voit, fait, jamais }
}

/** TR-43 — un domaine et son niveau : 0 aucun, 1 lecture, 2 en partie, 3 tout. */
export function niveauDuDomaine(groupe, droits) {
  const ouverts = groupe.codes.filter((c) => droits.has(c.code))
  if (ouverts.length === 0) return { ouverts: 0, niveau: 0, mot: 'Aucun' }
  if (ouverts.length === groupe.codes.length) return { ouverts: ouverts.length, niveau: 3, mot: 'Tout' }
  return !HORS_DOMAINES.has(groupe.label) && ouverts.every((c) => LECTURE.test(c.code))
    ? { ouverts: ouverts.length, niveau: 1, mot: 'Lecture' }
    : { ouverts: ouverts.length, niveau: 2, mot: 'En partie' }
}

/** Sans accent ni majuscule : « equipe » trouve « Équipe ». */
const simple = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Les domaines et les droits que trouve une recherche ; un domaine trouvé garde tous ses droits. */
export function chercherDroits(groupes, texte) {
  const q = simple(texte.trim())
  if (!q) return groupes
  return groupes
    .map((g) => (simple(g.label).includes(q) ? g : { ...g, codes: g.codes.filter((c) => simple(c.label).includes(q)) }))
    .filter((g) => g.codes.length > 0)
}

/** TR-46 — le rôle qui existe déjà à un droit près : `{ role, code, ajoute }`, ou null. */
export function rolePresqueIdentique(roles, permissions, sauf) {
  const voulu = new Set(permissions)
  for (const role of roles) {
    if (role.id === sauf) continue
    const eu = new Set(role.permissions ?? [])
    const plus = [...voulu].filter((c) => !eu.has(c))
    const moins = [...eu].filter((c) => !voulu.has(c))
    if (plus.length + moins.length <= 1) return { role, code: plus[0] ?? moins[0] ?? null, ajoute: plus.length === 1 }
  }
  return null
}
