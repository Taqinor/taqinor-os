import { useState } from 'react'
import portailApi from '../../../api/portailApi'
import { useT } from '../../lien/langueLien'
import { messageDe as message, photoReduite, refusDe } from '../../lien/envoi'
import { useSuivreFocus } from '../../lien/useSuivreFocus'
import { useBrouillon } from '../../lien/useBrouillon'
import { Button } from '../../../ui/Button'
import { Input } from '../../../ui/Input'
import { formatDate, formatMAD, todayLocalIso } from '../../../lib/format'

/* PT-25 (D-PP-26) — « J'ai effectué le virement » : date, montant, photo du reçu
   facultative. Un avis au bureau, jamais un paiement : la facture reste due, et la
   page le dit. Les refus du serveur sont dits sous leur champ. Question P : tant que le bureau
   ne l'a pas vérifiée, le client corrige son annonce (le même avis, jamais un second). */

export function VirementAnnonce({ annonce, facture, onAnnonce, annoncer }) {
  const t = useT()
  const [corrige, setCorrige] = useState(false)
  if (corrige) {
    return (
      <VirementEffectue facture={facture} correction={annonce} annoncer={annoncer} onAnnuler={() => setCorrige(false)}
        onAnnonce={(a) => { setCorrige(false); onAnnonce(a) }} />
    )
  }
  return (
    <div role="status" data-suite="" tabIndex={-1} className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
      <p className="font-medium">{t('Virement en vérification')}</p>
      <p>
        {t(`Vous avez annoncé ${formatMAD(annonce.montant)} virés le ${formatDate(annonce.date)}${
          annonce.recu_joint ? ', avec votre reçu' : ''}. La facture reste due jusqu’à ce que nous ayons vu l’argent sur notre compte.`)}
      </p>
      <Button size="sm" variant="link" className="h-auto min-h-11 px-0 underline" onClick={() => setCorrige(true)}>
        {t('Corriger mon annonce')}{' '}<span className="sr-only">{t(`de la facture ${facture.reference}`)}</span>
      </Button>
    </div>
  )
}

export default function VirementEffectue({ facture, principal = false, onAnnonce, correction = null, onAnnuler, annoncer = portailApi.factures.annoncerVirement }) {
  const t = useT()
  const [{ date, montant }, changer, vider, repris] = useBrouillon(`virement${correction ? '-corrige' : ''}:${facture.reference}`, {
    date: correction?.date ?? todayLocalIso(),
    montant: String(correction?.montant ?? facture.montant_exigible ?? facture.montant_du).replace('.', ',') })
  const [ouvert, setOuvert] = useState(repris || Boolean(correction))
  const zone = useSuivreFocus(ouvert)
  const [recu, setRecu] = useState(null)
  const [erreurs, setErreurs] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  const envoyer = async (e) => {
    e.preventDefault()
    if (envoi) return
    setEnvoi(true)
    setErreurs(null)
    try {
      const r = await annoncer(
        facture.id, { date, montant: String(montant).replace(/\s/g, '').replace(',', '.'), recu: await photoReduite(recu), ...(correction && { corrige: true }) })
      vider()
      onAnnonce(r.data.virement_annonce)
    } catch (err) {
      setErreurs(refusDe(err, ['date', 'montant', 'recu'], 'Votre annonce n’est pas partie. Réessayez, ou contactez-nous.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (!ouvert) {
    return (
      <div ref={zone}>
        <Button size="sm" className="h-auto min-h-11 sm:min-h-[var(--control-h-sm)] max-w-full whitespace-normal" variant={principal ? 'default' : 'outline'} onClick={() => setOuvert(true)}>{t('J’ai effectué le virement')}{' '}<span className="sr-only">{t(`de la facture ${facture.reference}`)}</span></Button>
      </div>
    )
  }
  const sous = (champ) => message(erreurs, champ) && (
    <span id={`virement-${facture.id}-${champ}`} role="alert" className="text-destructive">{t(message(erreurs, champ))}</span>
  )
  const lie = (champ) => (message(erreurs, champ)
    ? { 'aria-invalid': true, 'aria-describedby': `virement-${facture.id}-${champ}` } : {})
  return (
    <form ref={zone} noValidate onSubmit={envoyer} className="flex flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        {t('Date du virement')}
        <Input type="date" className="min-h-11" value={date} onChange={(e) => changer({ date: e.target.value })} {...lie('date')} />
        {sous('date')}
      </label>
      <label className="flex flex-col gap-1">
        {t('Montant viré (MAD)')}
        <Input inputMode="decimal" className="min-h-11" value={montant} onChange={(e) => changer({ montant: e.target.value })} {...lie('montant')} />
        {sous('montant')}
      </label>
      <label className="flex flex-col gap-1">
        {t(correction?.recu_joint ? 'Autre photo ou PDF du reçu (facultatif : le premier est gardé)' : 'Photo ou PDF du reçu (facultatif)')}
        <input type="file" className="min-h-11" accept="image/jpeg,image/png,image/webp,application/pdf"
               onChange={(e) => setRecu(e.target.files?.[0] ?? null)} {...lie('recu')} />
        {sous('recu')}
      </label>
      {message(erreurs, 'detail') && <p role="alert" className="text-destructive">{t(message(erreurs, 'detail'))}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" className="h-auto min-h-[var(--control-h-sm)] max-w-full whitespace-normal" loading={envoi}>{t(erreurs?.echec ? 'Réessayer' : correction ? 'Envoyer la correction' : 'Prévenir le bureau')}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={envoi} onClick={() => { vider(); setOuvert(false); onAnnuler?.() }}>{t('Annuler')}</Button>
      </div>
    </form>
  )
}
