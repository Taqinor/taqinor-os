/* DT-14 — « Lier à une fiche » depuis le document : la fiche se cherche par son
   nom (recherche globale, donc selon les droits), jamais par un numéro interne. */
import { useEffect, useState } from 'react'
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

function Etat({ terme, loading, failed, vide, rien }) {
  if (terme.length < 2) return <p className="text-sm text-muted-foreground">Tapez au moins deux lettres.</p>
  if (failed) return <p role="alert" className="text-sm text-destructive">La recherche a échoué. Changez un mot pour relancer.</p>
  if (loading) return <p role="status" className="text-sm text-muted-foreground">Recherche…</p>
  return vide ? <p role="status" className="text-sm text-muted-foreground">{rien}</p> : null
}

function Choix({ libelle, detail, ...props }) {
  return (
    <Button type="button" variant="ghost" className="h-auto w-full justify-start py-2 text-left" {...props}>
      <Link2 aria-hidden="true" />
      <span className="min-w-0 whitespace-normal">
        {libelle}{detail ? <span className="text-muted-foreground"> · {detail}</span> : null}
      </span>
    </Button>
  )
}

/** Cherche une fiche par son nom ; `onChoisir(modele, fiche)`. `seulement` : un type. */
export function ChoixDeFiche({ onChoisir, occupe, seulement, placeholder = 'Nom du client, référence du devis…' }) {
  const [texte, setTexte] = useState('')
  const terme = texte.trim()
  const { groups, loading, failed } = useEntitySearch(terme)
  const fiches = groups.filter((g) => FICHES[g.type] && g.results.length && (!seulement || g.type === seulement))
  return (
    <>
      <Input autoFocus aria-label="Nom de la fiche" placeholder={placeholder}
        value={texte} onChange={(e) => setTexte(e.target.value)} />
      <Etat terme={terme} loading={loading} failed={failed} vide={fiches.length === 0}
        rien={`Aucune fiche trouvée pour « ${terme} ».`} />
      {fiches.map((g) => (
        <section key={g.type} aria-label={g.label}>
          <h3 className="text-xs font-medium text-muted-foreground">{g.label}</h3>
          <ul className="grid">
            {g.results.map((f) => (
              <li key={f.id}>
                <Choix libelle={f.label} detail={f.sublabel} disabled={occupe} onClick={() => onChoisir(FICHES[g.type], f)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function Fenetre({ titre, description, onClose, children }) {
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** Pose le lien ; `fini(fiche)` seulement s'il est posé. */
function useLier(fini) {
  const [envoi, setEnvoi] = useState(false)
  const lier = async (document, model, fiche) => {
    setEnvoi(true)
    try {
      await gedApi.createLien({ document: document.id, model, id: fiche.id })
      toast.success(`« ${document.nom} » est lié à ${fiche.label}.`)
      fini()
    } catch (err) {
      toastSiMuet(err, 'Le document n’a pas pu être lié.')
      setEnvoi(false)
    }
  }
  return [lier, envoi]
}

export default function LierDialog({ document: doc, onClose }) {
  const [lier, envoi] = useLier(onClose)
  return (
    <Fenetre titre={`Lier « ${doc.nom} » à une fiche`} onClose={onClose}
      description="Lead, client, devis, facture, chantier ou ticket. Le document reste à sa place.">
      <ChoixDeFiche occupe={envoi} onChoisir={(model, fiche) => lier(doc, model, fiche)} />
    </Fenetre>
  )
}

/** DT-37 — l'inverse, depuis la fiche : choisir un document par son nom. */
export function LierDocumentDialog({ model, id, onClose, onLie }) {
  const [texte, setTexte] = useState('')
  const [lu, setLu] = useState({ terme: '', documents: [], failed: false })
  const [lier, envoi] = useLier(() => { onLie(); onClose() })
  const terme = texte.trim()
  useEffect(() => {
    if (terme.length < 2) return undefined
    const attente = setTimeout(() => {
      gedApi.searchDocuments({ q: terme })
        .then((r) => setLu({ terme, documents: r.data.results, failed: false }))
        .catch(() => setLu({ terme, documents: [], failed: true }))
    }, 250)
    return () => clearTimeout(attente)
  }, [terme])
  const documents = terme.length >= 2 ? lu.documents : []
  return (
    <Fenetre titre="Lier un document existant" onClose={onClose}
      description="Cherchez-le dans la bibliothèque. Il y reste, et se lit aussi sur cette fiche.">
      <Input autoFocus aria-label="Nom du document" placeholder="Nom du document ou du fichier"
        value={texte} onChange={(e) => setTexte(e.target.value)} />
      <Etat terme={terme} loading={lu.terme !== terme} failed={lu.failed} vide={documents.length === 0}
        rien={`Aucun document trouvé pour « ${terme} ».`} />
      <ul className="grid">
        {documents.map((d) => (
          <li key={d.id}>
            <Choix libelle={d.nom} detail={d.folder_nom} disabled={envoi} onClick={() => lier(d, model, { id, label: 'cette fiche' })} />
          </li>
        ))}
      </ul>
    </Fenetre>
  )
}
