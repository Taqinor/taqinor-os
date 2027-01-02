// État de la liste des factures (vue, filtres, recherche, tri, facture ouverte), lu et
// écrit dans l'adresse : recharger la page ou partager le lien rend la même liste.
import { useState } from 'react'
import { decimalesDe, lireTri, triSuivant } from '../triListe.js'
import { useEtatAdresse } from '../gabaritListe'
import { adresseDeVue, chercherFactures, compterVues, dansVue, lireVue, totalReste, totalRetenues, trierFactures, TRIS_FACTURE } from './vueFactures.js'

const REGLAGES = ['vue', 'statut', 'etat', 'type', 'q', 'tri']
const PREMIER_SENS = { date: 'desc', total: 'desc', reste: 'desc' }

export default function useVueFactures(factures) {
  const [searchParams, changer] = useEtatAdresse()
  const { vue, etat } = lireVue(searchParams)
  const type = searchParams.get('type') ?? ''
  const tri = lireTri(searchParams.get('tri'), TRIS_FACTURE)
  // VX250 — `?q=` (palette, fiches 360°) pré-règle la recherche ; la frappe reste
  // locale et l'adresse la suit.
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const chercher = (q) => { setSearch(q); changer({ q }) }

  const trouvees = chercherFactures(factures, { q: search, type, etat })
  // `?facture=<id>` (Encaissements, « À faire ») ouvre la fiche, même hors de la vue.
  const cible = searchParams.get('facture') || ''
  const comptes = compterVues(trouvees)
  const visibles = trierFactures(dansVue(trouvees, vue, cible), tri)
  // Le nombre et les totaux sont ceux de l'onglet : la facture d'un lien s'ajoute aux
  // lignes montrées sans être comptée quand elle n'en fait pas partie.
  const deLaVue = trierFactures(dansVue(trouvees, vue), tri)
  const ouverteId = searchParams.get('id') || cible
  const rang = deLaVue.findIndex((f) => String(f.id) === ouverteId)
  return {
    vue, etat, type, tri, search, chercher, comptes, visibles, deLaVue, nombre: deLaVue.length, rang,
    // Une facture ouverte par un lien reste ouverte même hors de la vue courante.
    ouverte: ouverteId ? factures.find((f) => String(f.id) === ouverteId) ?? null : null,
    pleine: searchParams.get('plein') === '1',
    kanban: searchParams.get('affichage') === 'kanban',
    total: totalReste(deLaVue),
    retenues: totalRetenues(deLaVue),
    decimals: decimalesDe(factures.flatMap((f) => [f.total_ttc, f.montant_du, f.montant_exigible])),
    filtresActifs: [type, etat].filter(Boolean).length,
    changerVue: (v) => changer({ vue: v === 'toutes' ? '' : v, statut: '' }),
    // `statut` est l'ancienne adresse : le premier réglage la remplace par les nouvelles.
    filtrer: (valeurs) => changer({ vue: vue === 'toutes' ? '' : vue, etat, statut: '', ...valeurs }),
    trierPar: (cle) => changer({ tri: triSuivant(tri, cle, PREMIER_SENS) }),
    ouvrir: (f) => changer({ id: f.id, facture: '' }),
    fermer: () => changer({ id: '', facture: '', plein: '' }),
    basculerPleine: () => changer({ plein: searchParams.get('plein') === '1' ? '' : '1' }),
    afficher: (mode) => changer({ affichage: mode === 'kanban' ? 'kanban' : '' }),
    configuration: { vue, etat, type, q: search, tri: searchParams.get('tri') ?? '' },
    // La vue par défaut, appliquée au chargement, n'efface jamais un réglage déjà à l'écran.
    appliquer: (configuration, { initiale = false } = {}) => {
      if (initiale && REGLAGES.some((cle) => searchParams.get(cle))) return
      const adresse = adresseDeVue(configuration)
      changer(adresse)
      if (adresse.q !== undefined) setSearch(adresse.q)
    },
  }
}
