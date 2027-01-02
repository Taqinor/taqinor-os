// L5 lot 7 (F7, D15) — « Paquet comptable » : le mois choisi, ses pièces, les
// un rapprochement et un seul fichier à remettre au comptable. L'écran ne
// calcule aucun montant : tout vient de l'aperçu du serveur.
import { useMemo, useState } from 'react'
import reportingApi from '../../api/reportingApi'
import { useChargementRapport } from './useChargementRapport'
import { Badge, Button, Card, Skeleton, Spinner } from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import { Bloc, Erreur } from '../../features/reporting/matin/Etats'
import { MOIS } from '../../features/reporting/matin/format'
import { formatDate, formatMAD } from '../../lib/format'
import { downloadBlobInGesture } from '../../utils/downloadBlob'

const SANS_DROIT = "Votre rôle n'a pas le droit d'exporter. Demandez-le au directeur."
const EXPORT_RATE = "L'export n'a pas pu être fait. Réessayez."
const MOIS_VIDE = "Aucune facture émise ni aucun paiement reçu sur ce mois : il n'y a pas de paquet à préparer."

const nomMois = (cle) => MOIS[Number(cle.slice(5, 7)) - 1]
const deMois = (cle) => (/^[ao]/.test(nomMois(cle)) ? `d’${nomMois(cle)}` : `de ${nomMois(cle)}`)

// Les douze derniers mois, le mois en cours compris (et dit « non clos »).
function moisProposes(maintenant = new Date()) {
  return Array.from({ length: 13 }, (_, i) => {
    const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - i, 1)
    const cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const libelle = `${nomMois(cle)} ${d.getFullYear()}${i ? '' : ' (mois non clos)'}`
    return { cle, libelle: libelle[0].toUpperCase() + libelle.slice(1) }
  })
}

// Un 403 n'est pas une panne : il se dit, sur le bouton grisé.
const chargerApercu = (params) => reportingApi.paquetComptable(params).catch((e) => {
  if (e?.response?.status !== 403) throw e
  const detail = String(e.response.data?.detail || '')
  // Seule la phrase de portée est reprise : les autres refus citent un code.
  return { data: { refus: detail.startsWith('Ce paquet') ? detail : SANS_DROIT } }
})

function Controle({ controle }) {
  return (
    <>
      <Badge tone={controle.conforme ? 'success' : 'warning'}>
        {controle.conforme ? 'Vérifié' : 'À vérifier'}
      </Badge>
      <span className="mt-1 block text-xs text-muted-foreground">{controle.phrase}</span>
    </>
  )
}

// Au téléphone : une pièce sous l'autre, contrôle compris (une colonne hors
// écran cacherait « À vérifier »). Au bureau : quatre colonnes.
function Piece({ p }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-3 text-sm md:grid-cols-[minmax(0,5fr)_5rem_minmax(0,3fr)_minmax(0,4fr)]">
      <div className="min-w-0 max-md:col-span-2">
        <h3 className="font-medium text-foreground">{p.titre}</h3>
        <p className="break-all text-xs text-muted-foreground">{p.fichier}</p>
        <p className="text-xs text-muted-foreground">{p.note}</p>
      </div>
      <p className="num text-muted-foreground md:text-right">
        {`${p.lignes} ${p.cle === 'factures_pdf' ? 'PDF' : `ligne${p.lignes > 1 ? 's' : ''}`}`}
      </p>
      <div className="num text-right text-foreground">
        <p className="whitespace-nowrap">{formatMAD(p.ttc)} TTC</p>
        {p.ht != null && (
          <p className="text-xs text-muted-foreground">
            <span className="whitespace-nowrap">{`HT ${formatMAD(p.ht)}`}</span>{' · '}
            <span className="whitespace-nowrap">{`TVA ${formatMAD(p.tva)}`}</span>
          </p>
        )}
      </div>
      <div className="min-w-0 max-md:col-span-2"><Controle controle={p.controle} /></div>
    </li>
  )
}

