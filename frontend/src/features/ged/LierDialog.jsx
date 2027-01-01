/* DT-14 — « Lier à une fiche » depuis le document : la fiche se cherche par son
   nom (recherche globale, donc selon les droits), jamais par un numéro interne. */
import { useState } from 'react'
import { Link2 } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { useEntitySearch } from '../../lib/search/entityRoutes'
import {
  Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
  Input, toast,
} from '../../ui'
import { toastSiMuet } from './listesGed'

// Type rendu par la recherche → fiche qui accepte un document.
const FICHES = {
  lead: 'crm.lead', client: 'crm.client', devis: 'ventes.devis',
  facture: 'facturation.facture', chantier: 'installations.installation',
  ticket: 'sav.ticket',
}

function Etat({ terme, loading, failed, vide }) {
  if (terme.length < 2) return <p className="text-sm text-muted-foreground">Tapez au moins deux lettres.</p>
  if (failed) return <p role="alert" className="text-sm text-destructive">La recherche a échoué. Changez un mot pour relancer.</p>
  if (loading) return <p role="status" className="text-sm text-muted-foreground">Recherche…</p>
  return vide ? <p role="status" className="text-sm text-muted-foreground">Aucune fiche trouvée pour « {terme} ».</p> : null
}

export default function LierDialog({ document: doc, onClose }) {
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const terme = texte.trim()
  const { groups, loading, failed } = useEntitySearch(terme)
  const fiches = groups.filter((g) => FICHES[g.type] && g.results.length)

  const lier = async (type, fiche) => {
    setEnvoi(true)
    try {
      await gedApi.createLien({ document: doc.id, model: FICHES[type], id: fiche.id })
      toast.success(`« ${doc.nom} » est lié à ${fiche.label}.`)
      onClose()
    } catch (err) {
      toastSiMuet(err, 'Le document n’a pas pu être lié.')
      setEnvoi(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>Lier « {doc.nom} » à une fiche</DialogTitle>
          <DialogDescription>Lead, client, devis, facture, chantier ou ticket. Le document reste à sa place.</DialogDescription>
        </DialogHeader>
        <Input autoFocus aria-label="Nom de la fiche" placeholder="Nom du client, référence du devis…"
          value={texte} onChange={(e) => setTexte(e.target.value)} />
        <Etat terme={terme} loading={loading} failed={failed} vide={fiches.length === 0} />
        {fiches.map((g) => (
          <section key={g.type} aria-label={g.label}>
            <h3 className="text-xs font-medium text-muted-foreground">{g.label}</h3>
            <ul className="grid">
              {g.results.map((f) => (
                <li key={f.id}>
                  <Button variant="ghost" className="h-auto w-full justify-start py-2 text-left" disabled={envoi}
                    onClick={() => lier(g.type, f)}>
                    <Link2 aria-hidden="true" />
                    <span className="min-w-0 whitespace-normal">
                      {f.label}{f.sublabel ? <span className="text-muted-foreground"> · {f.sublabel}</span> : null}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  )
}
