import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import installationsApi from '../../../api/installationsApi'
import { estAutoriseEntree } from '../../../router/moduleGating'

/* La coque transmet SON module.config (et le badge du rail) à ce qu'elle
   enveloppe, y compris un dialogue rendu en portail (la fiche plein écran) :
   la fiche redessine le même rail sans importer module.config (cycle sinon)
   ni recopier la liste des vues. Hors coque : `null`, aucun rail. */
export const ContexteCoque = createContext(null)

export const useCoqueChantiers = () => useContext(ContexteCoque)

/* L5 coque-cadre — vrai quand la coque remplit la fenêtre (vue du rail, bureau) :
   son en-tête porte alors le titre et la date, l'écran ne les redit pas. */
export const useCadrePlein = () => Boolean(useContext(ContexteCoque)?.plein)

/* ACHT1950 — un écran range un geste à lui dans « Plus » (le rail au bureau, la barre du bas au
   téléphone) tant que `actif` ; il en sort quand l'écran se ferme. `entree` = {label, icon}, constante. */
export function useGesteDansPlus(entree, actif, agir) {
  const poser = useContext(ContexteCoque)?.poserGeste
  const dernier = useRef(agir)
  useEffect(() => { dernier.current = agir })
  useEffect(() => {
    if (!poser || !actif) return undefined
    poser({ ...entree, onClick: () => dernier.current() })
    return () => poser(null)
  }, [poser, actif, entree])
}

/* Une vue du rail s'affiche dès que l'utilisateur a le DROIT de l'ouvrir : la garde
   de SA route (celle du routeur), jamais plus large. Sans route déclarée (config
   partielle) : la garde de l'entrée de menu. Lu par le rail et par la coque. */
export function peutOuvrirVue(config, chemin, role, permissions, roleNom) {
  const route = (config?.routes ?? []).find((r) => r.path === chemin)
  if (!route) {
    return (config?.nav?.items ?? []).some((it) => it.to === chemin && estAutoriseEntree(it, role, permissions, roleNom))
  }
  return !route.roles || estAutoriseEntree(route, role, permissions, roleNom)
}

/* ACHT1525 — le badge « Matériel » du rail a UNE source, la même sur tous les
   écrans : `manques_a_commander.chantiers` de `chantiers/materiel/` (la clé que
   l'écran Matériel affiche sous « Manques à commander »). Avant, chaque écran
   passait la sienne : Aujourd'hui lisait sa synthèse, Matériel sa réponse, et
   « Tous les chantiers » n'en passait aucune (pas de badge). La coque lit
   désormais la clé elle-même, une fois pour tous ses écrans (mémoire d'une
   minute, une seule lecture en vol). Un lecteur à qui la clé n'est pas servie
   (technicien : réponse réduite) n'a pas de badge, jamais un chiffre inventé. */
const DUREE_BADGE_MS = 60_000
let badge = { valeur: null, lueA: 0, enVol: null }
const abonnes = new Set()
const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }
const valeurBadge = () => badge.valeur

export const badgeDeLaReponse = (reponse) => {
  const n = reponse?.manques_a_commander?.chantiers
  return Number.isInteger(n) ? n : null
}

function poserBadge(valeur) {
  badge = { valeur, lueA: Date.now(), enVol: null }
  abonnes.forEach((f) => f())
}

function lireBadge() {
  if (badge.enVol || Date.now() - badge.lueA < DUREE_BADGE_MS) return
  if (typeof installationsApi?.getChantiersMateriel !== 'function') return
  badge = { ...badge, enVol: true }
  Promise.resolve()
    .then(() => installationsApi.getChantiersMateriel())
    .then((res) => poserBadge(badgeDeLaReponse(res?.data)))
    // Lecture refusée ou en panne : aucun badge, et pas de nouvelle tentative avant une minute.
    .catch(() => poserBadge(null))
}

/** Tests : repartir d'une mémoire vide. */
export function oublierBadgeMateriel() { badge = { valeur: null, lueA: 0, enVol: null } }

/* `actif` : le lecteur peut ouvrir la vue Matériel et le rail est affiché.
   `dejaLu` : l'écran Matériel vient de lire la même clé (aucune seconde lecture) ;
   `undefined` sur tout autre écran. */
export function useBadgeMateriel(actif, dejaLu) {
  const valeur = useSyncExternalStore(abonner, valeurBadge, valeurBadge)
  useEffect(() => {
    if (!actif) return
    if (dejaLu === undefined) lireBadge()
    else if (Number.isInteger(dejaLu) && dejaLu !== badge.valeur) poserBadge(dejaLu)
  }, [actif, dejaLu])
  if (!actif) return null
  return dejaLu === undefined ? valeur : (Number.isInteger(dejaLu) ? dejaLu : null)
}
