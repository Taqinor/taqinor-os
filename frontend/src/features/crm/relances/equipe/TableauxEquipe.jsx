// Les trois tableaux du cockpit d'équipe (objectifs, discipline de suivi, pipeline) et la boîte qui pose un
// objectif. Lit la réponse de `GET /crm/cockpit-equipe/` telle quelle ; écrit par `crm/objectifs/`.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import crmApi from '../../../../api/crmApi'
import { useConfirmDialog } from '../../../../ui/confirm'
import {
  Badge, Button, Input, Label,
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '../../../../ui'
import { apiErrorMessage } from '../../../../lib/apiError'
import { formatMAD, formatNumber } from '../../../../lib/format'
import { cn } from '../../../../lib/cn'
import { assezDeCas } from '../../../../pages/crm/controleSuiviTexte'
import Piece from '../coque/Piece'
import useBordsDefilement from '../useBordsDefilement'

const nombre = (v) => formatNumber(v, { decimals: Number.isInteger(v) ? 0 : 1 })

function classesPct(pct) {
  if (pct >= 100) return { barre: 'bg-success', texte: 'text-success-text' }
  if (pct >= 70) return { barre: 'bg-warning', texte: 'text-warning-text' }
  return { barre: 'bg-destructive', texte: 'text-destructive' }
}

function valeurMetrique(cle, v) {
  if (v === null || v === undefined) return '—'
  return cle === 'ca_signe' ? formatMAD(v, { decimals: 0 }) : nombre(v)
}

function CelluleObjectif({ cle, cell, onClick, ligneEquipe }) {
  const aCible = cell && cell.cible !== null && cell.cible !== undefined
  const pct = aCible && cell.pct !== null && cell.pct !== undefined ? cell.pct : 0
  const c = classesPct(pct)
  const contenu = (
    <>
      <div className="text-sm tabular-nums">
        <span className="font-medium text-foreground">{valeurMetrique(cle, cell?.realise)}</span>
        <span className="text-muted-foreground"> / {aCible ? valeurMetrique(cle, cell.cible) : '—'}</span>
      </div>
      {aCible ? (
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted" role="progressbar"
               aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${c.barre}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
          </div>
          <span className={`text-xs font-medium tabular-nums ${c.texte}`}>
            {formatNumber(pct, { decimals: 0 })} %
          </span>
        </div>
      ) : (
        !ligneEquipe && <div className="mt-1 text-xs text-muted-foreground">Fixer un objectif</div>
      )}
    </>
  )
  if (ligneEquipe) return <div>{contenu}</div>
  return (
    <button type="button" onClick={onClick}
            className="rounded px-1 py-0.5 text-left hover:bg-muted focus-visible:outline focus-visible:outline-2">
      {contenu}
    </button>
  )
}

function DialogueObjectif({ cible: ctx, periode, onFermer, onEnregistre }) {
  const [valeur, setValeur] = useState(
    ctx.cell.cible !== null && ctx.cell.cible !== undefined ? String(ctx.cell.cible) : '')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const { confirmDelete } = useConfirmDialog()

  const sauver = async (e) => {
    e.preventDefault()
    const n = Number(String(valeur).replace(',', '.').replace(/\s/g, ''))
    if (valeur.trim() === '' || !Number.isFinite(n) || n < 0) {
      setErreur('Saisissez un nombre positif.')
      return
    }
    setEnvoi(true)
    const cible = n.toFixed(2)
    try {
      if (ctx.cell.objectif_id) {
        await crmApi.saveObjectif(ctx.cell.objectif_id, { cible })
      } else {
        const data = {
          owner: ctx.membre.id, metric: ctx.metrique.cle, period_type: periode.type,
          period_year: periode.annee, cible,
        }
        if (periode.type === 'month') data.period_month = periode.mois
        if (periode.type === 'quarter') data.period_quarter = periode.trimestre
        await crmApi.saveObjectif(null, data)
      }
      onEnregistre()
    } catch (err) {
      setErreur(apiErrorMessage(err, 'L’enregistrement de l’objectif a échoué.'))
      setEnvoi(false)
    }
  }

  const effacer = async () => {
    // AERR118 — la confirmation NOMME l'indicateur, le membre et la période.
    const ok = await confirmDelete({
      title: `Effacer l’objectif ${ctx.metrique.libelle} de ${ctx.membre.nom} (${periode.libelle}) ?`,
      confirmLabel: 'Effacer',
      cancelLabel: 'Annuler',
    })
    if (!ok) return
    setEnvoi(true)
    try {
      await crmApi.deleteObjectif(ctx.cell.objectif_id)
      onEnregistre()
    } catch (err) {
      setErreur(apiErrorMessage(err, 'La suppression de l’objectif a échoué.'))
      setEnvoi(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <form onSubmit={sauver} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Objectif — {ctx.membre.nom}</DialogTitle>
            <DialogDescription>{ctx.metrique.libelle} · {periode.libelle}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="cockpit-cible">Cible</Label>
            <Input id="cockpit-cible" inputMode="decimal" step="any" value={valeur}
                   onChange={(e) => setValeur(e.target.value)} autoFocus />
          </div>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <DialogFooter>
            {ctx.cell.objectif_id && (
              <Button type="button" variant="outline" disabled={envoi} onClick={effacer}>Effacer l’objectif</Button>
            )}
            <Button type="button" variant="outline" onClick={onFermer}>Annuler</Button>
            <Button type="submit" disabled={envoi}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// L5S-286 — un tableau plus large que l'écran DIT qu'il défile (fondu à droite) et garde la colonne des
// noms en place : à 390 px on lit toujours à qui est le chiffre.
export function Tableau({ children, className = 'w-full min-w-max text-sm', nom }) {
  const [zone, bords] = useBordsDefilement()
  return (
    <div className="cs-tableau overflow-x-auto" ref={zone} data-suite={bords.suite ? 'oui' : undefined}>
      <table className={className} aria-label={nom}>{children}</table>
    </div>
  )
}

// L5S-286 — une pièce du cockpit : sa marge à elle (le titre ne touche plus le bord), son titre de carte.
function Bloc({ titre, children }) {
  return (
    <Piece as="section" className="cs-bloc cs-bloc--equipe" aria-label={titre}>
      <h2 className="cs-carte__titre">{titre}</h2>
      {children}
    </Piece>
  )
}
const TH = 'px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground whitespace-nowrap'
const TD = 'px-3 py-2 align-top whitespace-nowrap'
// L5S-164 — une colonne de nombres : à droite et à chasse fixe, titre compris.
const CHIFFRE = 'text-right tabular-nums'

// La liste des leads comprend `?owner=<id>` : les leads de CE membre. Le
// responsable de l'équipe (il prend aussi des leads) porte un badge.
function NomMembre({ m }) {
  return (
    <>
      <Link to={`/crm/leads?owner=${m.id}`} className="font-medium text-foreground hover:underline">
        {m.nom}
      </Link>
      {m.est_responsable && <Badge tone="neutral" className="ml-2">Responsable</Badge>}
    </>
  )
}

// L5S-164 — sous 20 premiers contacts mesurés, le compte seul (« 4 sur 7 »), dès que le serveur le sert.
function premierContact(s) {
  const { premier_contact_5min_pct: part, premier_contact_mesures: mesures, premier_contact_sous_objectif: sous } = s
  if (part === null || part === undefined) return { valeur: '—', cas: mesures }
  if (sous !== undefined && !assezDeCas(mesures)) return { valeur: `${sous} sur ${mesures}`, cas: 0 }
  return { valeur: `${formatNumber(part, { decimals: 0 })} %`, cas: mesures }
}

function DisciplineSuivi({ lignes, regle }) {
  return (
    <Bloc titre="Discipline de suivi">
      <Tableau>
        <thead><tr>
          <th className={TH}>Membre</th><th className={cn(TH, CHIFFRE)}>Premier contact &lt; 5 min</th>
          <th className={cn(TH, CHIFFRE)}>Relances en retard</th><th className={cn(TH, CHIFFRE)}>Jamais contactés</th>
          <th className={cn(TH, CHIFFRE)}>En attente d’attribution</th>
        </tr></thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.m ? l.m.id : 'equipe'} className={`border-t border-border ${l.m ? '' : 'border-t-2 font-bold'}`}>
              <td className={TD}>{l.m ? <NomMembre m={l.m} /> : 'Équipe'}</td>
              <td className={cn(TD, CHIFFRE)}>
                {premierContact(l.s).valeur}
                {premierContact(l.s).cas > 0 && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">({l.s.premier_contact_mesures} mesurés)</span>
                )}
              </td>
              <td className={cn(TD, CHIFFRE)}>{l.s.relances_en_retard}</td>
              <td className={cn(TD, CHIFFRE)}>{l.s.leads_non_contactes}</td>
              <td className={cn(TD, CHIFFRE)}>{l.s.leads_en_attente}</td>
            </tr>
          ))}
        </tbody>
      </Tableau>
      {/* R3 — ce que compte « Relances en retard », tel que servi ; absent, rien. */}
      {regle && <p className="mt-2 text-xs text-muted-foreground" data-testid="regle-retards">{regle}</p>}
    </Bloc>
  )
}

