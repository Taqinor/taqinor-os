// L54 — Fournisseur de confirmations destructives, monté à la racine. Expose
// `useConfirm()` qui renvoie une fonction `confirm(options) => Promise<boolean>`.
// Bâti sur la primitive AlertDialog de `@/ui` (pas de fermeture au clic
// extérieur, choix explicite Annuler / Confirmer). Défauts en français.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter,
  AlertDialogTitle, AlertDialogDescription, AlertDialogCancel, AlertDialogAction,
} from '../ui/AlertDialog'
import { Label } from '../ui/Label'
import { Textarea } from '../ui/Textarea'
import { ConfirmContext } from './confirm-context'
import { brancherDemandePasseOutre, texteDuDialogue } from '../lib/passeOutre'
import { brancherConfirmation } from '../lib/demandeConfirmation'

const DEFAULTS = {
  title: 'Confirmer l’action',
  description: '',
  confirmLabel: 'Confirmer',
  cancelLabel: 'Annuler',
  destructive: true,
}

export function ConfirmProvider({ children }) {
  const [open, setOpen] = useState(false)
  const [opts, setOpts] = useState(DEFAULTS)
  // `motif: true` : champ obligatoire ; `motif: 'facultatif'` : proposé, peut rester vide.
  // Dans les deux cas la promesse rend `{motif}`.
  const [motif, setMotif] = useState('')
  const idMotif = useId()
  const motifExige = opts.motif === true
  // Conserve le resolver de la promesse en cours entre deux rendus.
  const resolverRef = useRef(null)

  const settle = useCallback((value) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setOpen(false)
    if (resolve) resolve(value)
  }, [])

  const confirm = useCallback((options = {}) => {
    // Si une confirmation est déjà ouverte, on la résout en « false » avant de
    // démarrer la nouvelle (évite une promesse orpheline).
    if (resolverRef.current) settle(false)
    setOpts({ ...DEFAULTS, ...options })
    setMotif('')
    setOpen(true)
    return new Promise((resolve) => { resolverRef.current = resolve })
  }, [settle])

  // Fermeture par Échap / overlay (Radix) → considéré comme « Annuler ».
  const onOpenChange = useCallback((next) => {
    if (!next) settle(false)
    else setOpen(true)
  }, [settle])

  const value = useMemo(() => confirm, [confirm])

  // Passe-outre du directeur (03/12/2026) — la couche API pose sa question par
  // CE dialogue : un refus de gel marqué par le serveur y est relu, puis la
  // requête est rejouée (`api/axios.js`, `lib/passeOutre.js`).
  useEffect(
    () => brancherDemandePasseOutre((message, effet, exige) => confirm(texteDuDialogue(message, effet, exige))),
    [confirm],
  )
  // P95-04 — « Réviser » un devis accepté pose sa question par CE dialogue (`lib/demandeConfirmation.js`).
  useEffect(() => brancherConfirmation(confirm), [confirm])

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{opts.title}</AlertDialogTitle>
            {opts.description && (
              <AlertDialogDescription>{opts.description}</AlertDialogDescription>
            )}
          </AlertDialogHeader>
          {opts.motif && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={idMotif}>{motifExige ? 'Motif (obligatoire)' : 'Motif (facultatif)'}</Label>
              <Textarea id={idMotif} rows={2} required={motifExige} value={motif} onChange={(e) => setMotif(e.target.value)} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => settle(false)}>
              {opts.cancelLabel}
            </AlertDialogCancel>
            {/* Troisième issue optionnelle : la promesse rend 'alternative'. */}
            {opts.alternativeLabel && (
              <AlertDialogCancel onClick={() => settle('alternative')}>
                {opts.alternativeLabel}
              </AlertDialogCancel>
            )}
            <AlertDialogAction
              variant={opts.destructive ? 'destructive' : 'default'}
              disabled={motifExige && !motif.trim()}
              onClick={() => settle(opts.motif ? { motif: motif.trim() } : true)}
            >
              {opts.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  )
}

export default ConfirmProvider
