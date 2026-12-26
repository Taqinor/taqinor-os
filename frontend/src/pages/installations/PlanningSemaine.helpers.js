// Planning de la semaine (ACHT1331) — dates en français, recherche, rangement des cartes et
// propositions. Fonctions PURES, sorties de PlanificationPage.jsx (moins de 2 000 lignes) :
// aucun appel réseau, aucun rendu.
import { getApiError, sansNomDeChamp } from '../../lib/apiError'
import { deuxChiffres } from './PlanificationPage.helpers'

// P43-03 — tout refus du serveur se dit par SA phrase (aide commune `getApiError`) : `detail`, puis
// le premier champ refusé, puis l'enveloppe `error.message`. Jamais un objet ni un code à l'écran.
// Le nom technique du champ que le serveur met parfois en tête (« date_pose_prevue : … ») ne se lit pas.
const CLES_MACHINE = ['code', 'field', 'error', 'passe_outre', 'passe_outre_effet']
export function refusServeur(err, repli, libelles = {}) {
  const d = err?.response?.data
  if (!d || typeof d !== 'object') return { texte: getApiError(err, repli).message }
  if (typeof d.detail === 'string' && d.detail.trim()) return { champ: libelles[d.field], texte: sansNomDeChamp(d.detail, d.field) }
  const { message } = getApiError({ ...err, response: { ...err.response, data: Object.fromEntries(Object.entries(d).filter(([k]) => !CLES_MACHINE.includes(k))) } }, '')
  const champ = Object.keys(libelles).find((k) => typeof [].concat(d[k])[0] === 'string')
  if (champ) return { champ: libelles[champ], texte: [].concat(d[champ]).join(' ') }
  const enveloppe = typeof d.error === 'string' ? d.error : d.error?.message
  return { texte: message || (typeof enveloppe === 'string' && enveloppe.trim()) || repli }
}

