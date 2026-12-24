// Planning de la semaine (ACHT1331) — dates en français, recherche, rangement des cartes et
// propositions. Fonctions PURES, sorties de PlanificationPage.jsx (moins de 2 000 lignes) :
// aucun appel réseau, aucun rendu.
import { deuxChiffres } from './PlanificationPage.helpers'

const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre']
const utc = (iso) => { const [a, m, j] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j)) }
export const jourFr = (iso) => JOURS_FR[utc(iso).getUTCDay()]
export const abrege = (iso) => `${jourFr(iso).slice(0, 3)}.`
export const quantieme = (iso) => { const n = Number(iso.slice(8, 10)); return n === 1 ? '1er' : String(n) }
export const moisFr = (iso) => MOIS_FR[Number(iso.slice(5, 7)) - 1]
export const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1)
export const decaler = (iso, n) => {
  const d = utc(iso); d.setUTCDate(d.getUTCDate() + n)
  return `${d.getUTCFullYear()}-${deuxChiffres(d.getUTCMonth() + 1)}-${deuxChiffres(d.getUTCDate())}`
}
export const dateLongue = (iso) => `${jourFr(iso)} ${quantieme(iso)} ${moisFr(iso)}`
export const kwc = (p) => (p == null ? null : `${String(p).replace('.', ',')} kWc`)
export const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`
export const EN_LETTRES = { 2: 'deux', 3: 'trois', 4: 'quatre' }

export const norme = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
export const correspond = (q, ...champs) => !q || champs.some((c) => norme(c).includes(q))

export const lundiDe = (iso) => decaler(iso, -((utc(iso).getUTCDay() + 6) % 7))
export function lundisDuMois(mois) {
  const out = []
  for (let l = lundiDe(`${mois}-01`); l <= `${mois}-31`; l = decaler(l, 7)) out.push(l)
  return out
}

// La réponse du client, SERVIE à l'identique sur chaque jour de la pose (`confirmation_client`) :
// une seule lecture pour les vues Semaine, Mois et Carte.
export function attenteClient(c) {
  const k = c.confirmation_client
  if (k?.etat === 'a_confirmer') return 'Client à confirmer'
  if (k?.etat === 'autre_date_proposee') return k.date_proposee ? `Le client propose le ${abrege(k.date_proposee)} ${quantieme(k.date_proposee)} ${moisFr(k.date_proposee)}` : 'Le client propose une autre date'
  return null
}

// « Proposé ici » : les remèdes servis, dans l'ordre des dates de leurs conflits. Un créneau (qui,
// quel jour) ne se propose qu'UNE fois : le remède suivant qui le vise est `pris` (G4).
export function remedesDe(semaines) {
  const vus = new Set()
  return [...semaines].sort((a, b) => (a.debut < b.debut ? -1 : 1)).flatMap((s) => {
    const cartes = (s.equipes ?? []).flatMap((eq) => (eq.jours ?? []).flatMap((j) => j.cartes ?? []))
    return (s.conflits ?? []).filter((k) => k.remede).map((k) => {
      const x = k.remede
      const cle = `${x.equipe_id != null ? `e${x.equipe_id}` : `t${x.technicien_id ?? x.nom_personne ?? x.technicien_nom}`} ${x.date}`
      const pris = vus.has(cle)
      vus.add(cle)
      const carte = cartes.find((c) => c.installation_id === x.installation_id && (k.cartes ?? []).includes(c.intervention_id))
      return { ...x, conflit: k, pris, replanifier: true, ancienne_date: k.date, intervention_id: carte?.intervention_id,
        client: carte?.client ?? cartes.find((c) => c.installation_id === x.installation_id)?.client ?? x.reference,
        modifiable: (k.cartes ?? []).every((id) => cartes.find((c) => c.intervention_id === id)?.peut_modifier !== false) }
    })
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
    if (i >= 0) segments.push({ propose: p, debut: i, fin: i })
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
export const place = (g) => (g.fin > g.debut ? { gridColumn: `${g.debut + 2} / ${g.fin + 3}`, gridRow: g.rang + 1, ...(g.rang ? { marginTop: 0 } : {}) } : undefined)

export const cleLigne = (eq) => `e${eq.equipe_id ?? ''}t${eq.technicien_id ?? ''}`
export const ligneVisee = (eq) => (eq.equipe_id != null ? { equipe_id: eq.equipe_id, equipe_nom: eq.nom } : eq.technicien_id != null ? { technicien_id: eq.technicien_id, nom_personne: eq.nom } : {})

// Des jours d'absence, dits une fois par motif, du premier au dernier : « congé ven. 25 »,
// « véhicule au garage jusqu'au mer. 30 » (depuis le premier jour affiché), « … mar. 22 au jeu. 24 ».
export function direAbsences(jours, absents, motifDe) {
  const court = (d) => `${abrege(d)} ${quantieme(d)}`
  return jours.map((j) => j.date).filter((d) => absents.has(d)).reduce((l, d) => {
    const motif = (motifDe(d) ?? 'indisponible').toLowerCase()
    const suite = l[l.length - 1]
    if (suite?.motif === motif && decaler(suite.au, 1) === d) suite.au = d
    else l.push({ motif, du: d, au: d })
    return l
  }, []).map((x) => `${x.motif} ${x.au === x.du ? court(x.du) : x.du === jours[0].date ? `jusqu’au ${court(x.au)}` : `${court(x.du)} au ${court(x.au)}`}`)
}

// La phrase des chantiers déjà placés les jours d'une absence.
export const direPlaces = ({ liste, jusqua }) => [
  liste.length > 0 && `Déjà ${liste.length > 1 ? 'placés' : 'placé'} ces jours-là : ${liste.map((x) => `${x.client} (${[...new Set(x.jours)].map((d) => `${abrege(d)} ${quantieme(d)}`).join(', ')})`).join(', ')}. ${liste.length > 1 ? 'Ces chantiers ne bougent' : 'Ce chantier ne bouge'} pas tout seul : changez ${liste.length > 1 ? 'leur' : 'sa'} date.`,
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
