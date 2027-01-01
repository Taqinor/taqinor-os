/* Pièces communes aux fenêtres qui ouvrent un lien à une personne sans compte
   (partage d'un document, dépôt dans un dossier) : la durée, l'adresse, la date. */
import { useState } from 'react'
import { Check, Copy, Link2 } from 'lucide-react'
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle, Input, Segmented, toast,
} from '../../ui'
import { formatDate } from '../../lib/format'
import { toastSiMuet } from './listesGed'
import { copierAdresse, useDuree } from './dureeLien'

const DUREES = [
  { value: '7', label: '7 jours' },
  { value: '30', label: '30 jours' },
  { value: 'date', label: 'Autre date' },
]

export function ChoixDuree({ duree }) {
  const { choix, setChoix, jour, setJour, fin } = duree
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">Le lien reste ouvert</span>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented aria-label="Durée du lien" value={choix} onChange={setChoix} options={DUREES} />
        {choix === 'date' && (
          <Input type="date" aria-label="Dernier jour du lien" className="w-auto"
            value={jour} onChange={(e) => setJour(e.target.value)} />
        )}
        <span className="text-sm text-muted-foreground">
          {fin ? `jusqu'au ${formatDate(fin, { long: true })}` : 'Choisissez un jour à venir.'}
        </span>
      </div>
    </div>
  )
}

function AdresseDuLien({ url, copie }) {
  return (
    <div role="status" className="grid gap-1 rounded-lg bg-muted p-3">
      <span className="flex items-center gap-1.5 text-sm font-medium text-success">
        <Check className="size-4" aria-hidden="true" /> {copie ? 'Lien créé et copié' : 'Lien créé'}
      </span>
      <span className="break-all text-sm">{url}</span>
    </div>
  )
}

/**
 * Fenêtre « créer un lien » : durée, puis adresse entière et « Copier ».
 * `creer(fin)` rend l'adresse complète du lien créé.
 */
export function FenetreLien({ titre, description, creer, onClose, reglages, suite }) {
  const duree = useDuree()
  const [lien, setLien] = useState(null) // { url, copie }
  const [envoi, setEnvoi] = useState(false)

  const valider = async () => {
    setEnvoi(true)
    try {
      const url = await creer(duree.fin.toISOString())
      setLien({ url, copie: await copierAdresse(url) })
    } catch (err) { toastSiMuet(err, 'Création du lien impossible.') } finally { setEnvoi(false) }
  }
  const recopier = async () => setLien({ ...lien, copie: await copierAdresse(lien.url) })

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {lien ? (
          <>
            <p className="text-sm text-muted-foreground">
              Ouvert jusqu&apos;au {formatDate(duree.fin, { long: true })}.
            </p>
            <AdresseDuLien {...lien} />
            <Button key="copier" onClick={recopier}><Copy aria-hidden="true" /> Copier le lien</Button>
          </>
        ) : (
          <>
            <ChoixDuree duree={duree} />
            {reglages}
            <Button key="creer" onClick={valider} loading={envoi} disabled={!duree.fin}>
              <Link2 aria-hidden="true" /> Créer et copier le lien
            </Button>
          </>
        )}
        {suite}
      </DialogContent>
    </Dialog>
  )
}

/** Changer la date de fin d'un lien déjà ouvert. `enregistrer(fin)` écrit. */
export function FenetreDateDeFin({ titre, enregistrer, onClose, onDone }) {
  const duree = useDuree()
  const [envoi, setEnvoi] = useState(false)

  const valider = async () => {
    setEnvoi(true)
    try {
      await enregistrer(duree.fin.toISOString())
      toast.success('Date de fin changée.')
      onDone()
    } catch (err) { toastSiMuet(err, 'La date n’a pas pu être changée.') } finally { setEnvoi(false) }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>Changer la date de fin</DialogTitle>
          <DialogDescription>{titre}</DialogDescription>
        </DialogHeader>
        <ChoixDuree duree={duree} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={valider} loading={envoi} disabled={!duree.fin}>Enregistrer la date</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
