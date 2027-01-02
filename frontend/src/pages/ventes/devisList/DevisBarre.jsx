// Lot 7 (V-F-04, V-F-12, V-E-07, V-E-09) — la barre de la liste : recherche, « Filtres », « Corrigés, pas relus », vieux
// brouillons cachés. Chaque filtre posé se voit et se retire en un clic ; « Tout effacer » les retire tous.
import { Search, SlidersHorizontal, X } from 'lucide-react'
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, Input,
} from '../../../ui/index.js'
import { STATUT_DISPLAY } from './devisListConstants.js'
import { ONGLETS_DEVIS } from './useListeUrlEtat.js'

const NOMS_VUES = { vieux: 'Vieux brouillons', ranges: 'Brouillons rangés' }

function Puce({ libelle, retirer }) {
  return (
    <button type="button" className="devis-puce devis-puce-active" onClick={retirer}
      aria-label={`Retirer le filtre ${libelle}`}>
      {libelle} <X className="size-4" aria-hidden="true" />
    </button>
  )
}

// Lot 8 — un devis est ouvert à côté : les onglets tiennent dans un seul bouton, « Tous (27) ».
function ChoixOnglet({ url: { onglet, ecrire }, nombres }) {
  const nom = ({ cle, libelle }) => (nombres?.[cle] != null ? `${libelle} (${nombres[cle]})` : libelle)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline">{nom(ONGLETS_DEVIS.find((o) => o.cle === onglet))}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={onglet} onValueChange={(cle) => ecrire({ onglet: cle === 'tous' ? null : cle })}>
          {ONGLETS_DEVIS.map((o) => <DropdownMenuRadioItem key={o.cle} value={o.cle}>{nom(o)}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function DevisBarre({
  url, equipeId, compteurs, nombres, nomClient, filtresOuverts, setFiltresOuverts, idFiltres, compacte = false,
}) {
  const { brouillons, statutFilter, client, corriges, showSuperseded, query, setQuery, ecrire } = url
  const puces = [
    client && { cle: 'client', libelle: nomClient ? `Devis de ${nomClient}` : 'Devis d’un client', retirer: () => ecrire({ client: null }) },
    statutFilter !== 'tous' && {
      cle: 'statut', libelle: `Statut : ${STATUT_DISPLAY[statutFilter] ?? statutFilter}`, retirer: () => url.changerStatut('tous'),
    },
    equipeId && { cle: 'equipe', libelle: 'Une équipe', retirer: () => ecrire({ equipe: null }) },
    showSuperseded && { cle: 'remplacees', libelle: 'Versions remplacées affichées', retirer: () => ecrire({ remplacees: null }) },
  ].filter(Boolean)
  // Un seul filtre posé se retire par sa propre pastille : « Tout effacer » sert à partir de deux.
  const plusieurs = puces.length + [corriges, brouillons, query.trim()].filter(Boolean).length > 1
  const vieux = compteurs?.vieux_brouillons ?? 0
  const aRelire = compteurs?.corriges_non_relus
  return (
    <div className={compacte ? 'devis-barre devis-barre-compacte' : 'devis-barre'} role="search" aria-label="Chercher et filtrer les devis">
      <div className="devis-recherche">
        <Search className="devis-recherche-icone" aria-hidden="true" />
        <Input type="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Référence ou client" aria-label="Rechercher un devis" className="devis-recherche-champ" />
      </div>
      {compacte && !brouillons && <ChoixOnglet url={url} nombres={nombres} />}
      <Button type="button" variant="outline" className="devis-bouton-filtres" aria-expanded={filtresOuverts}
        aria-controls={idFiltres} aria-label="Filtres" onClick={() => setFiltresOuverts(o => !o)}>
        <SlidersHorizontal aria-hidden="true" /> <span className="devis-mot-filtres">Filtres</span>
      </Button>
      {brouillons
        ? <Puce libelle={NOMS_VUES[brouillons]} retirer={() => url.voirBrouillons(null)} />
        : (corriges || (aRelire > 0 && !compacte)) && (
          <button type="button" aria-pressed={corriges} onClick={() => ecrire({ corriges: !corriges })}
            className={corriges ? 'devis-puce devis-puce-active' : 'devis-puce'}>
            Corrigés, pas relus {aRelire != null && <span className="devis-nombre">{aRelire}</span>}
            {corriges && <X className="size-4" aria-hidden="true" />}
          </button>
        )}
      {puces.map(({ cle, ...p }) => <Puce key={cle} {...p} />)}
      {plusieurs && (
        <Button type="button" variant="link" size="sm" className="devis-tout-effacer" onClick={url.effacerFiltres}>
          Tout effacer
        </Button>
      )}
      {!compacte && <span className="devis-barre-fin">
        {brouillons === 'vieux' && <span>Pas touchés depuis 30 jours ou plus</span>}
        {brouillons === 'ranges' && <span>Rangés hors de la liste, jamais supprimés</span>}
        {!brouillons && vieux > 0 && !url.qServeur && (
          <>
            <span>{vieux > 1 ? `${vieux} vieux brouillons cachés` : '1 vieux brouillon caché'}</span>
            <Button type="button" variant="link" className="devis-les-voir" onClick={() => url.voirBrouillons('vieux')}>
              {vieux > 1 ? 'Les voir' : 'Le voir'}
            </Button>
          </>
        )}
      </span>}
    </div>
  )
}
