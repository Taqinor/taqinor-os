/**
 * GED26 — Corbeille documentaire (soft-delete réversible).
 *
 * Liste les documents mis en corbeille (récupérables), avec restauration
 * (annule le soft-delete) et purge définitive (effacement RÉEL, confirmé). Les
 * gardes légales (archivage GED23 / legal hold GED24) sont appliquées côté
 * serveur : un refus 403 est surfacé en toast propre, jamais un écran cassé.
 */
import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogFooter, toast,
} from '../../../ui'
import NomDeFichier from '../../../ui/NomDeFichier'
import { formatDateTime } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { errMessage, toutesLesPages } from './shared.js'
import { useDroitGed } from '../droits'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { toastSiMuet } from '../listesGed'
import ContenuFenetre from '../ContenuFenetre'

function unpage(data) {
  if (Array.isArray(data)) return data
  return data?.results ?? []
}

function Gestes({ onRestaurer, onPurger }) {
  return (
    <span className="flex flex-wrap justify-end gap-2">
      {onRestaurer && (
        <Button size="sm" variant="outline" onClick={onRestaurer}><RotateCcw aria-hidden="true" /> Restaurer</Button>
      )}
      {onPurger && (
        <Button size="sm" variant="ghost" className="text-destructive" onClick={onPurger}>
          <Trash2 aria-hidden="true" /> Supprimer définitivement
        </Button>
      )}
    </span>
  )
}

export default function CorbeillePage() {
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [purge, setPurge] = useState(null) // document à purger (confirmation)
  // ADRG85 — purge / legal holds : `ged_gouvernance` (repli hérité : palier sans rôle fin).
  const peutGouverner = useDroitGed('ged_gouvernance')
  // DT-06 — la page est ouverte à tous ; restaurer suit le droit de sa route.
  const peutRestaurer = useDroitGed('ged_gerer')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      // ADOC31 — toutes les pages, jamais la seule première.
      const res = await toutesLesPages(gedApi.getCorbeille)
      setDocs(unpage(res.data))
    } catch (err) {
      setError(errMessage(err, 'Impossible de charger la corbeille.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement au montage (D-ENF22)
    load()
  }, [])

  const columns = useMemo(() => [
    { id: 'nom', header: 'Document', accessor: (r) => r.nom, cell: (v) => <NomDeFichier nom={v} /> },
    { id: 'folder', header: 'Dossier', accessor: (r) => r.folder_nom || '—', width: 160 },
    { id: 'supprime_par', header: 'Supprimé par', accessor: (r) => r.supprime_par_nom || '—', width: 150 },
    {
      id: 'supprime_le', header: 'Supprimé le', width: 160,
      accessor: (r) => r.supprime_le,
      cell: (v) => formatDateTime(v),
    },
  ], [])

  const restaurer = async (r) => {
    try {
      await gedApi.restaurerCorbeille(r.id)
      toast.success('Document restauré.')
      load()
    } catch (err) { toastSiMuet(err) }
  }

  const confirmerPurge = async () => {
    if (!purge) return
    try {
      await gedApi.purgerDocument(purge.id)
      toast.success('Document supprimé définitivement.')
      setPurge(null)
      load()
    } catch (err) { toastSiMuet(err); setPurge(null) }
  }

  const gestes = {
    id: 'gestes', header: '', accessor: () => '', sortable: false, width: 340,
    cell: (_, r) => (
      <Gestes onRestaurer={peutRestaurer && (() => restaurer(r))} onPurger={peutGouverner && (() => setPurge(r))} />
    ),
  }

  return (
    <>
      <ListShell
        className={CARTES_AU_DOIGT}
        title="Corbeille"
        subtitle={peutGouverner
          ? 'Documents supprimés : restaurez-les ou supprimez-les définitivement.'
          : 'Documents supprimés. Un document restauré revient dans son dossier.'}
        columns={peutRestaurer || peutGouverner ? [...columns, gestes] : columns}
        rows={docs}
        loading={loading}
        error={error}
        searchable
        exportName="corbeille-ged"
        emptyTitle="Corbeille vide"
        emptyDescription="Aucun document supprimé pour le moment."
      />
      {purge && (
        <Dialog open onOpenChange={(o) => !o && setPurge(null)}>
          <ContenuFenetre>
            <DialogHeader>
              <DialogTitle>Supprimer définitivement ?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              Le document <strong>{purge.nom}</strong> sera effacé de manière
              irréversible. Cette action ne peut pas être annulée.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPurge(null)}>Annuler</Button>
              <Button variant="destructive" onClick={confirmerPurge}>
                Supprimer définitivement
              </Button>
            </DialogFooter>
          </ContenuFenetre>
        </Dialog>
      )}
    </>
  )
}