const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre']
const utc = (iso) => { const [a, m, j] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j)) }
export const jourFr = (iso) => JOURS_FR[utc(iso).getUTCDay()]
export const abrege = (iso) => `${jourFr(iso).slice(0, 3)}.`
export const quantieme = (iso) => { const n = Number(iso.slice(8, 10)); return n === 1 ? '1er' : String(n) }
export const moisFr = (iso) => MOIS_FR[Number(iso.slice(5, 7)) - 1]
export const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1)
// Un motif au milieu d'une phrase : seule sa première lettre change (« relecture T4 formation »),
// et un sigle en tête reste entier.
export const minuscule = (s) => (/^\p{Lu}(?!\p{Lu})/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)
export const decaler = (iso, n) => {
  const d = utc(iso); d.setUTCDate(d.getUTCDate() + n)
  return `${d.getUTCFullYear()}-${deuxChiffres(d.getUTCMonth() + 1)}-${deuxChiffres(d.getUTCDate())}`
}
export const dateLongue = (iso) => `${jourFr(iso)} ${quantieme(iso)} ${moisFr(iso)}`
export const kwc = (p) => (p == null ? null : `${String(p).replace('.', ',')} kWc`)
export const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`
export const EN_LETTRES = { 2: 'deux', 3: 'trois', 4: 'quatre' }

export const norme = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
// PLA8-F1 — chaque mot cherché l'est séparément, dans tous les champs : « kasbah marrakech » trouve
// « Hôtel Al Kasbah » à « Marrakech ». `q` est déjà passé par `norme`.
export const correspond = (q, ...champs) => {
  if (!q) return true
  const tout = champs.map(norme).join(' ')
  return q.split(/\s+/).every((mot) => tout.includes(mot))
}

export const lundiDe = (iso) => decaler(iso, -((utc(iso).getUTCDay() + 6) % 7))
export function lundisDuMois(mois) {
  const out = []
  for (let l = lundiDe(`${mois}-01`); l <= `${mois}-31`; l = decaler(l, 7)) out.push(l)
  return out
}

// La réponse du client, SERVIE à l'identique sur chaque jour de la pose (`confirmation_client`) :
// une seule lecture pour les vues Semaine, Mois et Carte.
export const ATTENTE = 'Client à confirmer'
export function attenteClient(c) {
  const k = c.confirmation_client
  if (k?.etat === 'a_confirmer') return ATTENTE
  if (k?.etat === 'autre_date_proposee') return k.date_proposee ? `Le client propose le ${abrege(k.date_proposee)} ${quantieme(k.date_proposee)} ${moisFr(k.date_proposee)}` : 'Le client propose une autre date'
  return null
}

// PLA4-M6 — ce qui suit la pose et a déjà sa date : posé après, le chantier serait à l'envers.
const APRES_LA_POSE = ['raccordement', 'mise_en_service']
export const jalonsAvant = (lignes, jour) => lignes.filter((x) => APRES_LA_POSE.includes(x.type) && x.date && x.date < jour)
  .sort((a, b) => (a.date < b.date ? -1 : 1))

// Les interventions d'un chantier, lues : les jours de pose qui bougent (pas commencés, dans l'ordre
// où `planifier-pose` les prend) et ce qui suit la pose. UNE règle pour la proposition et pour la
// fenêtre qui la valide (PLA6-M3) : la première ne promet rien que la seconde contredise.
const LUNDI = '2026-01-05'
export const NON_COMMENCEES = ['a_preparer', 'prete']
export const joursOuverts = (lignes) => lignes.filter((x) => x.type_intervention === 'pose' && x.date_prevue && NON_COMMENCEES.includes(x.statut))
  .sort((a, b) => (a.date_prevue === b.date_prevue ? a.id - b.id : a.date_prevue < b.date_prevue ? -1 : 1))
// PLA7-F1 — une pose retirée du planning garde ses interventions, sans date : replacée, elle reprend
// TOUS ses jours. Une seule suffit à `planifier-pose`, qui la date lui-même.
export const joursSansDate = (lignes) => {
  const l = lignes.filter((x) => x.type_intervention === 'pose' && !x.date_prevue && !x.annulee && NON_COMMENCEES.includes(x.statut)).sort((a, b) => a.id - b.id)
  return l.length > 1 && !lignes.some((x) => x.type_intervention === 'pose' && x.date_prevue && !x.annulee) ? l : []
}
export const joursSuivis = (n, debut) => joursDeplaces(Array.from({ length: n }, (_, i) => decaler(LUNDI, i + Math.floor(i / 6))), debut)
export const jalonsLus = (lignes, fin) => jalonsAvant(lignes.filter((x) => !['terminee', 'validee'].includes(x.statut))
  .map((x) => ({ id: x.id, statut: x.statut, type: x.type_intervention, type_libelle: x.type_intervention_display, date: x.date_prevue })), fin)
export const nomJalon = (x) => (x.type === 'raccordement' ? 'son raccordement' : 'sa mise en service')
// Un remède jugé comme la fenêtre le jugera : ce qui suit la pose, et ce que l'équipe a déjà ces jours-là.
export function jugerRemede(x, lignes, semaines, terrains) {
  const dates = lignes ? joursOuverts(lignes).map((l) => l.date_prevue) : []
  const jours = dates.length > 1 ? joursDeplaces(dates, x.date) : [x.date]
  const pris = dejaPris(semaines, jours, { equipe: x.equipe_id, technicien: x.technicien_id, terrains }, x.installation_id)
  const jalon = lignes ? jalonsLus(lignes, jours[jours.length - 1])[0] : x.jalon
  // Le jour où la fenêtre enverra ce qui suit la pose : connu seulement quand les jours de la pose sont lus.
  const vers = jalon && dates.length ? jalonDeplace(jalon.date, dates[dates.length - 1], jours[jours.length - 1]) : undefined
  return { ...x, ...cielDuRemede(x, jours, semaines), jours: lignes ? jours : undefined, jalon: jalon && { ...jalon, vers }, empeche: pris.length ? direPris(pris) : null }
}
// Le ciel du créneau proposé, lu dans la météo SERVIE : « sec » quand chaque jour a une prévision à la
// ville du chantier et qu'aucune ne dit pluie ; « après la pluie » quand, en plus, elle tombe sur la date quittée.
const MOUILLES = ['pluie', 'neige', 'orage']
function cielDuRemede(x, jours, semaines) {
  const meteos = semaines.map((s) => s.meteo).filter(Boolean)
  const ciels = (d) => meteos.flatMap((m) => m.ciels ?? []).filter((c) => c.date === d && x.ville && norme(c.ville) === norme(x.ville) && c.ciel)
  const sec = jours.every((d) => ciels(d).length > 0 && ciels(d).every((c) => !MOUILLES.includes(c.ciel)))
  const pluie = meteos.flatMap((m) => m.risques ?? []).some((r) => r.installation_id === x.installation_id && r.date < x.date && (r.causes ?? []).includes('pluie'))
  return { sec, apres_pluie: sec && pluie }
}
// Où va un jalon quand la pose bouge : même écart après la fin de la pose, au plus tôt le lendemain.
export function jalonDeplace(date, ancienneFin, fin) {
  const vers = ancienneFin && ancienneFin < date ? joursDeplaces([ancienneFin, date], fin)[1] : fin
  return vers > fin ? vers : decaler(fin, utc(fin).getUTCDay() === 6 ? 2 : 1)
}

// « Proposé ici » : les remèdes servis, dans l'ordre des dates de leurs conflits. Un créneau (qui,
// quel jour) ne se propose qu'UNE fois : le remède suivant qui le vise est `pris` (G4). `affiche` =
// { debut, conflit } : la semaine à l'écran passe d'abord, et le conflit de son panneau en tête
// (FID6-1 : une semaine quittée prenait le créneau, le panneau et la grille nommaient deux chantiers).
export function remedesDe(semaines, affiche = {}) {
  const vus = new Set()
  const jalons = semaines.flatMap((s) => (s.equipes ?? []).flatMap((eq) => (eq.jours ?? []).flatMap((j) => (j.cartes ?? []).map((c) => ({ ...c, date: j.date })))))
  const loin = (s) => (s.debut === affiche.debut ? 0 : 1)
  const vu = affiche.conflit
  const tete = (k) => (k.date === vu?.date && k.remede.installation_id === vu?.remede?.installation_id ? 0 : 1)
  return [...semaines].sort((a, b) => loin(a) - loin(b) || (a.debut < b.debut ? -1 : 1)).flatMap((s) => {
    const cartes = (s.equipes ?? []).flatMap((eq) => (eq.jours ?? []).flatMap((j) => j.cartes ?? []))
    return (s.conflits ?? []).filter((k) => k.remede).sort((a, b) => tete(a) - tete(b)).map((k) => {
      const x = k.remede
      const cle = `${x.equipe_id != null ? `e${x.equipe_id}` : `t${x.technicien_id ?? x.nom_personne ?? x.technicien_nom}`} ${x.date}`
      const pris = vus.has(cle)
      vus.add(cle)
      const carte = cartes.find((c) => c.installation_id === x.installation_id && (k.cartes ?? []).includes(c.intervention_id))
      return { ...x, conflit: k, pris, materiel_manques: carte?.materiel_manques, materiel_en_route: carte?.materiel_en_route, ville: carte?.ville, replanifier: true, ancienne_date: k.date, intervention_id: carte?.intervention_id, jour_total: carte?.jour_total,
        ligne: { equipe_id: k.equipe_id }, jalon: jalonsAvant(jalons.filter((j) => j.installation_id === x.installation_id), x.date)[0],
        client: carte?.client ?? cartes.find((c) => c.installation_id === x.installation_id)?.client ?? x.reference,
        modifiable: (k.cartes ?? []).every((id) => cartes.find((c) => c.intervention_id === id)?.peut_modifier !== false) }
    })
  })
}
// Ce que la grille propose : ni pris, ni empêché, et jamais deux poses sur un même jour d'une même
// ligne, y compris les jours suivants d'une pose de plusieurs jours.
export function proposesDe(remedes) {
  const tenus = new Set()
  return remedes.filter((x) => {
    if (x.pris || x.empeche) return false
    const cles = (x.jours ?? [x.date]).map((j) => `${x.equipe_id != null ? `e${x.equipe_id}` : `t${x.technicien_id ?? x.nom_personne ?? x.technicien_nom}`} ${j}`)
    if (cles.some((c) => tenus.has(c))) return false
    cles.forEach((c) => tenus.add(c))
    return true
  })
}
export const titreMois = (mois) => `${majuscule(MOIS_FR[Number(mois.slice(5, 7)) - 1])} ${mois.slice(0, 4)}`
export const moisVoisin = (mois, n) => {
  const d = new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)) - 1 + n, 1))
  return `${d.getUTCFullYear()}-${deuxChiffres(d.getUTCMonth() + 1)}`
}

// Une pose de plusieurs jours est UNE carte étirée (maquette), pas une carte par jour : les
// cartes du même chantier et du même type qui se suivent dans la ligne forment un segment.
// Un segment étiré prend le premier rang libre sur ses jours ; ce qui tient dans UN jour
// s'empile dessous, dans la pile de ce jour : la hauteur d'un jour ne pousse plus les autres.
// Un conflit ne coupe pas la carte : elle passe au-dessus, sur son rang, et le cadre rouge du jour,
// dans la pile, nomme les deux chantiers (`nomsDuCadre`).
export function rangerBande(eq, jours, absences, proposes) {
  const segments = []
  for (const x of absences) {
    jours.forEach((j, i) => {
      if (!(x.jours ?? []).includes(j.date)) return
      const suite = segments.find((g) => g.absence === x && g.fin === i - 1)
      if (suite) suite.fin = i
      else segments.push({ absence: x, debut: i, fin: i })
    })
  }
  jours.forEach((j, i) => {
    for (const c of (eq.jours ?? []).find((x) => x.date === j.date)?.cartes ?? []) {
      const attente = attenteClient(c)
      const suite = c.intervention_id == null ? null : segments.find((g) => g.cartes && g.fin === i - 1 && g.attente === attente
        && g.cartes[0].intervention_id != null && g.cartes[0].installation_id === c.installation_id && g.cartes[0].type === c.type)
      if (suite) { suite.fin = i; suite.cartes.push(c) } else segments.push({ cartes: [c], attente, debut: i, fin: i })
    }
  })
  for (const p of proposes) {
    const i = jours.findIndex((j) => j.date === p.date)
    if (i < 0) continue
    // La proposition couvre les jours de la pose, tant qu'ils se suivent dans la semaine.
    let fin = i
    while (p.jours?.includes(jours[fin + 1]?.date)) fin += 1
    segments.push({ propose: p, debut: i, fin })
  }
  const etires = segments.filter((g) => g.fin > g.debut)
  const pris = jours.map(() => new Set())
  for (const g of etires) {
    const couverts = pris.slice(g.debut, g.fin + 1)
    let rang = 0
    while (couverts.some((p) => p.has(rang))) rang += 1
    couverts.forEach((p) => p.add(rang))
    g.rang = rang
  }
  const piles = jours.map((_, i) => ({ sous: pris[i].size ? Math.max(...pris[i]) + 1 : 0, segments: segments.filter((g) => g.debut === i && g.fin === i) }))
  return { segments, etires, piles }
}
// Les chantiers d'un conflit qui n'ont pas leur propre carte dans la pile du jour : celui de la carte
// étirée qui passe au-dessus, celui d'une autre ligne. Le cadre les écrit, il se lit donc seul.
export function nomsDuCadre(pile, conflits, cartesServies) {
  const ids = conflits.flatMap((k) => k.cartes ?? [])
  const vus = new Set(pile.segments.flatMap((g) => (g.cartes ?? []).map((c) => c.installation_id)))
  return cartesServies.filter((c) => c.intervention_id != null && ids.includes(c.intervention_id) && !vus.has(c.installation_id) && vus.add(c.installation_id))
}
export const place = (g) => (g.fin > g.debut ? { gridColumn: `${g.debut + 2} / ${g.fin + 3}`, gridRow: g.rang + 1, ...(g.rang ? { marginTop: 0 } : {}) } : undefined)

// Les absences d'une ligne. Celle d'une personne reprend les absences servies qui la nomment (le
// serveur ne les sert que par équipe) : UNE lecture pour l'équipe et pour chacun de ses membres.
// PLA7-F3 — un compte borné (au moins une ligne « Non visible ») : les absences des lignes qu'il ne lit
// pas ne s'affichent pas, et celles de son équipe disent « Absent », jamais le motif.
export function sansMotifs(sem) {
  const lignes = sem?.equipes ?? []
  if (!lignes.some((eq) => eq.lecture_partielle)) return sem
  const lues = lignes.filter((eq) => !eq.lecture_partielle)
  const memeLigne = (a, b) => (a.equipe_id ?? null) === (b.equipe_id ?? null) && (a.technicien_id ?? null) === (b.technicien_id ?? null)
  return { ...sem,
    indisponibilites: sem.indisponibilites?.filter((x) => lues.some((eq) => (eq.equipe_id != null ? eq.equipe_id === x.equipe_id : (x.personnes ?? []).some((n) => norme(n) === norme(eq.nom)))))
      .map((x) => ({ ...x, libelle: x.toute_l_equipe ? 'Équipe absente' : 'Absent', type: null, type_libelle: null, motif: null })),
    charge: sem.charge?.map((ch) => (lues.some((eq) => memeLigne(eq, ch))
      ? { ...ch, raisons_indisponibles: ch.raisons_indisponibles?.map((x) => ({ ...x, libelle: ch.equipe_id != null ? 'absente' : 'absent' })) }
      : { ...ch, raisons_indisponibles: [], jours_indisponibles: [] })) }
}
export function absencesDeLaLigne(indispos, eq) {
  if (eq.equipe_id != null) return indispos.filter((x) => x.equipe_id === eq.equipe_id)
  if (eq.technicien_id == null) return []
  const siennes = indispos.filter((x) => (x.personnes ?? []).some((n) => norme(n) === norme(eq.nom)))
  return siennes.filter((x, i) => siennes.findIndex((y) => y.du === x.du && y.au === x.au && y.libelle === x.libelle) === i)
}

// PLA4-M4 — les conflits de la semaine : ceux que le serveur sert (deux chantiers le même jour),
// et chaque pose qui tombe sur une absence de sa ligne, saisie après elle ou passée outre.
export function conflitsDe(sem) {
  const surAbsence = (sem.equipes ?? []).flatMap((eq) => {
    const siennes = absencesDeLaLigne(sem.indisponibilites ?? [], eq).filter((x) => x.toute_l_equipe || eq.technicien_id != null)
    return (eq.jours ?? []).flatMap((j) => {
      const absence = siennes.find((x) => (x.jours ?? []).includes(j.date))
      const poses = absence ? (j.cartes ?? []).filter((c) => c.type === 'pose') : []
      return poses.length === 0 ? [] : [{ genre: 'absence', date: j.date, ligne: cleLigne(eq), eq, equipe_nom: eq.nom, personnes: eq.technicien_id != null ? [eq.nom] : [],
        absence, poses, cartes: poses.map((c) => c.intervention_id), remede: null }]
    })
  })
  return [...(sem.conflits ?? []), ...surAbsence].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1))
}

// PLA4-M5 — une pose de plusieurs jours se déplace EN ENTIER, au même rythme : les jours d'écart
// se comptent sans les dimanches, sauf si la pose en comptait un (ou commence un dimanche).
export function joursDeplaces(dates, debut) {
  const dimanche = (d) => utc(d).getUTCDay() === 0
  const tous = dimanche(debut) || dates.some(dimanche)
  const suivant = (d) => { let x = decaler(d, 1); while (!tous && dimanche(x)) x = decaler(x, 1); return x }
  let vers = debut
  return dates.map((d, i) => {
    for (let x = dates[i - 1]; i > 0 && x < d; x = suivant(x)) vers = suivant(vers)
    return vers
  })
}

// PLA4-M2 — ce que la ligne visée porte déjà ces jours-là, hors du chantier lui-même : l'équipe,
// ses membres sur leur propre ligne ou dans une autre équipe (une personne prise deux fois est
// un conflit pour le serveur aussi).
export function dejaPris(semaines, jours, { equipe, technicien, terrains }, installationId) {
  const membresDe = (id) => { const t = terrains.find((x) => x.id === id); return t ? [t.chef, ...(t.membres ?? [])] : [] }
  const gens = new Set([technicien, ...(equipe == null ? [] : membresDe(equipe))].filter((x) => x != null))
  const visee = (eq) => (eq.equipe_id != null ? eq.equipe_id === equipe || membresDe(eq.equipe_id).some((m) => gens.has(m)) : eq.technicien_id != null && gens.has(eq.technicien_id))
  return semaines.flatMap((s) => (s.equipes ?? []).filter(visee).flatMap((eq) => (eq.jours ?? []).filter((j) => jours.includes(j.date)).map((j) => ({
    date: j.date, nom: eq.nom, clients: [...new Set((j.cartes ?? []).filter((c) => c.installation_id !== installationId).map((c) => c.client))],
  })))).filter((x) => x.clients.length > 0)
}
export const direPris = (pris) => `${pris.map((x) => `${x.nom} est déjà sur ${x.clients.join(' et ')} le ${dateLongue(x.date)}`).join(' ; ')}. Deux chantiers le même jour font un conflit : choisissez un autre jour ou une autre équipe.`
export const duAu = (jours) => (jours.length > 1 ? `du ${dateLongue(jours[0])} au ${dateLongue(jours[jours.length - 1])}` : `le ${dateLongue(jours[0])}`)

// Une pose datée dont la suite n'a pas pris : ce qui est fait, ce qui manque, la raison servie.
export const direArret = ({ jour, jalon, equipe, raison }) => `${jalon ? `La pose est déplacée, mais pas ${nomJalon(jalon)} (${dateLongue(jalon.date)})`
  : `La date du ${dateLongue(jour)} est enregistrée, mais pas l’équipe${equipe ? ` (${equipe})` : ''}`} : ${raison}`

// Un refus qui parle des JOURS de la pose : ceux que l'écran a lus ne sont plus les bons.
export const joursPerimes = (err) => ['jours_manquants', 'jour_introuvable', 'pose_commencee'].includes(err?.response?.data?.code)
export const direRelus = (lignes, envoyees) => {
  if (!lignes) return 'Les jours de la pose n’ont pas pu être relus ici : fermez cette fenêtre, puis rouvrez-la.'
  const jours = joursOuverts(lignes)
  if (jours.length === 0) return ''
  const dits = `Les jours de la pose viennent d’être relus : ${jours.map((x) => dateLongue(x.date_prevue)).join(', ')}.`
  const memes = jours.length === envoyees.length && jours.every((x) => envoyees.some((y) => y.id === x.id))
  return `${dits} ${memes ? 'Ce sont ceux déjà envoyés : demandez à un responsable de replanifier cette pose.' : 'Vérifiez les nouvelles dates, puis validez de nouveau.'}`
}
// La pose est écrite, mais le serveur refuse le message (client qui ne veut plus être contacté) : la raison se dit.
export const direSansMessage = (err) => {
  const { texte } = err?.response?.status === 409 ? refusServeur(err, '') : {}
  return texte ? `Aucun message au client : ${minuscule(texte)}` : undefined
}

// « À placer » ne liste que des chantiers sans date de pose : le compte est celui des prêts de CETTE liste.
export const direPrets = (liste) => {
  const nb = liste.filter((p) => p.prete).length
  return nb ? `${nb} ${pluriel(nb, 'prêt')} à poser, sans date` : 'Aucun prêt à poser'
}

// Semaine peu chargée : la place ne manque pas, les cartes prennent toute leur hauteur.
export const auLarge = (lignes, aPlacer, conflits) => (lignes.length <= 3 && (aPlacer ?? []).length <= 2 && (conflits ?? []).length <= 1 ? 'oui' : undefined)
export const cleLigne = (eq) => `e${eq.equipe_id ?? ''}t${eq.technicien_id ?? ''}`
export const ligneVisee = (eq) => (eq.equipe_id != null ? { equipe_id: eq.equipe_id, equipe_nom: eq.nom } : eq.technicien_id != null ? { technicien_id: eq.technicien_id, nom_personne: eq.nom } : {})

// Ce qui vient d'être écrit se voit AUSSITÔT : le serveur met plusieurs secondes à resservir la semaine,
// et la grille montrait encore l'ancienne date. `places` = { id, date, suit } par intervention écrite
// (`date` nulle : retirée ; `suit` : garde sa ligne). La relecture remplace ensuite le tout ; d'ici là
// ces cartes ne portent aucun geste, et rien n'est affirmé que l'écriture n'a pas dit.
export function placerCartes(sem, { installation_id, places, ligne }, semaines = []) {
  const vues = [...semaines, sem].flatMap((s) => (s.equipes ?? []).flatMap((eq) => (eq.jours ?? []).flatMap((j) => (j.cartes ?? []).map((carte) => ({ carte, cle: cleLigne(eq) })))))
  const attente = (sem.a_placer ?? []).find((p) => p.installation_id === installation_id)
  const ecrite = (c) => places.some((p) => p.id != null && p.id === c.intervention_id) || (c.intervention_id == null && c.installation_id === installation_id)
  const datees = places.filter((p) => p.date)
  const rang = datees.filter((p) => !p.suit)
  const nouvelles = datees.flatMap((p) => {
    const lue = vues.find((x) => p.id != null && x.carte.intervention_id === p.id)
    const cle = !p.suit && ligne ? cleLigne(ligne) : lue?.cle
    const carte = lue?.carte ?? (p.suit || !attente ? null : { type: 'pose', type_libelle: 'Pose', ...attente, intervention_id: p.id ?? null, jour_rang: rang.indexOf(p) + 1, jour_total: rang.length })
    return carte && cle ? [{ cle, date: p.date, carte: { ...carte, conflit: false, peut_modifier: false } }] : []
  })
  const ids = places.map((p) => p.id)
  return { ...sem,
    equipes: (sem.equipes ?? []).map((eq) => ({ ...eq, jours: (eq.jours ?? []).map((j) => ({ ...j,
      cartes: [...(j.cartes ?? []).filter((c) => !ecrite(c)), ...nouvelles.filter((n) => n.cle === cleLigne(eq) && n.date === j.date).map((n) => n.carte)] })) })),
    conflits: (sem.conflits ?? []).filter((k) => !(k.cartes ?? []).some((id) => ids.includes(id))),
    a_placer: rang.length > 0 ? (sem.a_placer ?? []).filter((p) => p !== attente) : sem.a_placer }
}

// Des jours d'absence, dits une fois par motif, du premier au dernier : « congé ven. 25 »,
// « véhicule au garage jusqu'au mer. 30 » (depuis le premier jour affiché), « … mar. 22 au jeu. 24 ».
export function direAbsences(jours, absents, motifDe) {
  const court = (d) => `${abrege(d)} ${quantieme(d)}`
  return jours.map((j) => j.date).filter((d) => absents.has(d)).reduce((l, d) => {
    const motif = minuscule(motifDe(d) ?? 'indisponible')
    const suite = l[l.length - 1]
    if (suite?.motif === motif && decaler(suite.au, 1) === d) suite.au = d
    else l.push({ motif, du: d, au: d })
    return l
  }, []).map((x) => `${x.motif} ${x.au === x.du ? court(x.du) : x.du === jours[0].date ? `jusqu’au ${court(x.au)}` : `${court(x.du)} au ${court(x.au)}`}`)
}

// Ce que la ligne portera une fois ses propositions validées : les jours proposés et « 4 avec Riad
// Fassi ». Rien sans les jours de la pose (non lus), ni si le compte ne monte pas.
export function avecPropositions(eq, proposes, semaine, occupes) {
  const connus = proposes.filter((x) => x.jours)
  const deplaces = new Set(connus.map((x) => x.installation_id))
  const dates = new Set(semaine.map((j) => j.date))
  const proposees = new Set(connus.flatMap((x) => x.jours).filter((d) => dates.has(d)))
  const autres = (eq?.jours ?? []).filter((j) => (j.cartes ?? []).some((c) => !deplaces.has(c.installation_id))).map((j) => j.date)
  const total = new Set([...autres, ...proposees]).size
  return proposees.size > 0 && total > occupes
    ? { jours: proposees, total, texte: `avec ${[...new Set(connus.map((x) => x.client))].join(' et ')}` }
    : { jours: new Set(), total: 0, texte: null }
}

// L'absence que la colonne de l'équipe dit déjà (« motif jusqu’au lun. 28 ») : même motif, même fin,
// et un début qu'on ne perd pas (le premier jour affiché, ou une phrase identique).
export function absenceRedite(absences, semaine, raisons) {
  if (absences.length !== 1) return false
  const premier = `${abrege(semaine[0].date)} ${quantieme(semaine[0].date)}`
  const [dite] = absences
  return raisons.includes(dite.endsWith(` ${premier}`) ? dite.replace(premier, `jusqu’au ${premier}`) : dite)
}

// Une plage de jours, à l'écran (« lun. 21 au jeu. 24 ») et en toutes lettres. `premier_jour` /
// `dernier_jour` SERVIS font foi ; sans eux la plage se lit sur les cartes de la grille. Des jours
// qui enjambent un jour libre (jeudi et samedi) s'écrivent un par un : « jeu. 24 au sam. 26 »
// compterait le vendredi.
export function plagesDeCharge(ch, dates, semaine) {
  const toutes = semaine.map((j) => j.date)
  const court = (d) => `${abrege(d)} ${quantieme(d)}`
  const lu = (d) => `${jourFr(d)} ${quantieme(d)}`
  const suivis = dates.every((d, i) => i === 0 || toutes.indexOf(d) === toutes.indexOf(dates[i - 1]) + 1)
  if (ch.premier_jour !== undefined && !(!suivis && dates.length === ch.jours_occupes)) {
    const [du, au] = [ch.premier_jour, ch.dernier_jour]
    if (!du) return { court: null, long: '' }
    return !au || au === du ? { court: court(du), long: lu(du) } : { court: `${court(du)} au ${court(au)}`, long: `du ${lu(du)} au ${lu(au)}` }
  }
  const long = dates.length > 1 && suivis ? `du ${lu(dates[0])} au ${lu(dates[dates.length - 1])}` : dates.map(lu).join(', ')
  if (dates.length === 0) return { court: null, long }
  if (dates.length === 1) return { court: court(dates[0]), long }
  return { court: suivis ? `${court(dates[0])} au ${court(dates[dates.length - 1])}` : direJours(dates, toutes, court), long }
}

// La phrase des chantiers déjà placés les jours d'une absence.
export const direPlaces = ({ liste, jusqua }) => [
  liste.length > 0 && `Déjà ${liste.length > 1 ? 'placés' : 'placé'} ces jours-là : ${liste.map((x) => `${x.client} (${[...new Set(x.jours)].map((d) => `${abrege(d)} ${quantieme(d)}`).join(', ')})`).join(', ')}. ${liste.length > 1 ? 'Ces chantiers ne bougent' : 'Ce chantier ne bouge'} pas ${liste.length > 1 ? 'tout seuls' : 'tout seul'} : changez ${liste.length > 1 ? 'leur' : 'sa'} date.`,
  jusqua && `Vérifié jusqu’au ${dateLongue(jusqua)}.`].filter(Boolean).join(' ')

export const prenomDe = (u) => (u.first_name ?? '').trim()
// Le compte du technicien PROPOSÉ : `technicien_id` servi ; sans lui, son nom complet
// (« Hamza Ouazzani » parmi deux Hamza), puis le prénom. Deux comptes possibles = aucun choisi.
export function compteDuPropose(id, noms, comptes) {
  if (id != null) return comptes.find((u) => u.id === id) ?? null
  const seul = (garde) => { const t = comptes.filter(garde); return t.length === 1 ? t[0] : null }
  const cles = noms.map(norme).filter(Boolean)
  return seul((u) => [u.nom, `${prenomDe(u)} ${u.last_name ?? ''}`].some((n) => norme(n) && cles.includes(norme(n))))
    ?? seul((u) => cles.includes(norme(u.first_name)))
}

// Phrases d'un conflit, et causes d'un risque météo.
export const enPersonnes = (noms) => ((noms ?? []).length ? noms.join(' et ') : 'La personne')
// E15 — pourquoi CE créneau : la règle du serveur (`propositions_chantier`), dite en clair. Ni la
// charge ni la distance ne sont servies : aucun chiffre n'est écrit.
// L'état du matériel, tel que la carte du même chantier le sert ; inconnu : rien.
export const materielRemede = (x) => (x.materiel_manques > 0 ? `${x.materiel_manques} ${pluriel(x.materiel_manques, 'article')} à commander`
  : x.materiel_en_route ? 'matériel en route' : x.materiel_manques === 0 ? 'matériel arrivé' : null)
// Livré avant le jour proposé : le matériel « sera arrivé ».
const seraArrive = (x) => x.materiel_en_route?.livraison_prevue < x.date
const materielDit = (x) => (x.materiel_manques > 0 ? ` Attention : ${materielRemede(x)} avant.` : materielRemede(x) ? ` ${majuscule(materielRemede(x))}.` : '')
export const raisonRemede = (x) => `Pourquoi : ${x.nom_personne?.trim() || x.technicien_nom || 'cette personne'} n’a ni chantier ni absence ce jour-là, et figure parmi les moins chargés.${materielDit(x)}`
// Au panneau, la personne vient d'être nommée : la raison suit, en une ligne (maquette : « : après la
// pluie, et le matériel sera arrivé. »). Rien de précis n'est servi : la règle du serveur, telle quelle.
export function raisonCourte(x) {
  const ciel = x.apres_pluie ? 'après la pluie' : null
  if (x.materiel_manques > 0) return ` : ${ciel ?? 'libre ce jour-là, parmi les moins chargés'}.${materielDit(x)}`
  const materiel = x.materiel_en_route ? (seraArrive(x) ? 'le matériel sera arrivé' : null) : x.materiel_manques === 0 ? 'le matériel est arrivé' : null
  if (materiel) return ` : ${ciel ?? 'libre ce jour-là'}, et ${materiel}.`
  return ` : ${ciel ?? 'libre ce jour-là, parmi les moins chargés'}.${materielDit(x)}`
}
// Quand : « au jeudi 24 décembre », et pour une pose de plusieurs jours « à jeudi 24 et vendredi 25 ».
export function quandRemede(x) {
  const l = (x.jours ?? []).map((d) => `${jourFr(d)} ${quantieme(d)}`)
  return l.length > 1 ? `à ${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : `au ${dateLongue(x.date)}`
}
// Les deux lignes de la carte « Proposé ici » (maquette : « Pose jeudi · électricité vendredi », « Sec à
// Fès, matériel arrivé »). `large` : la carte couvre plusieurs jours, les jours s'y lisent en entier.
export function suiteProposee(x, large) {
  const dire = (d) => (large && d < decaler(x.date, 7) ? jourFr(d) : `${abrege(d)} ${quantieme(d)}`)
  const { jalon } = x
  const pose = x.jours?.length > 1 ? `Pose ${dire(x.jours[0])} ${x.jours.length > 2 ? 'au' : 'et'} ${dire(x.jours[x.jours.length - 1])}` : `Pose ${dire(x.date)}`
  const nom = jalon?.type === 'raccordement' ? 'électricité' : 'mise en service'
  const suite = jalon ? (jalon.vers ? `${pose} · ${nom} ${dire(jalon.vers)}` : `${majuscule(nom)} du ${abrege(jalon.date)} ${quantieme(jalon.date)} aussi`)
    : x.jours?.length > 1 ? pose : null
  const manques = x.materiel_manques
  const materiel = manques > 0 ? `${manques} ${manques > 1 ? 'manquent' : 'manque'}` : materielRemede(x)
  const etat = [x.sec && `sec à ${x.ville}`, materiel].filter(Boolean).join(', ')
  return [suite, etat && majuscule(etat)].filter(Boolean)
}
// Le mot du planning pour le travail électrique (maquette : « Fès · électricité ») ; les autres types
// gardent le libellé servi. Une pose reprise après son premier jour se dit « Reprise ».
export const libelleTravail = (c) => (c.type === 'raccordement' ? 'Électricité' : c.type_libelle)
export const estReception = (c) => c.type === 'reception' || norme(c.type_libelle) === 'reception'
// Des jours qui ne se suivent pas tous : trois à la suite se disent en plage (« lun. 21, ven. 25 au dim. 27 »).
export const direJours = (dates, jours, dire) => {
  const suites = []
  for (const d of dates) {
    const suite = suites.at(-1)
    if (suite && jours.indexOf(d) === jours.indexOf(suite.at(-1)) + 1) suite.push(d)
    else suites.push([d])
  }
  return suites.flatMap((s) => (s.length > 2 ? [`${dire(s[0])} au ${dire(s.at(-1))}`] : s.map(dire))).join(', ')
}
export const enLettres = (n) => EN_LETTRES[n] ?? n
// Qui est en double : une équipe, ou une ou plusieurs PERSONNES (`genre: personne`), dont les
// cartes peuvent être sur deux lignes. Le conflit se lit donc par ses cartes, pas par l'équipe.
export const enDouble = (k) => (k.genre === 'personne' ? enPersonnes(k.personnes?.length ? k.personnes : [k.equipe_nom])
  : /^équipe /i.test(k.equipe_nom ?? '') ? `L’${k.equipe_nom}` : k.equipe_nom)
