// XS-F15 « Ce qui a déjà été fait » et XS-F26 « Supervision » de la fiche
// équipement. Deux lectures séparées : la panne de l'une ne cache pas l'autre.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ChevronRight, CircleHelp, History, Package, RefreshCw, RotateCcw, Ticket, Undo2,
  Wifi, WifiOff,
} from 'lucide-react'
import savApi from '../../api/savApi'
import { ROUTE } from '../../lib/search/entityRoutes'
import { Button, confirmLeaveIfDirty } from '../../ui'
import DossierFabricant from './DossierFabricant'

const LIGNES_VISIBLES = 5
const DELAI_SYNCHRO_MS = 48 * 3600 * 1000

// Le mot accompagne toujours l'icône : le type n'est jamais dit par la couleur.
const TYPES = {
  ticket: { mot: 'Ticket', Icone: Ticket, ticket: true },
  piece_remplacee: { mot: 'Pièce', Icone: Package, ticket: true },
  remplacement: { mot: 'Remplacement', Icone: RefreshCw, ticket: true },
  dossier_fabricant: { mot: 'Retour fabricant', Icone: Undo2, ticket: false },
}
const AUTRE = { mot: 'Autre', Icone: History, ticket: false }

// Libellés du registre `monitoring/providers.py` ; clé inconnue affichée telle quelle.
const FOURNISSEURS = {
  fusionsolar: 'Huawei FusionSolar',
  solaredge: 'SolarEdge',
  sungrow: 'Sungrow (iSolarCloud)',
  solis: 'Solis (SolisCloud)',
}

const jourFR = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')

function instantFR(date) {
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return `${date.toLocaleDateString('fr-FR')} à ${heure}`
}

function phraseSupervision({ etat, fournisseur, derniere_synchro: synchro }, luLe) {
  if (etat === 'eteinte') return { Icone: WifiOff, texte: 'Suivi éteint.' }
  if (etat !== 'reliee') {
    return { Icone: CircleHelp, alerte: true,
      texte: 'À vérifier : aucune supervision enregistrée pour ce chantier.' }
  }
  const nom = FOURNISSEURS[fournisseur] ?? fournisseur
  if (!synchro) {
    return { Icone: AlertTriangle, alerte: true,
      texte: `Reliée à ${nom}, aucune synchronisation enregistrée.` }
  }
  const date = new Date(synchro)
  const debut = `Reliée à ${nom}, dernière synchronisation le ${instantFR(date)}`
  return luLe - date.getTime() > DELAI_SYNCHRO_MS
    ? { Icone: AlertTriangle, alerte: true, texte: `${debut}, il y a plus de 48 heures.` }
    : { Icone: Wifi, texte: `${debut}.` }
}

