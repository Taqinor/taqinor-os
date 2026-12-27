/* PEM45/46 — jetons (maquettes `Dir*`, LANGAGE.md), dates, erreurs et lecture du Directeur. */
import { useEffect, useState } from 'react'
import { fuseauMaroc } from '../../../lib/dateLocale'

// « Nouvel employé » : l'écran des comptes, ouvert sur le formulaire.
export const NOUVEL_EMPLOYE = '/admin/users?nouveau=employe'

// Jetons du langage v2, clair puis sombre.
export const PAGE = [
  '[--e:#0c1335] dark:[--e:#f3f5fb] [--d:#4a5072] dark:[--d:#a4abcb] [--l:#656b8c] dark:[--l:#8087a9]',
  '[--s:#fff] dark:[--s:#121a3f] [--f:#f5f4f0] dark:[--f:#1a2350] [--p:#ebe9e2] dark:[--p:#2a3566]',
  '[--t:rgba(12,19,53,0.08)] dark:[--t:rgba(255,255,255,0.14)] [--v:#1e7a57] dark:[--v:#3dbe8b]',
  '[--af:#fbf6e6] dark:[--af:#2b2a2a] [--ab:#efdfae] dark:[--ab:#6b5a22] [--at:#5b4a12] dark:[--at:#f0d48a]',
  'mx-auto max-w-[1364px] tabular-nums text-left text-[color:var(--e)]',
].join(' ')
export const CARTE = 'rounded-[22px] bg-[var(--s)] shadow-[0_8px_24px_rgba(12,19,53,0.07),0_1px_2px_rgba(12,19,53,0.06)]'
export const TITRE = 'm-0 font-[family-name:var(--font-display)] font-semibold tracking-[-0.01em]'
const BASE = 'inline-flex items-center justify-center gap-2 border-0 font-semibold no-underline cursor-pointer disabled:cursor-default disabled:opacity-50'
export const OR = `${BASE} h-[52px] rounded-[14px] bg-[#e2b54a] px-6 text-[15px] !font-bold text-[#0c1335] shadow-[0_8px_20px_rgba(201,154,43,0.36),inset_0_1px_0_rgba(255,255,255,0.45)]`
export const BOUTON = `${BASE} min-h-11 rounded-xl bg-[var(--f)] px-4 text-sm text-[color:var(--e)]`
export const LIEN = `${BASE} min-h-11 bg-transparent px-1 text-[13px] text-[#1f4fd8] dark:text-[#8fb0ff]`
export const CHAMP = 'box-border min-h-11 w-full rounded-xl border border-solid border-[var(--t)] bg-[var(--s)] px-3 text-sm text-[color:var(--e)]'

const format = (instant, fuseau, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: fuseau, ...options }).format(instant)
const JOUR = { weekday: 'short', day: 'numeric', month: 'short' }
// Une date seule (« 2026-12-28 ») ne change pas de jour avec le fuseau.
export const dateSeule = (iso, options = JOUR) => format(new Date(`${iso}T12:00:00Z`), 'UTC', options)
export const jour = (iso) => format(new Date(iso), fuseauMaroc(new Date(iso)), JOUR)
// Devant le point d'une phrase : sans celui de l'abréviation (« le sam. 26 déc. », pas « déc.. »).
export const jourFinDePhrase = (iso) => jour(iso).replace(/\.$/, '')
export const heure = (iso) => {
  const d = new Date(iso)
  return format(d, fuseauMaroc(d), { hour: 'numeric', minute: '2-digit' }).replace(':', ' h ').replace(/^0(?=\d h)/, '')
}
export const jourHeure = (iso) => `${jour(iso)} ${heure(iso)}`
// « mar. 29 déc. à 9 h 31 », pour une trace dite en phrase.
export const jourAHeure = (iso) => `${jour(iso)} à ${heure(iso)}`
export const prenom = (nom) => nom.split(' ')[0]
// « de Nour », « d’Anas », « d’Hamid » ; un y suivi d'une voyelle ne s'élide pas (« de Youssef »).
const ELIDE = /^([aàâeéèêëiîïoôöuùûü]|h|y(?![aàâeéèêëiîïoôöuùûü]))/i
export const de = (nom) => (ELIDE.test(nom) ? `d’${nom}` : `de ${nom}`)
// « 0 geste », « 1 geste », « 2 gestes ».
export const compter = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
export const gestesDe = (fiche) => fiche.paliers.flatMap((p) => p.gestes)
// B5-05 — il a des gestes à montrer et tous sont réglés : le référent est attendu.
export const aValider = (fiche) => fiche.validation_possible && fiche.paliers.slice(0, 2).some((p) => p.gestes.length > 0)
export const PASTILLE_A_VALIDER = 'inline-block rounded-full bg-[#0c1335] px-2.5 py-0.5 text-xs font-bold text-white dark:bg-white dark:text-[#0c1335]'

// Le message du serveur, rangé par champ ; `detail` quand il n'en nomme aucun.
// `error` est l'enveloppe technique que l'API pose à côté des champs.
export function erreursDe(erreur) {
  const corps = erreur?.response?.data
  if (!corps || typeof corps !== 'object') return { detail: 'La demande n’a pas abouti. Réessayez.' }
  const { error, ...champs } = corps
  if (!Object.keys(champs).length) return { detail: error?.message ?? 'La demande n’a pas abouti. Réessayez.' }
  return Object.fromEntries(Object.entries(champs).map(([champ, m]) => [champ, [m].flat().join(' ')]))
}

/* Charge une lecture ; `indisponible` quand l'API répond 404 (interrupteur éteint). */
export function useLecture(lire) {
  const [etat, setEtat] = useState({ donnees: null, erreur: null })
  useEffect(() => {
    let vivant = true
    lire().then(
      (donnees) => vivant && setEtat({ donnees, erreur: null }),
      (e) => vivant && setEtat({ donnees: null, erreur: e }),
    )
    return () => { vivant = false }
  }, [lire])
  return { ...etat, remplacer: (donnees) => setEtat({ donnees, erreur: null }) }
}
