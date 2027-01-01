// Lot 7 (V-E-09) — l'état de la liste des devis vit dans l'URL : onglet, statut, recherche, tri, page, client,
// équipe, vieux brouillons, corrigés, versions remplacées, affichage. Recharger ou revenir le retrouve. Les liens
// profonds d'avant (`?statut=`, `?q=`, `?devis=`, `?equipe=`, `?variantes=`, `?design3d=`) gardent leur sens :
// chaque écriture FUSIONNE avec l'URL en place, elle ne la remplace jamais.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STATUT_DISPLAY } from './devisListConstants.js'

// Les onglets, dans l'ordre de la maquette ; les clés sont celles du serveur (`GET devis/onglets/`).
export const ONGLETS_DEVIS = [
  { cle: 'tous', libelle: 'Tous' },
  { cle: 'a_envoyer', libelle: 'À envoyer' },
  { cle: 'jamais_ouverts', libelle: 'Jamais ouverts' },
  { cle: 'ouverts_sans_reponse', libelle: 'Ouverts sans réponse' },
  { cle: 'expirent_bientot', libelle: 'Expirent bientôt' },
  { cle: 'acceptes_a_facturer', libelle: 'Acceptés à facturer' },
]
const TRIS = new Set(['client', 'date_creation', 'modification', 'total'])
const VUES_BROUILLONS = new Set(['vieux', 'ranges'])

// Ce que « Tout effacer » retire. Le tri et l'affichage Liste/Board ne sont pas des filtres.
const PARAMS_FILTRES = ['onglet', 'statut', 'q', 'client', 'equipe', 'brouillons', 'corriges', 'remplacees']
// Un lien profond désigne UN devis de la vue d'avant : changer de filtre le retire, sinon il reviendrait au
// rechargement au milieu d'une vue qui ne le contient pas.
const PARAMS_D_UN_DEVIS = ['devis', 'variantes', 'design3d']

const statutValide = (s) => (s && (s === 'tous' || STATUT_DISPLAY[s]) ? s : 'tous')
const entier = (v) => (/^\d+$/.test(v ?? '') && Number(v) > 0 ? Number(v) : null)

function lireUrl(sp) {
  const onglet = sp.get('onglet')
  const tri = sp.get('tri') ?? ''
  const brouillons = sp.get('brouillons')
  return {
    onglet: ONGLETS_DEVIS.some((o) => o.cle === onglet) ? onglet : 'tous',
    tri: TRIS.has(tri.replace(/^-/, '')) ? tri : '',
    brouillons: VUES_BROUILLONS.has(brouillons) ? brouillons : '',
    client: entier(sp.get('client')),
    corriges: sp.get('corriges') === '1',
    showSuperseded: sp.get('remplacees') === '1',
    page: entier(sp.get('page')) ?? 1,
    viewMode: sp.get('vue') === 'board' ? 'board' : 'liste',
    qServeur: (sp.get('q') ?? '').trim(),
    // Un filtre ou un devis désigné par l'adresse.
    filtree: [...PARAMS_FILTRES, ...PARAMS_D_UN_DEVIS].some((c) => sp.has(c)),
  }
}