export const nbChantiers = (k, cartes) => new Set(cartes.filter((c) => (k.cartes ?? []).includes(c.intervention_id)).map((c) => c.installation_id)).size || (k.cartes ?? []).length
// D2 — l'autre chantier n'est pas lu par ce compte : une seule carte servie, et on ne le nomme pas.
export const autreNonLu = (k, cartes) => k.genre !== 'absence' && nbChantiers(k, cartes) < 2
export const phraseConflit = (k, cartes) => (k.genre === 'absence' ? `${enDouble(k)} n’est pas disponible` : autreNonLu(k, cartes) ? `${enDouble(k)} ${(k.personnes ?? []).length > 1 ? 'sont' : 'est'} aussi sur un autre chantier` : `${enDouble(k)} ${(k.personnes ?? []).length > 1 ? 'ont' : 'a'} ${enLettres(nbChantiers(k, cartes))} chantiers`)
export const alerteConflit = (k, cartes, ligne) => (k.genre === 'absence' ? (k.personnes.length ? 'Indisponible ce jour' : 'Équipe indisponible ce jour') : k.genre !== 'personne' || (k.personnes?.length === 1 && k.personnes[0] === ligne)
  ? (autreNonLu(k, cartes) ? 'Aussi sur un autre chantier' : `${majuscule(String(enLettres(nbChantiers(k, cartes))))} chantiers le même jour`) : autreNonLu(k, cartes) ? phraseConflit(k, cartes) : `${enDouble(k)} : ${enLettres(nbChantiers(k, cartes))} chantiers`)