export default function TableauxEquipe({ donnees, onEnregistre }) {
  const [cible, setCible] = useState(null)
  const { periode, metriques, membres, equipe_totaux: tot } = donnees
  const lignesSuivi = [...membres.map((m) => ({ m, s: m.suivi })), ...(tot ? [{ s: tot.suivi }] : [])]
  const lignesPipeline = [...membres.map((m) => ({ m, p: m.pipeline })), ...(tot ? [{ p: tot.pipeline }] : [])]

  return (
    <>
      <Bloc titre="Objectifs">
        <Tableau>
          <thead><tr>
            <th className={TH}>Membre</th>
            {metriques.map((mt) => <th key={mt.cle} className={TH}>{mt.libelle}</th>)}
          </tr></thead>
          <tbody>
            {membres.map((m) => (
              <tr key={m.id} className="border-t border-border">
                <td className={TD}>
                  <NomMembre m={m} />
                  {m.fonction && <div className="text-xs text-muted-foreground">{m.fonction}</div>}
                </td>
                {metriques.map((mt) => (
                  <td key={mt.cle} className={TD}>
                    <CelluleObjectif cle={mt.cle} cell={m.objectifs[mt.cle]}
                                     onClick={() => setCible({ membre: m, metrique: mt, cell: m.objectifs[mt.cle] })} />
                  </td>
                ))}
              </tr>
            ))}
            {tot && (
              <tr className="border-t-2 border-border font-bold" data-testid="cockpit-total-objectifs">
                <td className={TD}>Équipe</td>
                {metriques.map((mt) => (
                  <td key={mt.cle} className={TD}>
                    <CelluleObjectif ligneEquipe cle={mt.cle} cell={tot.objectifs[mt.cle]} />
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </Tableau>
      </Bloc>

      <DisciplineSuivi lignes={lignesSuivi} regle={tot?.suivi?.regle_retards} />

      <Bloc titre="Pipeline">
        <Tableau>
          <thead><tr>
            <th className={TH}>Membre</th><th className={cn(TH, CHIFFRE)}>Leads ouverts</th>
            <th className={cn(TH, CHIFFRE)}>Devis ouverts</th><th className={cn(TH, CHIFFRE)}>Valeur des devis ouverts</th>
          </tr></thead>
          <tbody>
            {lignesPipeline.map((l) => (
              <tr key={l.m ? l.m.id : 'equipe'} className={`border-t border-border ${l.m ? '' : 'border-t-2 font-bold'}`}>
                <td className={TD}>{l.m ? <NomMembre m={l.m} /> : 'Équipe'}</td>
                <td className={cn(TD, CHIFFRE)}>{l.p.leads_ouverts}</td>
                <td className={cn(TD, CHIFFRE)}>{l.p.devis_ouverts}</td>
                <td className={cn(TD, CHIFFRE)}>{formatMAD(l.p.valeur_devis_ouverts, { decimals: 0 })}</td>
              </tr>
            ))}
          </tbody>
        </Tableau>
      </Bloc>

      {cible && (
        <DialogueObjectif cible={cible} periode={periode} onFermer={() => setCible(null)}
                          onEnregistre={() => { setCible(null); onEnregistre() }} />
      )}
    </>
  )
}
