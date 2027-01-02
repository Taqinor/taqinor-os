/* Le niveau d’une famille décide de ce qui sort de l’application. La cloche
   garde la liste complète (NT-30). */
const LIBELLES = { tout: 'Tout', important: 'L’important', rien: 'Rien' }

/* « L’important » n’est offert que s’il diffère des deux autres. */
export function niveauxDe(types) {
  const mixte = types.some((t) => t.push_conseille) && types.some((t) => !t.push_conseille)
  return ['tout', ...(mixte ? ['important'] : []), 'rien']
    .map((value) => ({ value, label: LIBELLES[value] }))
}

/* `null` : réglée type par type, aucun des niveaux. */
export function niveauDe(types) {
  if (!types.some((t) => t.push || t.email)) return 'rien'
  if (types.every((t) => t.push)) return 'tout'
  if (types.every((t) => t.push === t.push_conseille)) return 'important'
  return null
}

export function reglagesPour(types, niveau) {
  return types.map((t) => {
    const recu = niveau === 'tout' || (niveau === 'important' && t.push_conseille)
    return {
      event_type: t.event_type,
      push: recu,
      email: recu && (t.email || t.email_conseille),
    }
  })
}

/* Ce qui rend aux types leurs réglages d’avant, au choix personnel près. */
export function pourAnnuler(types, reglages) {
  const touches = new Set(reglages.map((r) => r.event_type))
  return types.filter((t) => touches.has(t.event_type)).map((t) => (t.personnel
    ? { event_type: t.event_type, in_app: t.in_app, push: t.push, email: t.email }
    : { event_type: t.event_type, defaut: true }))
}

/** Trois alertes aux noms voisins : chacune dit quand elle part. */
export const QUAND = {
  premier_contact_depasse: 'Quelques minutes après l’arrivée, sans appel ni message.',
  lead_non_contacte: 'Plus tard, si le prospect attend toujours ou si personne ne l’a pris.',
  hot_lead_unread: 'Un prospect venu d’une publicité Meta, sans premier contact.',
}

export function parFamille(types) {
  const familles = new Map()
  for (const t of types) {
    if (t.obligatoire) continue
    familles.set(t.famille, [...(familles.get(t.famille) || []), t])
  }
  return [...familles].map(([nom, liste]) => ({ nom, types: liste }))
}

const simple = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/* Une famille dont le nom répond vient entière ; sinon, ses types qui répondent. */
export function chercher(familles, recherche) {
  const mots = simple(recherche).split(/\s+/).filter(Boolean)
  if (mots.length === 0) return familles
  const repond = (texte) => mots.every((m) => simple(texte).includes(m))
  return familles
    .map((f) => ({ ...f, types: repond(f.nom) ? f.types : f.types.filter((t) => repond(t.event_label)) }))
    .filter((f) => f.types.length > 0)
}

/** Un réglage déjà choisi : retoucher le même choix n'enregistre rien, et
 *  « Annuler » garde le réglage d'avant. */
export function dejaRegle(types, reglages) {
  return reglages.every(({ event_type: id, ...voulu }) => {
    const t = types.find((un) => un.event_type === id)
    return t?.personnel && Object.entries(voulu).every(([champ, valeur]) => t[champ] === valeur)
  })
}

/** « Annuler » qui vient d'apparaître sous le doigt : la seconde tape du geste
 *  d'avant ne le touche pas. Le clavier (`detail` 0) passe. */
export function annulerPose(annuler) {
  const ne = performance.now()
  return annuler && ((e) => { if (!e?.detail || performance.now() - ne >= 500) annuler() })
}
