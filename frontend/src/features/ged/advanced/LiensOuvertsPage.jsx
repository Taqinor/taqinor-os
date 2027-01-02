/**
 * DT-04 — « Liens ouverts » : tout ce qu'une personne sans compte peut ouvrir
 * (partages, GED20) ou envoyer (dépôts, XGED7) aujourd'hui, et de quoi le couper.
 *
 * Un lien coupé, échu ou épuisé n'est plus ouvert : il sort de la liste. Le
 * serveur ne rend l'adresse (jeton) qu'au créateur et à la direction : sans
 * jeton, pas de bouton « Copier ».
 */
import { useMemo, useState } from 'react'
import { CalendarClock, Copy, Inbox, Share2, X } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import { Badge, Button, Segmented } from '../../../ui'
import { toast, useConfirmDialog } from '../../../ui/confirm'
import { formatDate } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { toutesLesPages, useChargementGed } from './shared.js'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { avecLesAutres, libelleOuvertures } from '../libellesDetails'
import { toastSiMuet } from '../listesGed'
import { usePeutCouperUnLien, usePeutEnvoyerUnLien } from '../droits'
import { copierAdresse } from '../dureeLien'
import { FenetreDateDeFin } from '../LienPublic'

const JOUR_MS = 86400000
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

function depuisPartage(p) {
  return {
    id: `partage-${p.id}`, cle: p.id, type: 'partage', titre: [p.document_nom || 'Document', avecLesAutres(p)].filter(Boolean).join(' '),
    nature: "Partage d'un fichier", auteur: p.created_by_nom, auteurId: p.created_by, fin: p.expires_at, creeLe: p.created_at,
    passe: libelleOuvertures(p),
    adresse: p.token ? `/ged/partage/${p.token}` : null,
  }
}

function depuisDepot(d) {
  return {
    id: `depot-${d.id}`, cle: d.id, type: 'depot', titre: `Dossier « ${d.folder_nom || '—'} »`,
    nature: 'Dépôt de fichiers', auteur: d.created_by_nom, auteurId: d.created_by, fin: d.expires_at, creeLe: d.created_at,
    passe: d.depots_effectues
      ? `${pluriel(d.depots_effectues, 'fichier')} ${d.depots_effectues > 1 ? 'reçus' : 'reçu'}`
      : 'Aucun fichier reçu',
    adresse: d.token ? `/ged/depot/${d.token}` : null,
  }
}

/* « dans 6 jours » seulement quand la fin approche ; une date lointaine suffit. */
function bientot(fin) {
  const jours = Math.ceil((new Date(fin).getTime() - Date.now()) / JOUR_MS)
  if (jours > 7) return null
  return jours <= 1 ? "moins d'un jour" : `dans ${jours} jours`
}

function Fin({ fin }) {
  if (!fin) return <Badge tone="warning">Sans date de fin</Badge>
  const proche = bientot(fin)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {formatDate(fin)}{proche && <Badge tone="warning">{proche}</Badge>}
    </span>
  )
}

function Ouvert({ lien }) {
  const Icone = lien.type === 'depot' ? Inbox : Share2
  return (
    <span className="flex items-start gap-2">
      <Icone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block break-words font-medium">{lien.titre}</span>
        <span className="block text-xs text-muted-foreground">{lien.nature}</span>
      </span>
    </span>
  )
}

function Gestes({ lien, onCopier, onCouper, onDate, peutCouper }) {
  return (
    <span className="flex flex-wrap justify-end gap-2">
      {lien.adresse && (
        <Button size="sm" variant="outline" aria-label={`Copier le lien : ${lien.titre}`} onClick={() => onCopier(lien)}>
          <Copy className="size-4" aria-hidden="true" /> Copier
        </Button>
      )}
      {onDate && (
        <Button size="sm" variant="outline" aria-label={`${lien.fin ? 'Changer la date' : 'Donner une date'} de fin : ${lien.titre}`} onClick={() => onDate(lien)}>
          <CalendarClock className="size-4" aria-hidden="true" /> {lien.fin ? 'Changer la date' : 'Donner une date'}
        </Button>
      )}
      {peutCouper(lien.auteurId) && (
        <Button size="sm" variant="outline" aria-label={`Couper le lien : ${lien.titre}`} onClick={() => onCouper(lien)}>
          <X className="size-4" aria-hidden="true" /> Couper
        </Button>
      )}
    </span>
  )
}

