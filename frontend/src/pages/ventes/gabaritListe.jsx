import { useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter, Search } from 'lucide-react'
import { Button, Input, Popover, PopoverTrigger, PopoverContent, Tabs, TabsList, TabsTrigger } from '../../ui'

/* Gabarit des listes d'argent (Factures, Encaissements) : onglets soulignés avec
   leur nombre, recherche, bouton « Filtres », en-tête triable (V-B-01). L'état
   vit dans l'adresse : recharger la page garde la vue, la recherche et le tri. */

/** Au téléphone, le titre et le geste principal restent sur une ligne. */
export const ENTETE_UNE_LIGNE = 'app-accent-rail max-md:[&>div:first-child]:flex-nowrap max-md:[&>div:first-child>div:last-child]:flex-nowrap'

/** Lit et écrit l'état d'une liste dans l'adresse ; une valeur vide retire la clé. */
// eslint-disable-next-line react-refresh/only-export-components -- hook co-localisé avec le gabarit qui l'emploie
export function useEtatAdresse() {
  const [params, setParams] = useSearchParams()
  const changer = (valeurs) => setParams((avant) => {
    const suite = new URLSearchParams(avant)
    for (const [cle, valeur] of Object.entries(valeurs)) {
      if (valeur) suite.set(cle, String(valeur))
      else suite.delete(cle)
    }
    return suite
  }, { replace: true })
  return [params, changer]
}

/** Onglets de vue, chacun avec le nombre de lignes qu'il ouvre. */
export function OngletsListe({ vues, valeur, onChange, comptes, libelle }) {
  return (
    <Tabs value={valeur} onValueChange={onChange}>
      <TabsList aria-label={libelle}
        className="flex w-full justify-start gap-1 overflow-x-auto rounded-none border-0 border-b border-border bg-transparent p-0">
        {vues.map((v) => (
          <TabsTrigger key={v.cle} value={v.cle}
            className="min-h-12 shrink-0 gap-2 rounded-none border-b-2 border-transparent px-3 font-semibold data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none md:min-h-11">
            {v.libelle}{' '}
            <span className="min-w-6 rounded-full bg-muted px-2 text-center text-xs leading-5 text-muted-foreground">
              {comptes[v.cle] ?? 0}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export function RechercheListe({ valeur, onChange, invite, className = 'w-full sm:w-72' }) {
  return (
    <div className={className}>
      <Input type="search" className="max-md:h-11" leading={<Search />} placeholder={invite}
        aria-label={invite} value={valeur} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** Bouton « Filtres » : le panneau porte les réglages que les onglets ne disent pas. */
export function BoutonFiltres({ actifs = 0, onEffacer, children }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label={actifs ? `Filtres, ${actifs} en place` : 'Filtres'}>
          <ListFilter aria-hidden="true" />
          <span className="max-md:hidden">Filtres</span>{actifs ? ` (${actifs})` : ''}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-72 gap-3">
        {children}
        {actifs > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={onEffacer}>Effacer les filtres</Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

/** En-tête de colonne triable : un clic trie, le clic suivant inverse. */
export function EnTeteTri({ cle, libelle, tri, onTri, droite = false }) {
  const actif = tri?.cle === cle
  const Icone = !actif ? ArrowUpDown : tri.sens === 'desc' ? ArrowDown : ArrowUp
  return (
    <th scope="col" className={droite ? 'ta-right' : undefined}
      aria-sort={!actif ? 'none' : tri.sens === 'desc' ? 'descending' : 'ascending'}>
      <button type="button" onClick={() => onTri(cle)}
        className={`a-imprimer inline-flex min-h-10 items-center gap-1 font-semibold focus-ring ${actif ? 'text-foreground' : ''}`}>
        {libelle}
        <Icone className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  )
}
