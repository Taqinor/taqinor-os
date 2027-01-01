// L5 lot 7 (F7, D15) — « Paquet comptable » : le mois choisi, ses pièces, les
// deux rapprochements et un seul fichier à remettre au comptable. L'écran ne
// calcule aucun montant : tout vient de l'aperçu du serveur.
import { useMemo, useState } from 'react'
import reportingApi from '../../api/reportingApi'
import { useChargementRapport } from './useChargementRapport'
import { Table } from './Table'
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

const COLONNES = [
  {
    key: 'titre',
    header: 'Pièce',
    cell: (p) => (
      <>
        <span className="font-medium">{p.titre}</span>
        <span className="block break-all text-xs text-muted-foreground">{p.fichier}</span>
        <span className="block text-xs text-muted-foreground">{p.note}</span>
      </>
    ),
  },
  { key: 'lignes', header: 'Lignes', align: 'right' },
  {
    key: 'ttc',
    header: 'Total',
    align: 'right',
    cell: (p) => (
      <>
        <span className="whitespace-nowrap">{formatMAD(p.ttc)} TTC</span>
        {p.ht != null && (
          <span className="block text-xs text-muted-foreground">
            {`HT ${formatMAD(p.ht)} · TVA ${formatMAD(p.tva)}`}
          </span>
        )}
      </>
    ),
  },
  { key: 'controle', header: 'Contrôle', cell: (p) => <Controle controle={p.controle} /> },
]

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
      <Card className="mb-3 border-warning p-4">
        <p className="text-sm font-semibold text-foreground">{donnees.regime_tva}</p>
      </Card>
      <Bloc titre="Paquet du mois pour le comptable">
        <div className="mb-3"><Preparer key={mois} mois={mois} fichier={donnees.fichier} /></div>
        <Table columns={COLONNES} rows={pieces} getRowKey={(p) => p.cle} caption="Pièces du paquet" />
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