async function copier(lien) {
  const url = `${window.location.origin}${lien.adresse}`
  if (await copierAdresse(url)) toast.success('Lien copié.')
  // Presse-papiers refusé par le navigateur : l'adresse se lit et se copie à la main.
  else toast.message(`Copie impossible ici. Adresse : ${url}`)
}

function colonnes(peutCouper, onCouper, onDate) {
  return [
    { id: 'titre', header: 'Ce qui est ouvert', accessor: (l) => l.titre, cell: (_, l) => <Ouvert lien={l} /> },
    { id: 'auteur', header: 'Créé par', accessor: (l) => l.auteur || '—', width: 140 },
    { id: 'passe', header: "Ce qui s'est passé", accessor: (l) => l.passe, width: 170 },
    { id: 'fin', header: 'Se termine le', accessor: (l) => l.fin || '', width: 200, cell: (_, l) => <Fin fin={l.fin} /> },
    {
      id: 'gestes', header: '', accessor: () => '', sortable: false, width: 330,
      cell: (_, l) => <Gestes lien={l} onCopier={copier} onCouper={onCouper} onDate={onDate} peutCouper={peutCouper} />,
    },
  ]
}

export default function LiensOuvertsPage() {
  const [liens, setLiens] = useState([])
  const [filtre, setFiltre] = useState('tous')
  const [aDater, setADater] = useState(null)
  const peutCouper = usePeutCouperUnLien()
  const peutDater = usePeutEnvoyerUnLien()
  const { confirm } = useConfirmDialog()

  const { loading, error, load } = useChargementGed(async () => {
    const [partages, depots] = await Promise.all([
      toutesLesPages(gedApi.getPartages, { actif: 1 }), toutesLesPages(gedApi.getDepotsPublics)])
    const ouverts = (res) => res.data.filter((l) => l.is_accessible)
    setLiens([...ouverts(partages).map(depuisPartage), ...ouverts(depots).map(depuisDepot)]
      .sort((a, b) => String(b.creeLe ?? '').localeCompare(String(a.creeLe ?? ''))))
  }, 'Impossible de charger les liens ouverts.')

  const compte = (type) => liens.filter((l) => l.type === type).length
  const visibles = useMemo(
    () => (filtre === 'tous' ? liens : liens.filter((l) => l.type === filtre)), [liens, filtre])

  const couper = async (lien) => {
    const ok = await confirm({
      title: 'Couper ce lien ?',
      description: `${lien.nature}, ${lien.titre} : la personne qui a l'adresse verra que le lien n'est plus valable.`,
      confirmLabel: 'Couper le lien',
      destructive: true,
    })
    if (!ok) return
    try {
      await (lien.type === 'depot' ? gedApi.revoquerDepotPublic(lien.cle) : gedApi.revoquerPartage(lien.cle))
      toast.success('Lien coupé.')
      await load()
    } catch (err) { toastSiMuet(err, 'Le lien n’a pas pu être coupé.') }
  }

  return (
    <ListShell
      className={CARTES_AU_DOIGT}
      title={loading || error ? 'Liens ouverts' : `Liens ouverts · ${liens.length}`}
      subtitle="Tout ce qu'une personne sans compte peut ouvrir ou envoyer aujourd'hui."
      filters={(
        <Segmented aria-label="Type de lien" value={filtre} onChange={setFiltre} options={[
          { value: 'tous', label: `Tous · ${liens.length}` },
          { value: 'partage', label: `Partages · ${compte('partage')}` },
          { value: 'depot', label: `Dépôts de fichiers · ${compte('depot')}` },
        ]} />
      )}
      columns={colonnes(peutCouper, couper, peutDater ? setADater : null)}
      rows={visibles}
      loading={loading}
      error={error}
      onRetry={load}
      emptyTitle="Aucun lien ouvert"
      emptyDescription="Personne ne peut ouvrir ni envoyer de fichier sans compte en ce moment."
    >
      <p className="text-sm text-muted-foreground">
        Vous voyez les liens des fichiers auxquels vous avez accès. L&apos;adresse d&apos;un lien n&apos;est montrée
        qu&apos;à la personne qui l&apos;a créé et à la direction.
      </p>
      {aDater && (
        <FenetreDateDeFin
          titre={`${aDater.nature}, ${aDater.titre}`}
          enregistrer={(fin) => (aDater.type === 'depot'
            ? gedApi.updateDepotPublic(aDater.cle, { expires_at: fin })
            : gedApi.updatePartage(aDater.cle, { expires_at: fin }))}
          onClose={() => setADater(null)}
          onDone={() => { setADater(null); load() }}
        />
      )}
    </ListShell>
  )
}
