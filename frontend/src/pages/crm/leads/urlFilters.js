// LB22 — URL partageable (blueprint D5/I7) : module PUR encode/decode
// `filters` + `view` ↔ URLSearchParams. Zéro dépendance React — testable
// avec `node --test`.
//
// N'écrit/NE LIT que les clés qu'il gère (les clés de EMPTY_FILTERS +
// `view`) : `?lead=`/`?new=`/`?equipe=` (deep-links existants — lien fiche
// VX/onOpenDuplicate, raccourci clavier « c l », VX236 lien équipe) ne sont
// JAMAIS touchés — `writeFiltersToParams` ne fait que set/delete SES propres
// clés sur une copie du `URLSearchParams` reçu, tout le reste survit
// intact ; `readFiltersFromParams`/`readViewFromParams` ne lisent jamais que
// les leurs.
import { EMPTY_FILTERS } from '../../../features/crm/stages.js'

// L5F-307 (décision de Reda du 31/12/2026) : la page s'ouvre sur « Par étape »
// au bureau, sur la liste au téléphone ; un choix de la personne l'emporte.
export const DEFAULT_VIEW = 'kanban'
export const VUE_OUVERTURE_TEL = 'liste'
export const vueOuverture = (telephone) => (telephone ? VUE_OUVERTURE_TEL : DEFAULT_VIEW)
export const VALID_VIEWS = ['kanban', 'liste', 'calendrier', 'graphique', 'carte', 'prevision']

// La vue et les filtres gardés le temps de la session (LB49).
export const VIEW_KEY = 'taqinor.leads.view'
export const FILTERS_KEY = 'taqinor.leads.filters'
const gardeEnSession = (cle) => {
  try { return globalThis.sessionStorage?.getItem(cle) ?? null } catch { return null }
}

const FILTER_KEYS = Object.keys(EMPTY_FILTERS)

// Vrai si l'URL porte au moins UNE des clés de filtre gérées ici — sert à
// décider la priorité URL > localStorage > défauts au premier chargement
// (LeadsPage.jsx) : une URL collée (même partielle) gagne toujours sur les
// filtres persistés. La vue (`?view=`) est décidée séparément
// (`readViewFromParams` renvoie `null` si absente) : un lien qui ne porte
// QUE des filtres ne doit pas réinitialiser une vue déjà choisie, et
// inversement.
export function hasUrlFilterState(params) {
  return FILTER_KEYS.some((k) => params.has(k))
}

// Filtres dérivés de l'URL, complétés par EMPTY_FILTERS pour les clés
// absentes — jamais par localStorage : quand l'URL est la source retenue,
// elle l'est pour TOUTES les clés (comportement reproductible, jamais un
// mélange URL+localStorage sur une même page).
export function readFiltersFromParams(params) {
  const filters = { ...EMPTY_FILTERS }
  for (const key of FILTER_KEYS) {
    if (!params.has(key)) continue
    const raw = params.get(key)
    filters[key] = typeof EMPTY_FILTERS[key] === 'boolean' ? raw === 'true' : raw
  }
  return filters
}

// Vue dérivée de `?view=` — `null` si absente ou invalide (l'appelant garde
// alors sa propre valeur par défaut/localStorage).
export function readViewFromParams(params) {
  const v = params.get('view')
  return VALID_VIEWS.includes(v) ? v : null
}

// Nouveau URLSearchParams (jamais de mutation de `params`) : pose les clés
// de filtres NON-défaut + `view` (omise quand elle vaut `ouverture`, la vue
// d'ouverture de cet écran : une adresse sans `view` n'impose aucune vue ;
// `ouverture` nulle = toujours écrite), retire celles qui reviennent au défaut, et
// laisse TOUT le reste (lead/new/equipe, toute clé future inconnue)
// parfaitement intact — on ne touche jamais que les clés qu'on gère.
export function writeFiltersToParams(params, filters, view, ouverture = DEFAULT_VIEW) {
  const next = new URLSearchParams(params)
  const f = { ...EMPTY_FILTERS, ...(filters ?? {}) }
  for (const key of FILTER_KEYS) {
    const value = f[key]
    const isDefault = value === EMPTY_FILTERS[key] || value == null || value === ''
    if (isDefault) next.delete(key)
    else next.set(key, String(value))
  }
  // Au téléphone, `?view=liste` reçu dans l'adresse y reste (choix explicite) ;
  // la vue du bureau (« Par étape ») s'efface comme avant.
  const dejaEcrite = view !== DEFAULT_VIEW && next.get('view') === view
  if (!view || (view === ouverture && !dejaEcrite)) next.delete('view')
  else next.set('view', view)
  return next
}

// L5F-247 — la vue et les filtres d'ouverture, sans React : l'écran s'ouvre avec eux, et main.jsx
// les lit avant lui pour demander la première page au démarrage. L'adresse gagne sur la session, la
// session sur le défaut ; première ouverture (L5F-164) : « À traiter », la plus urgente d'abord.
// Les liens d'une personne ou d'une équipe ouvrent sa liste entière.
export function etatDOuverture(params, telephone) {
  const vueGardee = gardeEnSession(VIEW_KEY)
  const brut = gardeEnSession(FILTERS_KEY)
  const source = {
    url: !!readViewFromParams(params) || hasUrlFilterState(params),
    session: vueGardee != null || brut != null,
  }
  const view = readViewFromParams(params)
    ?? (VALID_VIEWS.includes(vueGardee) ? vueGardee : vueOuverture(telephone))
  if (hasUrlFilterState(params)) {
    return { view, source, filtresGardes: brut != null, filters: readFiltersFromParams(params) }
  }
  let gardes = {}
  try { gardes = JSON.parse(brut) } catch { console.warn('urlFilters (etatDOuverture) : session illisible, filtres par défaut') }
  const neuf = !source.url && !source.session && !params.has('owner') && !params.has('equipe')
  return {
    view,
    source,
    filtresGardes: brut != null,
    filters: {
      ...EMPTY_FILTERS,
      ...(gardes && typeof gardes === 'object' ? gardes : {}),
      ...(neuf ? { vue: 'a_traiter', tri: 'urgence' } : {}),
    },
  }
}
