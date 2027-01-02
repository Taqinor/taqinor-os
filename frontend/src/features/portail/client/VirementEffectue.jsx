import { useState } from 'react'
import portailApi from '../../../api/portailApi'
import { useT } from '../../lien/langueLien'
import { Button, Input } from '../../../ui'
import { formatDate, formatMAD, todayLocalIso } from '../../../lib/format'

/* PT-25 (D-PP-26) — « J'ai effectué le virement » : date, montant, photo du reçu
   facultative. Un avis au bureau, jamais un paiement : la facture reste due, et la
   page le dit. Les refus du serveur sont dits sous leur champ. */

export function VirementAnnonce({ annonce }) {
  const t = useT()
  return (
    <div role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
      <p className="font-medium">{t('Virement en vérification')}</p>
      <p>
        {t(`Vous avez annoncé ${formatMAD(annonce.montant)} virés le ${formatDate(annonce.date)}${
          annonce.recu_joint ? ', avec votre reçu' : ''}. La facture reste due jusqu’à ce que nous ayons vu l’argent sur notre compte.`)}
      </p>
    </div>
  )
}

const message = (erreurs, champ) => [erreurs?.[champ]].flat()[0] || null

export default function VirementEffectue({ facture, onAnnonce, annoncer = portailApi.factures.annoncerVirement }) {
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  const [date, setDate] = useState(() => todayLocalIso())
  const [montant, setMontant] = useState(facture.montant_exigible ?? facture.montant_du)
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
        facture.id, { date, montant: String(montant).replace(/\s/g, '').replace(',', '.'), recu })
      onAnnonce(r.data.virement_annonce)
    } catch (err) {
      const recues = err?.response?.status < 500 ? err.response.data : null
      setErreurs(['date', 'montant', 'recu', 'detail'].some((c) => message(recues, c)) ? recues
        : { echec: true, detail: 'Votre annonce n’est pas partie. Réessayez, ou contactez-nous.' })
    } finally {
      setEnvoi(false)
    }
  }

  if (!ouvert) {
    return (
      <div>
        <Button size="sm" variant="outline" onClick={() => setOuvert(true)}>{t('J’ai effectué le virement')}</Button>
      </div>
    )
  }
  const sous = (champ) => message(erreurs, champ) && (
    <span id={`virement-${facture.id}-${champ}`} role="alert" className="text-destructive">{t(message(erreurs, champ))}</span>
  )
  const lie = (champ) => (message(erreurs, champ)
    ? { 'aria-invalid': true, 'aria-describedby': `virement-${facture.id}-${champ}` } : {})
  return (
    <form noValidate onSubmit={envoyer} className="flex flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        {t('Date du virement')}
        <Input type="date" className="min-h-11" value={date} onChange={(e) => setDate(e.target.value)} {...lie('date')} />
        {sous('date')}
      </label>
      <label className="flex flex-col gap-1">
        {t('Montant viré (MAD)')}
        <Input inputMode="decimal" className="min-h-11" value={montant} onChange={(e) => setMontant(e.target.value)} {...lie('montant')} />
        {sous('montant')}
      </label>
      <label className="flex flex-col gap-1">
        {t('Photo ou PDF du reçu (facultatif)')}
        <input type="file" className="min-h-11" accept="image/jpeg,image/png,image/webp,application/pdf"
               onChange={(e) => setRecu(e.target.files?.[0] ?? null)} {...lie('recu')} />
        {sous('recu')}
      </label>
      {message(erreurs, 'detail') && <p role="alert" className="text-destructive">{t(message(erreurs, 'detail'))}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={envoi}>{t(erreurs?.echec ? 'Réessayer' : 'Prévenir le bureau')}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={envoi} onClick={() => setOuvert(false)}>{t('Annuler')}</Button>
      </div>
    </form>
  )
}
