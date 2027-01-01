// GED13 — Filtres & recherche avancée (frontend). Barre de recherche
// plein-texte (GED11, endpoint /recherche) avec bascule recherche sémantique
// (GED12, dégrade en plein-texte sans clé), plus un filtre par tag de la
// taxonomie (GED9). La logique pure (params, normalisation, filtrage client)
// vit dans `search.js` (testée). Affiche les résultats dans une table FR.
import { useEffect, useMemo, useState } from 'react'
import {
  Search, Loader2, Inbox, X, Star, Clock, BookmarkPlus, Trash2,
} from 'lucide-react'
import gedApi from '../../api/gedApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import {
  Card, CardContent, Button, EmptyState, Badge, Input, Checkbox, toast,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import ResultatsRecherche from './ResultatsRecherche'
import {
  rows, normalizeQuery, hasActiveSearch, filterDocuments,
} from './search.js'

// ADOC30 — une liste GED paginée se lit EN ENTIER (StandardPagination : 50
// par défaut, 200 max) : jamais la seule première page.
const toutesLesPages = async (appel, params) => {
  const res = await fetchAllPages(
    (page) => appel({ ...params, page, page_size: 200 }).then((r) => r?.data))
  return Array.isArray(res) ? res : (res?.results ?? [])
}

/** Un document de la bibliothèque, dit comme une ligne trouvée. */
const enPiece = (d) => ({
  source: 'document', id: d.id, nom: d.nom, mime: d.derniere_mime || '', date: d.created_at || d.updated_at,
  auteur: d.created_by_nom || '', origine: null, client_nom: '',
})

