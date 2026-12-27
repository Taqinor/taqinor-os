// PEM31-34 — ce que les écrans de la prise en main partagent (jetons v2, dates, lecture).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { fuseauMaroc } from '../../../lib/dateLocale'
import { lirePriseEnMain, signalerOuverture } from './priseEnMainApi'

// Jetons du langage v2 (LANGAGE.md), clair puis sombre.
export const JETONS = [
  '[--e:#0c1335] dark:[--e:#f3f5fb] [--d:#4a5072] dark:[--d:#a4abcb] [--l:#656b8c] dark:[--l:#8087a9]',
  '[--s:#fff] dark:[--s:#121a3f] [--f:#f5f4f0] dark:[--f:#1a2350] [--p:#ebe9e2] dark:[--p:#2a3566]',
  '[--t:rgba(12,19,53,0.08)] dark:[--t:rgba(255,255,255,0.14)] [--v:#1e7a57] dark:[--v:#3dbe8b]',
  '[--vf:#e6f2ec] dark:[--vf:#163a32] [--a:#0c1335] dark:[--a:#e2b54a] [--at:#e2b54a] dark:[--at:#0c1335]',
  'text-[color:var(--e)] tabular-nums text-left',
].join(' ')
export const PANNEAU = 'box-border rounded-[22px] bg-[var(--s)] shadow-[0_8px_24px_rgba(12,19,53,0.07),0_1px_2px_rgba(12,19,53,0.06)]'
export const OR = 'flex h-[52px] flex-none cursor-pointer items-center justify-center gap-2 rounded-[14px] border-0 bg-[#e2b54a] px-6 text-sm font-bold text-[#0c1335] no-underline shadow-[0_8px_20px_rgba(201,154,43,0.38)]'
export const BOUTON = 'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 px-4 text-sm font-semibold text-[color:var(--e)] no-underline'
export const TITRE = 'm-0 font-[family-name:var(--font-display)] tracking-[-0.01em]'

// Une seule action dorée : sous l'aide en plein écran (téléphone), le doré est à
// elle et celui de l'écran recouvert passe en style secondaire.
const RECOUVERT = 'flex h-[52px] flex-none cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-solid border-[var(--t)] bg-[var(--f)] px-6 text-sm font-bold text-[color:var(--e)] no-underline'
// Compté : la ligne qui ouvre sa réponse recouvre comme le panneau, et ils peuvent se croiser.
let recouvert = 0
const abonnes = new Set()
const abonner = (rappel) => { abonnes.add(rappel); return () => abonnes.delete(rappel) }
export function recouvrirEcran(oui) { recouvert += oui ? 1 : -1; abonnes.forEach((r) => r()) }
export const useActionDoree = (dore = OR) => (useSyncExternalStore(abonner, () => recouvert > 0) ? RECOUVERT : dore)
// A2-02 — tant que la carte montre son bouton doré, les boutons de l'écran hôte s'effacent (K17).
let cartesDorees = 0
export function poserCarteDoree() {
  cartesDorees += 1
  abonnes.forEach((r) => r())
  return () => { cartesDorees -= 1; abonnes.forEach((r) => r()) }
}
export const useCarteDoree = () => useSyncExternalStore(abonner, () => cartesDorees > 0)
// Maquette `Geste` — « ? Aide » ouverte au bureau : la carte lui laisse sa colonne, le geste se
// désigne dans la page (bande en tête de liste, repère doré).
let aides = 0
export function poserAide() {
  aides += 1
  abonnes.forEach((r) => r())
  return () => { aides -= 1; abonnes.forEach((r) => r()) }
}
export const useAideOuverte = () => useSyncExternalStore(abonner, () => aides > 0)

// Où vit chaque geste du technicien : la partie du chantier à ouvrir, ou la fin de journée. Leur
// `chemin` servi est « Ma journée » : c'est elle qui trouve le chantier du jour.
export const LIEUX = {
  cocher_materiel: { partie: 'prep' },
  pointer_arrivee: { partie: 'trajet' },
  signer_securite: { partie: 'safety' },
  prendre_photos: { partie: 'photos' },
  remplir_fiche: { partie: 'fiche' },
  scanner_series: { partie: 'serials' },
  noter_consommation: { partie: 'conso' },
  signaler_reserve: { partie: 'reserves' },
  signer_fin_journee: { fin: true, partie: 'signature' },
  cloturer_chantier: { fin: true },
}
// B4-01 — la signature du dernier jour se prend dans sa partie du chantier ; la fin de journée
// n'ouvre qu'une fois le client signé.
export const adresseDe = (cle, id, { signe } = {}) => {
  const { fin, partie } = LIEUX[cle]
  return partie && !(fin && signe)
    ? `/ma-journee/sur-le-toit/${id}?detail=${partie}` : `/ma-journee/fin-de-journee/${id}`
}