export function useListeUrlEtat(searchParams, setSearchParams) {
  const url = useMemo(() => lireUrl(searchParams), [searchParams])

  // Deux écritures dans le même geste partent du même état : la seconde voit la première.
  const courante = useRef(searchParams)
  useEffect(() => { courante.current = searchParams }, [searchParams])
  const ecrire = useCallback((modifs, { etape = false } = {}) => {
    const suite = new URLSearchParams(courante.current)
    const cles = Object.keys(modifs)
    if (cles.some((c) => PARAMS_FILTRES.includes(c))) PARAMS_D_UN_DEVIS.forEach((c) => suite.delete(c))
    // Un autre filtre ou un autre tri revient à la première page.
    if (cles.some((c) => PARAMS_FILTRES.includes(c) || c === 'tri')) suite.delete('page')
    for (const [cle, valeur] of Object.entries(modifs)) {
      if (valeur === null || valeur === undefined || valeur === '' || valeur === false) suite.delete(cle)
      else suite.set(cle, valeur === true ? '1' : String(valeur))
    }
    if (suite.toString() === courante.current.toString()) return
    courante.current = suite
    setSearchParams(suite, { replace: !etape })
  }, [setSearchParams])

  // ── Filtre statut + recherche (référence / client) ──
  // QX12 — deep-link ?statut=<key> pré-règle le filtre au montage (liens de
  // notification / Dashboard). Une valeur inconnue retombe sur « tous ».
  const [statutFilter, setStatutFilter] = useState(() => {
    const s = searchParams.get('statut')
    return s && (s === 'tous' || STATUT_DISPLAY[s]) ? s : 'tous'
  })
  // VX250 — deep-link ?q=<texte> pré-règle la recherche (référence/client) au montage — même convention que
  // ?statut= ci-dessus (LIST_ROUTE.devis, « voir tout » de GlobalSearch/⌘K, RelationCounters).
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')

  // L'URL change AILLEURS (retour du navigateur, lien du menu) : l'écran suit. La recherche que l'écran vient
  // d'écrire lui-même n'est pas relue — elle effacerait ce qui a été tapé depuis.
  const statutUrl = statutValide(searchParams.get('statut'))
  const [statutUrlVu, setStatutUrlVu] = useState(statutUrl)
  if (statutUrl !== statutUrlVu) {
    setStatutUrlVu(statutUrl)
    setStatutFilter(statutUrl)
  }
  const [qVu, setQVu] = useState(url.qServeur)
  const [qEcrit, setQEcrit] = useState(url.qServeur)
  if (url.qServeur !== qVu) {
    setQVu(url.qServeur)
    if (url.qServeur !== qEcrit) setQuery(url.qServeur)
  }
  // La recherche part 300 ms après la dernière frappe.
  useEffect(() => {
    const q = query.trim()
    const t = setTimeout(() => {
      setQEcrit(q)
      ecrire(q === (courante.current.get('q') ?? '').trim() ? {} : { q })
    }, 300)
    return () => clearTimeout(t)
  }, [query, ecrire])

  const changerStatut = useCallback((s) => {
    setStatutFilter(statutValide(s))
    ecrire({ statut: s === 'tous' ? null : s })
  }, [ecrire])

  const effacerFiltres = useCallback(() => {
    setStatutFilter('tous')
    setQuery('')
    setQEcrit('')
    ecrire({ ...Object.fromEntries(PARAMS_FILTRES.map((c) => [c, null])), tri: null })
  }, [ecrire])

  // Une vue de brouillons (vieux / rangés) est une vue à part : ni onglet, ni statut, ni « corrigés ».
  const voirBrouillons = useCallback((lesquels) => {
    setStatutFilter('tous')
    ecrire({ brouillons: lesquels, onglet: null, statut: null, corriges: null, tri: null })
  }, [ecrire])

  // WIR21 — une vue enregistrée décrit TOUTE la vue : ce qu'elle ne nomme pas est remis à zéro.
  const appliquerVue = useCallback((configuration) => {
    const c = configuration ?? {}
    const statut = statutValide(c.statutFilter)
    setStatutFilter(statut)
    setQuery(c.query ?? '')
    setQEcrit((c.query ?? '').trim())
    ecrire({
      ...Object.fromEntries(PARAMS_FILTRES.map((p) => [p, null])),
      statut: statut === 'tous' ? null : statut, q: (c.query ?? '').trim(), onglet: c.onglet, tri: c.tri,
      brouillons: c.brouillons, corriges: c.corriges, remplacees: c.remplacees,
      client: c.client, equipe: c.equipe,
    })
  }, [ecrire])

  return {
    ...url, ecrire, statutFilter, changerStatut, query, setQuery, effacerFiltres, voirBrouillons, appliquerVue,
    equipeId: searchParams.get('equipe'),
  }
}
