// L5S-227 — la file « Maintenant » lue par pages : 50 lignes, puis la suite. Contrat `relance_etape_v2.json`, bloc
// `ajout_l5s074_pages`. La liste à l'écran = le DÉBUT de la file (toutes sortes de gestes), suivi, sous un filtre, des
// lignes de ce canal lues plus loin (`horsTete`) : elles ne valent que sous ce filtre.
import crmApi from '../../../api/crmApi'
import { familleCanal } from './parcours'

export const PAGE = 50
/** Le plus grand `limite` que le serveur accepte. */
export const PAGE_MAXI = 200

/** Où en est la lecture : `suite` = le curseur du début de file ; `canal` / `suiteCanal` = la lecture d'un filtre. */
export const SANS_SUITE = { suite: null, canal: null, suiteCanal: null }

/** Le canal d'une ligne, rangé comme `file.canaux` du serveur : une tâche ou une visite d'abord. */
export function canalDeLigne(etape) {
  if (etape.est_tache || etape.canal === 'visite') return 'tache'
  if (etape.canal === 'email') return 'email'
  return familleCanal(etape.canal)
}

/** Par pages, chaque jeu de suites n'est servi qu'une fois : la ligne reprend le sien. */
function lignesServies(data) {
  return (data?.results ?? []).map((servie) => {
    if (!('suites_ref' in servie)) return servie
    const { suites_ref: ref, ...ligne } = servie
    return { ...ligne, suites: data.suites_par_type?.[ref] ?? {} }
  })
}

const nombreDe = (lignes) => lignes.filter((e) => !e.exemple && !e.part).length

/** Lit `nombre` lignes au moins (une page au moins), à partir de `curseur`. */
async function lirePages({ nombre = PAGE, curseur = null, canal = null, config }) {
  const lignes = []
  let suite = curseur
  let file = null
  do {
    const limite = Math.min(PAGE_MAXI, Math.max(PAGE, nombre - nombreDe(lignes)))
    const params = { scope: 'all', limite, ...(suite && { curseur: suite }), ...(canal && { canal }) }
    const { data } = await (config ? crmApi.getRelanceEtapesDues(params, config) : crmApi.getRelanceEtapesDues(params))
    // Cette route coupe par `curseur_suivant` seul : une autre coupe cacherait des lignes sans le dire.
    if (data?.next) throw new Error('liste partielle')
    lignes.push(...lignesServies(data))
    file = data?.file ?? file
    const avant = suite
    suite = data?.curseur_suivant ?? null
    if (suite === avant) break
  } while (suite && nombreDe(lignes) < nombre)
  return { lignes, suite, file }
}

/** La file relue sur la longueur déjà à l'écran (`avant`) : elle ne raccourcit jamais sous les yeux. */
export async function lireFile(avant, canal) {
  const tete = await lirePages({ nombre: nombreDe(avant.filter((e) => !e.horsTete)) || PAGE })
  const loin = avant.filter((e) => e.horsTete)
  if (!canal || !tete.suite || loin.length === 0) {
    return { etapes: tete.lignes, file: tete.file, pages: { ...SANS_SUITE, suite: tete.suite } }
  }
  const queue = await lirePages({ nombre: nombreDe(loin), curseur: tete.suite, canal })
  return {
    etapes: [...tete.lignes, ...queue.lignes.map((e) => ({ ...e, horsTete: true }))], file: queue.file ?? tete.file,
    pages: { suite: tete.suite, canal, suiteCanal: queue.suite },
  }
}

/** Le curseur de la suite pour `canal` (null : toute la file) ; null quand tout est là. */
export function suiteDe(pages, canal) {
  return canal && pages.canal === canal ? pages.suiteCanal : pages.suite
}

/** La page suivante : `fusionner(etapes)` la pose au bout de la liste, sans doublon ni déplacement de ce qui y est. */
export async function lireSuite(pages, canal, nombre = PAGE) {
  const { lignes, suite, file } = await lirePages({ nombre, curseur: suiteDe(pages, canal), canal, config: { suppressErrorToast: true } })
  const ids = new Set(lignes.map((e) => e.id))
  if (!canal) {
    return {
      file, pages: { ...SANS_SUITE, suite },
      fusionner: (etapes) => [...etapes.filter((e) => !e.horsTete && !ids.has(e.id)), ...lignes],
    }
  }
  return {
    file, pages: { suite: pages.suite, canal, suiteCanal: suite },
    fusionner: (etapes) => {
      // Une ligne née au bout du début de file est resservie ici : elle garde sa place.
      const tete = etapes.filter((e) => !e.horsTete)
      const connues = new Set(tete.map((e) => e.id))
      const loin = pages.canal === canal ? etapes.filter((e) => e.horsTete && !ids.has(e.id)) : []
      return [...tete, ...loin, ...lignes.filter((e) => !connues.has(e.id)).map((e) => ({ ...e, horsTete: true }))]
    },
  }
}

/** Le geste a rendu une ligne dont la place ne se voit pas d'ici : sous ce filtre, entre le début et la suite lue. */
export function placeInconnue(etapes, bloc, canal) {
  if (!canal || !etapes.some((e) => e.horsTete)) return false
  const connues = new Set(etapes.map((e) => e.id))
  return (bloc.lignes_ajoutees ?? []).some(({ apres, ligne }) => {
    const perdue = apres != null && !connues.has(apres)
    connues.add(ligne.id)
    return perdue && canalDeLigne(ligne) === canal
  })
}
