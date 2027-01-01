/* Corrections d'un encaissement, ouvertes depuis le menu « … » de sa ligne (sorties de
   PaiementsPage.jsx). Le serveur reste seul juge : son refus s'affiche tel quel. */
import { useEffect, useState } from 'react'
import ventesApi from '../../../api/ventesApi'
// AFAC18 — réaffecter / annuler la saisie : client `api` partagé.
import api from '../../../api/axios'
import fetchAllPages from '../../../utils/fetchAllPages'
import { formatMAD } from '../../../lib/format'
import {
  Button, Input, Label,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '../../../ui'

const dh = (v) => formatMAD(v, { decimals: 2 })

/** AUD132 (PAY-10) — chèque impayé : le motif est obligatoire (le serveur refuse en 400 sans lui). */
export function RejeterPaiement({ paiement, onFermer, relire }) {
  const [rejetMotif, setRejetMotif] = useState('')
  const [rejetFrais, setRejetFrais] = useState('')
  const [rejetDate, setRejetDate] = useState('')
  const [rejetBusy, setRejetBusy] = useState(false)
  const [rejetErreur, setRejetErreur] = useState('')

  const confirmerRejet = async () => {
    if (!rejetMotif.trim()) return
    setRejetBusy(true); setRejetErreur('')
    try {
      await ventesApi.rejeterPaiement(paiement.id, {
        motif: rejetMotif.trim(),
        frais: rejetFrais || undefined,
        date_rejet: rejetDate || undefined,
      })
      onFermer()
      await relire()
    } catch (err) {
      setRejetErreur(
        err?.response?.data?.detail || 'Le rejet a échoué. Réessayez.')
    } finally { setRejetBusy(false) }
  }

  return (
    <Dialog open
            onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Rejeter le règlement de {dh(paiement.montant)}
          </DialogTitle>
          <DialogDescription>
            Le rejet ne supprime pas le paiement : il passe « Rejeté », sort des
            totaux, la facture rouvre et les relances se ré-arment.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="rejet-motif">Motif du rejet</Label>
            <Input id="rejet-motif" value={rejetMotif}
                   placeholder="Chèque sans provision"
                   onChange={(e) => setRejetMotif(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rejet-frais">Frais bancaires (optionnel)</Label>
            <Input id="rejet-frais" type="number" step="any"
                   value={rejetFrais}
                   onChange={(e) => setRejetFrais(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rejet-date">Date du rejet (optionnel)</Label>
            <Input id="rejet-date" type="date" value={rejetDate}
                   onChange={(e) => setRejetDate(e.target.value)} />
          </div>
          {rejetErreur && (
            <div role="alert"
                 className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {rejetErreur}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onFermer()}>
            Annuler
          </Button>
          <Button variant="destructive" loading={rejetBusy}
                  disabled={!rejetMotif.trim()} onClick={confirmerRejet}>
            Confirmer le rejet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** AFAC18 — rapproché sur la mauvaise facture : vers une autre facture ENCAISSABLE du même client. */
export function ReaffecterPaiement({ paiement, onFermer, relire }) {
  const [reafFactures, setReafFactures] = useState([])
  const [reafChoix, setReafChoix] = useState('')
  const [reafBusy, setReafBusy] = useState(false)
  const [reafErreur, setReafErreur] = useState('')

  useEffect(() => {
    let vivant = true
    fetchAllPages((page) => api.get('/ventes/factures/',
      { params: { client: paiement.client, page, page_size: 200 } }).then((r) => r.data))
      .then((data) => {
        if (!vivant) return
        const liste = Array.isArray(data) ? data : (data?.results || [])
        setReafFactures(liste.filter((f) => String(f.client) === String(paiement.client)
          && f.id !== paiement.facture && f.encaissable !== false
          && ['emise', 'en_retard'].includes(f.statut)))
      })
      .catch(() => { if (vivant) setReafErreur('Impossible de charger les factures du client.') })
    return () => { vivant = false }
  }, [paiement])

  const confirmerReaffecter = async () => {
    if (!reafChoix) return
    setReafBusy(true); setReafErreur('')
    try {
      await api.post(`/ventes/paiements/${paiement.id}/reaffecter/`,
        { facture_cible: Number(reafChoix) })
      onFermer()
      await relire()
    } catch (err) {
      setReafErreur(err?.response?.data?.detail || 'La réaffectation a échoué. Réessayez.')
    } finally { setReafBusy(false) }
  }

  return (
    <Dialog open
            onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Réaffecter le paiement de {dh(paiement.montant)}
          </DialogTitle>
          <DialogDescription>
            Le paiement passe sur une autre facture ouverte du même client ;
            les deux factures sont recalculées. Rien n’est supprimé.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="reaf-facture">Facture cible</Label>
            <select id="reaf-facture" value={reafChoix}
                    onChange={(e) => setReafChoix(e.target.value)}
                    className="rounded border border-border bg-background px-2 py-1 text-sm">
              <option value="">Choisir une facture ouverte…</option>
              {reafFactures.map((f) => (
                <option key={f.id} value={f.id}>{f.reference}</option>
              ))}
            </select>
            {reafErreur && (
              <p role="alert" data-testid="reaffecter-erreur"
                 className="text-sm text-destructive">{reafErreur}</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onFermer()}>
            Annuler
          </Button>
          <Button type="button" disabled={!reafChoix} loading={reafBusy}
                  onClick={confirmerReaffecter}>
            Réaffecter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** AFAC18 — erreur de saisie : le paiement sort du payé et reste tracé. */
export function AnnulerSaisiePaiement({ paiement, onFermer, relire }) {
  const [annulMotif, setAnnulMotif] = useState('')
  const [annulBusy, setAnnulBusy] = useState(false)
  const [annulErreur, setAnnulErreur] = useState('')

  const confirmerAnnulSaisie = async () => {
    if (!annulMotif.trim()) return
    setAnnulBusy(true); setAnnulErreur('')
    try {
      await api.post(`/ventes/paiements/${paiement.id}/annuler-saisie/`,
        { motif: annulMotif.trim() })
      onFermer()
      await relire()
    } catch (err) {
      setAnnulErreur(err?.response?.data?.detail || 'L’annulation a échoué. Réessayez.')
    } finally { setAnnulBusy(false) }
  }

  return (
    <Dialog open
            onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Annuler la saisie du paiement de {dh(paiement.montant)}
          </DialogTitle>
          <DialogDescription>
            Le paiement sort du payé et reste tracé « Annulé (saisie) » avec
            son motif — différent d’un rejet bancaire.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="annul-motif">Motif (obligatoire)</Label>
          <Input id="annul-motif" value={annulMotif}
                 placeholder="Montant saisi 5 000 au lieu de 500"
                 onChange={(e) => setAnnulMotif(e.target.value)} />
          {annulErreur && (
            <p role="alert" data-testid="annulation-saisie-erreur"
               className="text-sm text-destructive">{annulErreur}</p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onFermer()}>
            Retour
          </Button>
          <Button type="button" variant="destructive" disabled={!annulMotif.trim()}
                  loading={annulBusy} onClick={confirmerAnnulSaisie}>
            Annuler la saisie
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