// ACHT1901 (décision de Reda du 23/12) — météo à risque : pluie annoncée ou vent au-dessus
// du seuil servi, un jour de pose ou de travail électrique. Bureau seulement : le serveur
// sert `meteo` nul sans prévision.
export const CAUSES_METEO = { pluie: 'Pluie', vent: 'Vent fort' }
export const causesDe = (risques) => [...new Set(risques.flatMap((r) => r.causes ?? []))].map((k) => CAUSES_METEO[k]).filter(Boolean)

// Une ville reconnue (`ville_reconnue`, D-CHL5-40) n'est jamais « à renseigner » : pas encore
// lue, sa prévision est « pas encore disponible ».
// Décision du 24/12 — la bande météo ne disparaît jamais sans le dire, jour par jour : risque
// annoncé, météo inconnue dès qu'UN chantier du jour n'a ni position ni prévision lue à sa ville
// (`meteo.par_ville`, servi et écrit « météo de la ville »), jamais la météo d'une autre ville,
// jamais « aucun risque » pour un chantier qu'on n'a pas pu lire (PLA6-M1), prévision
// pas encore lue (huit jours, aujourd'hui compris), ou aucun risque annoncé. Les jours voisins
// de même état se rejoignent, sauf ceux dont le ciel est connu (`meteo.ciels`, ACHT1940).
// ACHT1940 — « Soleil · 19° » : ce qui est servi, et rien d'autre ; '' quand rien n'est connu.
export const CIELS = { soleil: 'Soleil', nuageux: 'Nuageux', brouillard: 'Brouillard', pluie: 'Pluie', neige: 'Neige', orage: 'Orage' }
export const direDegres = (t) => (Number.isFinite(t) ? `${t}°` : null)
export const direCiel = (c) => [CIELS[c.ciel], direDegres(c.temperature_c)].filter(Boolean).join(' · ')
export const JOURS_DE_PREVISION = 7
const EXPOSES = ['pose', 'raccordement', 'mise_en_service', 'reverification_62446']
export function bandeMeteo(data, aujourdhui) {
  const horizon = decaler(aujourdhui, JOURS_DE_PREVISION)
  const cartes = (data.equipes ?? []).flatMap((eq) => (eq.jours ?? []).flatMap((j) => (j.cartes ?? []).filter((c) => c.type == null || EXPOSES.includes(c.type)).map((c) => ({ ...c, date: j.date }))))
  return (data.jours ?? []).reduce((l, { date }, i) => {
    const risques = (data.meteo?.risques ?? []).filter((r) => r.date === date)
    const chantiers = [...new Map(cartes.filter((c) => c.date === date).map((c) => [c.installation_id, c])).values()]
    const lus = new Set((data.meteo?.par_ville ?? []).filter((x) => x.date === date).map((x) => x.installation_id))
    const nonLus = chantiers.filter((c) => (c.latitude === null || c.longitude === null) && !lus.has(c.installation_id))
    const sans = nonLus.filter((c) => !c.ville_reconnue)
    const parVille = lus.size > 0
    const etat = risques.length ? 'risque' : !chantiers.length || date < aujourdhui ? 'vide' : date > horizon ? 'attente'
      : sans.length ? 'sans' : data.meteo && !nonLus.length ? 'calme' : 'attente'
    // Le ciel ne se lit que sur un jour calme : ailleurs il ne sépare pas deux jours voisins.
    const ciels = etat === 'calme' ? (data.meteo.ciels ?? []).filter((c) => c.date === date && direCiel(c)) : []
    const avant = l[l.length - 1]
    if (avant?.etat === etat && etat !== 'risque' && avant.parVille === parVille && !ciels.length && !avant.ciels.length) {
      avant.fin = i
      avant.sans.push(...sans.filter((c) => !avant.sans.some((x) => x.installation_id === c.installation_id)))
    } else l.push({ etat, debut: i, fin: i, risques, sans: [...sans], parVille, ciels })
    return l
  }, [])
}