export const aFaire = (g) => g.etat === 'a_faire' || g.etat === 'nouveau'
// Ce qui reste à proposer : un geste fait sur ce téléphone, en file d'envoi, ne l'est plus.
export const reste = (g) => aFaire(g) && !g.attente
/* C-17, K21 — le SEUL décompte de la prise en main : un « savait déjà » n'est
   ni fait ni à faire. `gestes` : ceux d'un palier, ou de plusieurs.
   K11/B4-06 — un « nouveau » est arrivé après coup : il s'annonce à part (`annexe`), sans rouvrir
   un palier fait. */
export function decompte(gestes) {
  const nouveaux = gestes.filter((g) => g.etat === 'nouveau').length
  const sus = gestes.filter((g) => g.etat === 'sait_deja').length
  const faits = gestes.filter((g) => g.etat === 'fait').length
  const total = gestes.length - sus - nouveaux
  // Fait sur ce téléphone, pas encore reçu : compté à part, jamais comme une preuve (C11).
  const enAttente = gestes.filter((g) => g.attente && g.etat === 'a_faire').length
  const dits = faits + enAttente
  const aEnvoyer = enAttente ? `dont ${enAttente} à envoyer` : ''
  const dejaSus = sus ? `${sus} déjà ${sus > 1 ? 'sus' : 'su'}` : ''
  const annonce = nouveaux ? `${nouveaux} ${nouveaux > 1 ? 'nouveaux' : 'nouveau'}` : ''
  const annexe = [annonce, dejaSus]
    .filter(Boolean).join(' · ')
  return {
    faits, dits, aEnvoyer, sus, total, annexe, annonce,
    restants: total - faits,
    fini: total > 0 && faits === total,
    // Sans rien à compter, pas de « 0 sur 0 ».
    texte: [total ? `${dits} sur ${total}` : '', aEnvoyer, annexe].filter(Boolean).join(' · '),
  }
}
export const PASTILLE_NOUVEAU = 'inline-flex h-6 items-center rounded-full bg-[var(--a)] px-2.5 text-xs font-bold text-[color:var(--at)]'
export const prenomDe = (nom) => (nom ?? '').split(' ')[0]
// B4-03, A6-04 — « Aujourd’hui » et « Cette semaine » faits, pas encore « Prêt » : la suite est au
// référent. Une seule phrase pour la carte, « Tous mes gestes » et « Ma journée ».
export function phraseAConfirmer(donnees) {
  if (!donnees?.referent || donnees.pret) return null
  const debut = donnees.paliers.filter((p) => p.cle !== 'ensuite').flatMap((p) => p.gestes)
  return debut.length && debut.every((g) => g.etat !== 'a_faire')
    ? `Vos gestes sont faits. ${prenomDe(donnees.referent.nom)} doit maintenant confirmer vous avoir vu faire.` : null
}

/* Z10 N-09 — validée et rien de nouveau : l'état de fin se voit une fois sur ce poste, puis plus
   de carte (« ? Aide » la garde). Un mot arrivé ensuite se montre une fois à son tour. */
const FIN_VUE = 'priseEnMain.finVue'
export function useFin(donnees) {
  const fin = donnees?.pret && !donnees.paliers.some((p) => p.gestes.some((g) => g.etat === 'nouveau'))
    ? [donnees.pret.le, donnees.mots?.[0]?.le].filter(Boolean).sort().at(-1)
    : null
  // Lu une fois par fin : la carte montrée à l'instant reste à l'écran.
  const retiree = useMemo(() => {
    try { return fin !== null && window.localStorage.getItem(FIN_VUE) === fin } catch { return false }
  }, [fin])
  return { fin, retiree }
}
export const marquerFinVue = (fin) => {
  // Stockage refusé : la carte reste, rien d'autre à dire.
  try { window.localStorage.setItem(FIN_VUE, fin); return true } catch { return false }
}
export const chemin = (g) => g.chemin.replace(/\/:[^/]+/g, '')

// Z24 A4-01, B4-08 (K6) — ces deux gestes ne se prouvent que par l'écran réellement affiché
// (`usePriseEnMain(…, cle)`) : un bouton qui y mène, ou ailleurs, n'envoie rien.
export const preuveParEcran = (g) => g.cle === 'ouvrir_file_du_jour' || g.cle === 'ouvrir_ma_journee'
  || g.cle === 'voir_pdf_devis'
// Toucher un lien signale l'ouverture ; un échec ne gêne pas la navigation. N'envoient rien : un
// geste prouvé par l'écran, et un « nouveau », qui reste annoncé sur l'écran où l'on va (B4-07).
export const signalerClic = (g) => {
  if (!preuveParEcran(g) && g.etat !== 'nouveau') Promise.resolve(signalerOuverture(g.cle)).catch(() => {})
}