/** Lecture relançable : `etat` vaut chargement, ok ou panne. */
function useLecture(lire) {
  const [essai, setEssai] = useState(0)
  const [lu, setLu] = useState({ essai: -1 })
  useEffect(() => {
    let annule = false
    const rendre = (r) => { if (!annule) setLu({ essai, ...r }) }
    Promise.resolve().then(lire).then(
      (donnees) => rendre({ etat: 'ok', donnees, luLe: Date.now() }),
      () => rendre({ etat: 'panne' }),
    )
    return () => { annule = true }
    // `lire` ne change qu'avec l'équipement, et la fiche est alors remontée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [essai])
  const courant = lu.essai === essai ? lu : { etat: 'chargement' }
  return { ...courant, relancer: () => setEssai((n) => n + 1) }
}

function Panne({ texte, relancer }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
      <span>{texte}</span>
      <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11" onClick={relancer}>
        <RotateCcw /> Réessayer
      </Button>
    </div>
  )
}

function Supervision({ equipementId }) {
  const { etat, donnees, luLe, relancer } = useLecture(
    () => savApi.getEquipement(equipementId).then((r) => r.data?.supervision ?? null))
  if (etat === 'panne') return <Panne texte="La supervision n’a pas pu être lue." relancer={relancer} />
  // Fiche sans bloc de supervision : rien à affirmer, la ligne est omise.
  if (etat === 'ok' && !donnees) return null
  const phrase = etat === 'ok' ? phraseSupervision(donnees, luLe) : null
  const Icone = phrase?.Icone ?? Wifi
  return (
    <section aria-label="Supervision"
             className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
      <Icone aria-hidden="true"
             className={`mt-0.5 size-4 shrink-0 ${phrase?.alerte ? 'text-warning' : 'text-muted-foreground'}`} />
      <div className="min-w-0">
        <span className="block text-xs text-muted-foreground">Supervision</span>
        <span className="break-words">{phrase ? phrase.texte : 'Lecture de la supervision…'}</span>
      </div>
    </section>
  )
}

function LigneHistorique({ ligne, dirty }) {
  const navigate = useNavigate()
  const { mot, Icone, ticket } = TYPES[ligne.type] ?? AUTRE
  const vers = ROUTE.ticket(ligne.cible_id)
  // La saisie en cours de la fiche n'est jamais abandonnée sans le demander.
  const ouvrir = (e) => {
    if (!dirty || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    confirmLeaveIfDirty(dirty).then((ok) => ok && navigate(vers))
  }
  const contenu = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icone className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium">{ligne.titre}</span>
        <span className="block break-words text-xs text-muted-foreground">
          <span className="font-semibold">{mot}</span>
          {[jourFR(ligne.date), ligne.reference, ligne.statut].filter(Boolean).map((t, i) => (
            <span key={i}> · <span className="whitespace-nowrap">{t}</span></span>
          ))}
        </span>
      </span>
      {/* Le chevron dit que la ligne s'ouvre. */}
      {ticket && <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </>
  )
  const classes = 'flex min-h-11 items-start gap-3 py-2'
  return (
    <li className="border-b border-border last:border-b-0">
      {ticket
        ? <Link to={vers} onClick={ouvrir} className={`${classes} focus-ring rounded-md hover:bg-accent`}>{contenu}</Link>
        : <div className={classes}>{contenu}</div>}
    </li>
  )
}

const TITRE = 'Ce qui a déjà été fait'

function Historique({ equipementId, dirty }) {
  const [tout, setTout] = useState(false)
  const { etat, donnees, relancer } = useLecture(
    () => savApi.getEquipementHistorique(equipementId).then((r) => {
      if (!Array.isArray(r.data)) throw new Error('historique illisible')
      return r.data
    }))
  return (
    <section aria-labelledby="equipement-historique">
      <h3 id="equipement-historique" className="text-sm font-semibold">{TITRE}</h3>
      {etat === 'chargement' && <p className="py-2 text-sm text-muted-foreground">Chargement de l’historique…</p>}
      {etat === 'panne' && <Panne texte="L’historique n’a pas pu être lu." relancer={relancer} />}
      {etat === 'ok' && donnees.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">Rien n’a encore été fait sur cet appareil.</p>
      )}
      {etat === 'ok' && donnees.length > 0 && (
        <>
          <ol aria-label={TITRE}>
            {(tout ? donnees : donnees.slice(0, LIGNES_VISIBLES)).map((ligne, i) => (
              <LigneHistorique key={`${ligne.type}-${ligne.cible_id}-${i}`} ligne={ligne} dirty={dirty} />
            ))}
          </ol>
          {!tout && donnees.length > LIGNES_VISIBLES && (
            <Button type="button" size="sm" variant="outline" className="w-full max-sm:min-h-11"
                    onClick={() => setTout(true)}>
              Voir tout ({donnees.length})
            </Button>
          )}
        </>
      )}
    </section>
  )
}

export default function EquipementSuivi({ equipementId, dirty = false }) {
  return (
    <div className="flex flex-col gap-4">
      <Supervision equipementId={equipementId} />
      <DossierFabricant equipementId={equipementId} />
      <Historique equipementId={equipementId} dirty={dirty} />
    </div>
  )
}