export default function GedSearch({ onOpenDocument, ocrActif = false } = {}) {
  const [query, setQuery] = useState('')
  const [semantic, setSemantic] = useState(false)
  const [tagId, setTagId] = useState('')
  const [tags, setTags] = useState([])
  const [results, setResults] = useState([])
  const [total, setTotal] = useState(0)
  const [mode, setMode] = useState(null) // 'plein-texte' | 'semantique' | null
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [searched, setSearched] = useState(false)

  // ZGED7/13 — favoris & récents PERSONNELS (jamais ceux d'un collègue).
  const [favoris, setFavoris] = useState(null)
  const [recents, setRecents] = useState(null)
  // ZGED8 — vues enregistrées (recherches/filtres sauvegardés, partageables).
  const [vues, setVues] = useState([])
  const [saveVueOpen, setSaveVueOpen] = useState(false)
  const [vueNom, setVueNom] = useState('')
  const [vuePartagee, setVuePartagee] = useState(false)
  const [savingVue, setSavingVue] = useState(false)

  const loadVues = () => {
    // ADOC195 — vues lues EN ENTIER (au-delà de 50, plus rien ne manque).
    toutesLesPages(gedApi.getVues).then(setVues).catch(() => setVues([]))
  }

  // Charge la taxonomie de tags (filtre par tag) + favoris/récents/vues.
  useEffect(() => {
    let alive = true
    toutesLesPages(gedApi.getTags) // ADOC195 — tous les tags, pas la page 1
      .then((t) => { if (alive) setTags(t) })
      .catch(() => { if (alive) setTags([]) })
    gedApi.getMesFavoris()
      .then((r) => { if (alive) setFavoris(r.data) })
      .catch(() => { if (alive) setFavoris({ dossiers: [], documents: [] }) })
    gedApi.getMesRecents({ limit: 5 })
      .then((r) => { if (alive) setRecents(r.data) })
      .catch(() => { if (alive) setRecents({ consultes: [], deposes: [] }) })
    if (alive) loadVues()
    return () => { alive = false }
  }, [])

  const active = useMemo(
    () => hasActiveSearch({ query, tag: tagId }), [query, tagId])

  // ADOC33 — la recherche reçoit SES critères (fonction pure) : une vue
  // enregistrée lance la recherche avec les siens dès le premier clic,
  // jamais avec des états React encore périmés.
  const runSearchWith = ({ query: qBrut = '', tagId: tag = '', semantic: sem = false }) => {
    const q = normalizeQuery(qBrut)
    if (!hasActiveSearch({ query: qBrut, tag })) return
    setLoading(true)
    setError(null)
    setSearched(true)
    // DT-39 — par les mots : la bibliothèque ET les pièces jointes des fiches.
    // Avec un tag, ou par le sens : des documents de la bibliothèque seulement.
    let appel
    if (q && !tag && !sem) {
      appel = gedApi.rechercherPieces({ q }).then((r) => ({ mode: 'plein-texte', ...r.data }))
    } else {
      const lus = q
        ? (sem ? gedApi.semanticSearch({ q }) : gedApi.searchDocuments({ q }))
          .then((r) => ({ mode: r?.data?.mode || (sem ? 'semantique' : 'plein-texte'), documents: rows(r) }))
        // ADOC30 — liste par tag lue EN ENTIER (toutes les pages).
        : toutesLesPages(gedApi.getDocuments, { tag }).then((documents) => ({ mode: null, documents }))
      appel = lus.then(({ mode: m, documents }) => {
        const pieces = (q && tag ? filterDocuments(documents, { tagIds: [tag] }) : documents).map(enPiece)
        return { mode: m, pieces, total: pieces.length }
      })
    }
    appel
      .then((lu) => { setMode(lu.mode); setResults(lu.pieces); setTotal(lu.total) })
      .catch(() => { setError('La recherche a échoué. Réessayez.'); setResults([]) })
      .finally(() => setLoading(false))
  }

  const runSearch = (e) => {
    e?.preventDefault?.()
    if (!active) return
    runSearchWith({ query, tagId, semantic })
  }

  const reset = () => {
    setQuery(''); setTagId(''); setSemantic(false)
    setResults([]); setSearched(false); setMode(null); setError(null)
  }

  // ZGED8 — applique les critères d'une vue enregistrée puis relance la recherche.
  const applyVue = (vue) => {
    const c = vue.criteres || {}
    setQuery(c.query || '')
    setTagId(c.tagId || '')
    setSemantic(!!c.semantic)
    // ADOC33 — relance AVEC les critères de la vue (pas les états périmés).
    runSearchWith({
      query: c.query || '', tagId: c.tagId || '', semantic: !!c.semantic,
    })
  }

  const saveVue = async (e) => {
    e.preventDefault()
    if (!vueNom.trim() || savingVue) return
    setSavingVue(true)
    try {
      await gedApi.createVue({
        nom: vueNom.trim(),
        criteres: { query, tagId: tagId || null, semantic },
        partagee: vuePartagee,
      })
      toast.success('Vue enregistrée.')
      setSaveVueOpen(false)
      setVueNom('')
      setVuePartagee(false)
      loadVues()
    } catch {
      toast.error('Enregistrement impossible.')
    } finally {
      setSavingVue(false)
    }
  }

  const removeVue = async (id) => {
    try {
      await gedApi.deleteVue(id)
      toast.success('Vue supprimée.')
      loadVues()
    } catch {
      toast.error('Suppression impossible (vue d’un autre utilisateur ?).')
    }
  }

  return (
    <Card>
      <CardContent className="p-3">
        <form onSubmit={runSearch} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Recherche plein-texte
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder={ocrActif ? 'Nom, description, texte OCR…' : 'Nom, description, métadonnées…'}
                className="pl-8"
                aria-label="Recherche plein-texte" />
            </div>
          </div>
          <div className="w-[180px]">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Tag
            </label>
            <Select value={tagId ? String(tagId) : ''}
              onValueChange={(v) => setTagId(v === '__all__' ? '' : Number(v))}>
              <SelectTrigger aria-label="Filtrer par tag">
                <SelectValue placeholder="Tous les tags" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Tous les tags</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.chemin || t.nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" checked={semantic}
              onChange={(e) => setSemantic(e.target.checked)} />
            Sémantique
          </label>
          <Button type="submit" disabled={!active || loading}>
            <Search className="size-4" aria-hidden="true" /> Rechercher
          </Button>
          {/* ZGED8 — enregistre la recherche/le filtre courant en vue réutilisable. */}
          {active && (
            <Button type="button" variant="outline" onClick={() => setSaveVueOpen((v) => !v)}>
              <BookmarkPlus className="size-4" aria-hidden="true" /> Enregistrer
            </Button>
          )}
          {searched && (
            <Button type="button" variant="ghost" onClick={reset}>
              <X className="size-4" aria-hidden="true" /> Effacer
            </Button>
          )}
        </form>

        {saveVueOpen && (
          <form onSubmit={saveVue} className="mt-2 flex flex-wrap items-end gap-2 rounded-md border border-border p-2">
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="ged-vue-nom">
                Nom de la vue
              </label>
              <Input id="ged-vue-nom" value={vueNom} onChange={(e) => setVueNom(e.target.value)}
                placeholder="Ex. Factures impayées" autoFocus />
            </div>
            <label className="flex items-center gap-1.5 pb-2 text-sm">
              <Checkbox checked={vuePartagee} onCheckedChange={setVuePartagee} />
              Partagée (toute la société)
            </label>
            <Button type="submit" disabled={!vueNom.trim() || savingVue}>
              {savingVue && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Enregistrer
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSaveVueOpen(false)}>Annuler</Button>
          </form>
        )}

        {/* ZGED7/8/13 — favoris, récents et vues enregistrées (personnels/partagés). */}
        {(favoris?.documents?.length > 0 || recents?.consultes?.length > 0 || vues.length > 0) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-3" data-testid="ged-favoris-recents-vues">
            {favoris?.documents?.length > 0 && (
              <div>
                <p className="mb-1 flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Star className="size-3.5" aria-hidden="true" /> Favoris
                </p>
                <ul className="flex flex-col gap-1">
                  {favoris.documents.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="text-left text-sm hover:underline"
                        onClick={() => onOpenDocument?.(d)}>
                        {d.nom}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {recents?.consultes?.length > 0 && (
              <div>
                <p className="mb-1 flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden="true" /> Récemment consultés
                </p>
                <ul className="flex flex-col gap-1">
                  {recents.consultes.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="text-left text-sm hover:underline"
                        onClick={() => onOpenDocument?.(d)}>
                        {d.nom}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {vues.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Vues enregistrées
                </p>
                <ul className="flex flex-col gap-1">
                  {vues.map((v) => (
                    <li key={v.id} className="flex items-center gap-1.5">
                      <button type="button" className="text-left text-sm hover:underline"
                        onClick={() => applyVue(v)}>
                        {v.nom}
                      </button>
                      {v.partagee && <Badge tone="info">partagée</Badge>}
                      <Button size="sm" variant="ghost" aria-label={`Supprimer la vue ${v.nom}`}
                        onClick={() => removeVue(v.id)}>
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {error ? (
          <p className="mt-3 text-sm text-destructive">{error}</p>
        ) : loading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Recherche en cours…
          </div>
        ) : searched ? (
          results.length === 0 ? (
            <EmptyState icon={Inbox}
              title="Aucun résultat"
              description="Aucun document ne correspond à ces critères." />
          ) : (
            <div className="mt-3">
              <div className="mb-2 flex items-center gap-2">
                <Badge tone="neutral">
                  {total} résultat{total > 1 ? 's' : ''}
                </Badge>
                {total > results.length && (
                  <span className="text-sm text-muted-foreground">Les {results.length} plus récents sont affichés : précisez votre recherche.</span>
                )}
                {mode === 'semantique' && (
                  <Badge tone="info">Recherche sémantique</Badge>
                )}
                {mode === 'plein-texte' && semantic && (
                  <Badge tone="neutral">Plein-texte (sémantique indisponible)</Badge>
                )}
              </div>
              <ResultatsRecherche pieces={results} onOpenDocument={onOpenDocument} />
            </div>
          )
        ) : null}
      </CardContent>
    </Card>
  )
}