function Rapprochement({ r }) {
  return (
    <Bloc titre={r.titre}>
      <p className={`text-sm font-medium ${r.conforme ? 'text-foreground' : 'text-destructive'}`}>
        {r.phrase}
      </p>
      <p className="text-xs text-muted-foreground">
        {`${r.libelle_a}, TTC : ${formatMAD(r.montant_a)} · ${r.libelle_b}, TTC : ${formatMAD(r.montant_b)}`}
      </p>
    </Bloc>
  )
}

function Preparer({ mois, fichier, raison }) {
  const [occupe, setOccupe] = useState(false)
  const [rate, setRate] = useState(false)
  const preparer = async () => {
    // Avant tout `await` : le geste (iOS) reste ouvert.
    const attente = downloadBlobInGesture()
    setRate(false)
    setOccupe(true)
    try {
      const reponse = await reportingApi.paquetComptableFichier({ mois })
      attente.deliver(reponse.data, fichier)
    } catch {
      attente.win?.close()
      setRate(true)
    } finally {
      setOccupe(false)
    }
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" onClick={preparer} disabled={Boolean(raison) || occupe}>
        {occupe && <Spinner />} {`Préparer le paquet ${deMois(mois)}`}
      </Button>
      {raison && <p className="text-sm text-muted-foreground">{raison}</p>}
      {!raison && <p className="break-all text-xs text-muted-foreground">Fichier : {fichier}</p>}
      {rate && <p role="alert" className="text-sm text-destructive">{EXPORT_RATE}</p>}
    </div>
  )
}

function Paquet({ donnees }) {
  const { mois, du, au, clos, vide, pieces, rapprochements, factures_sans_pdf: sansPdf } = donnees
  const periode = `Du ${formatDate(du)} au ${formatDate(au)}, ${clos ? 'mois clos' : 'mois non clos'}`
  if (vide) {
    return (
      <Card className="p-4">
        <p className="text-sm text-foreground">Rien ce mois.</p>
        <p className="text-sm text-muted-foreground">{MOIS_VIDE}</p>
      </Card>
    )
  }
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">{periode}</p>
      <div className="mb-3"><Controle controle={donnees.statut} /></div>
      <Card className="mb-3 border-warning p-4">
        <p className="text-sm font-semibold text-foreground">{donnees.regime_tva}</p>
      </Card>
      <Bloc titre="Paquet du mois pour le comptable">
        <div className="mb-3"><Preparer key={mois} mois={mois} fichier={donnees.fichier} /></div>
        <ul aria-label="Pièces du paquet" className="divide-y divide-border border-t border-border">
          {pieces.map((p) => <Piece key={p.cle} p={p} />)}
        </ul>
      </Bloc>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {rapprochements.map((r) => <Rapprochement key={r.cle} r={r} />)}
      </div>
      {sansPdf.length > 0 && (
        <Bloc titre="Factures sans PDF" className="mt-3">
          <ul className="space-y-1">
            {sansPdf.map((f) => (
              <li key={f.reference} className="text-sm text-foreground">
                {`${f.reference} (${f.client})`}
                <span className="block text-xs text-muted-foreground">{f.a_faire}</span>
              </li>
            ))}
          </ul>
        </Bloc>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Format à confirmer avec votre comptable.</p>
    </>
  )
}

export default function PaquetComptablePage() {
  const options = useMemo(() => moisProposes(), [])
  // Défaut : le dernier mois clos (comme le serveur).
  const [mois, setMois] = useState(options[1].cle)
  const params = useMemo(() => ({ mois }), [mois])
  const { data, loading, error, recharger } = useChargementRapport(chargerApercu, params)
  return (
    <div className="ui-root page">
      <PageHeader title="Paquet comptable" actions={(
        <select aria-label="Mois" value={mois} onChange={(e) => setMois(e.target.value)}
          className="min-h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
          {options.map((o) => <option key={o.cle} value={o.cle}>{o.libelle}</option>)}
        </select>
      )} />
      {loading && (
        <div role="status" aria-label="Chargement du paquet">
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
      )}
      {error && <Erreur onReessayer={recharger} />}
      {data?.refus && (
        <Card className="p-4"><Preparer mois={mois} fichier="" raison={data.refus} /></Card>
      )}
      {data && !data.refus && <Paquet donnees={data} />}
    </div>
  )
}