/* Ces gestes ne se font pas sur la fiche d'exemple : une décision ou un encaissement demandent un
   vrai client, et sans la fiche (`detourne`) il n'y a pas de visite à planifier. Ni bouton doré,
   ni « Y aller » : la phrase. */
export const surUnVraiClient = (g) => g.cle === 'noter_decision' || g.cle === 'encaisser_paiement'
  || (g.cle === 'planifier_visite' && !!g.detourne)
export const PHRASE_VRAI_CLIENT = 'Ce geste se fera sur votre premier vrai client.'
// Z26 A5-14 — dit au référent et au Directeur, rien n'étant offert faute de visite.
export const SANS_VISITE = 'Ses gestes commenceront à sa première visite attribuée.'

/* Z22 A3-09 — un rappel posé reporte la touche : depuis la file, la ligne de la fiche d'exemple
   est sous « 7 prochains jours ». La file qui répond annule l'événement, puis appelle `montrer`
   (sa ligne est affichée) ou `sinon` (elle n'y est pas : la fiche la montre). */
export const MONTRER_EXEMPLE = 'relances:montrer-exemple'

// Heure du Maroc, quelle que soit la base de fuseaux du poste (P94-08).
const format = (iso, options) => {
  const d = new Date(iso)
  return new Intl.DateTimeFormat('fr-FR', { timeZone: fuseauMaroc(d), ...options }).format(d)
}
export const dateDite = (iso, options = { day: 'numeric', month: 'long' }) => format(iso, options)

// Le réglage « me proposer de l'aide » : gardé sur ce téléphone, aucun champ serveur.
const SANS_AIDE = 'priseEnMain.sansAide'
export const proposeAide = () => { try { return window.localStorage.getItem(SANS_AIDE) !== '1' } catch { return true } }
// Rend `false` quand le téléphone refuse d'enregistrer : l'écran le dit.
export const reglerAide = (oui) => {
  try {
    if (oui) window.localStorage.removeItem(SANS_AIDE); else window.localStorage.setItem(SANS_AIDE, '1')
    return true
  } catch { return false }
}
// `moi` ne porte pas de rôle : le Technicien se reconnaît à son premier geste.
export const estTechnicien = (donnees) => donnees.paliers.some((p) => p.gestes.some((g) => g.cle === 'ouvrir_ma_journee'))
/* B3-03 — où chaque métier retourne une fois validé, lu sur ses gestes (un premier geste masqué ne
   change pas le métier). Hors commerce et terrain : l'accueil, que tout le monde ouvre. */
export function retourDuMetier(donnees) {
  if (estTechnicien(donnees)) return { libelle: 'Retour à ma journée', vers: '/ma-journee', essayer: 'Essayer sur ma prochaine intervention' }
  const essayer = 'Essayer sur mon prochain devis'
  const commerce = donnees.paliers.some((p) => p.gestes.some((g) => chemin(g) === '/crm/relances'))
  return commerce ? { libelle: 'Retour à ma file du jour', vers: '/crm/relances', essayer }
    : { libelle: 'Retour à l’accueil', vers: '/apps', essayer }
}
export const jour = (iso) => format(iso, { weekday: 'short', day: 'numeric', month: 'short' })
export const heure = (iso) => format(iso, { hour: 'numeric', minute: '2-digit' }).replace(':', ' h ').replace(/^0(?=\d)/, '')

// Un geste vient d'être coché : la carte, l'aide et l'accueil relisent tous la réponse « moi ».
export const COCHEE = 'priseEnMain:cochee'

/* La réponse `moi` : `undefined` pendant la lecture, `null` sans accord ou en
   erreur. `lire` doit être stable ; `cle` qui change fait relire, une coche aussi. */
export function useMoi(lire = lirePriseEnMain, cle = '') {
  const [donnees, setDonnees] = useState(undefined)
  const [tour, setTour] = useState(0)
  useEffect(() => {
    const recharger = () => setTour((t) => t + 1)
    window.addEventListener(COCHEE, recharger)
    return () => window.removeEventListener(COCHEE, recharger)
  }, [])
  useEffect(() => {
    let vivant = true
    Promise.resolve()
      .then(lire)
      .then((d) => { if (vivant) setDonnees(d?.accorde && d.paliers?.length ? d : null) })
      // Comme `usePriseEnMain` : une relecture ratée n'efface pas l'affiché ; un accès retiré, si.
      .catch((err) => { if (vivant) setDonnees((avant) => (avant && ![401, 403, 404].includes(err?.response?.status) ? avant : null)) })
    return () => { vivant = false }
  }, [lire, cle, tour])
  return donnees
}
