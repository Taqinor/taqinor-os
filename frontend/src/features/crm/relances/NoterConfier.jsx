import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Button, Label, Textarea } from '../../../ui'
import { toastSuccess } from '../../../lib/toast'

/* L5S-291 — « Noter », « Confier » et « Classer », les gestes de la ligne qui touchent la FICHE et jamais
   l'étape : une note libre dans l'historique (`noterLead`) ; la fiche passée à un collègue par le chemin du
   sélecteur de responsable (`updateLead`, champ `owner`) ; la fiche close « Perdu » par le chemin de la liste
   des leads (`updateLead`, `perdu` + `motif_perte`). « Confier » demande toujours à qui, « Classer » toujours
   sa raison (un motif de Paramètres → CRM). Un refus du serveur se lit sous le champ, le panneau reste ouvert. */

/** Le nom à afficher d'un collègue : celui que sert la route, sinon son prénom. */
const nomCollegue = (u) => u.nom || u.first_name || u.username

function phraseDuRefus(err, champ) {
  const donnees = err?.response?.data
  const message = [donnees?.[champ] ?? donnees?.erreurs?.[champ] ?? donnees?.detail].flat()[0]
  if (typeof message === 'string' && message) return message
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de faire ce geste sur cette fiche.'
    : 'Enregistrement impossible pour le moment. Rien n’a été modifié.'
}

const liste = (donnees) => (Array.isArray(donnees) ? donnees : donnees?.results ?? [])

// Ce que chaque geste demande, envoie et dit. `choix` : la liste à charger (absente : une note libre).
const MODES = {
  noter: {
    champ: 'body', question: 'Note pour la fiche', bouton: 'Écrire la note',
    suite: 'La note va dans l’historique de la fiche. L’étape reste à faire.',
    envoyer: (lead, valeur) => crmApi.noterLead(lead, valeur),
    fait: () => 'Note écrite sur la fiche.',
  },
  confier: {
    champ: 'owner', question: 'À qui confier cette fiche ?', bouton: 'Confier la fiche', vide: 'Choisir un collègue',
    suite: 'La fiche passe à ce collègue, avec ses étapes ouvertes.',
    choix: () => crmApi.getAssignableUsers().then((r) => liste(r.data).map((u) => ({ valeur: String(u.id), nom: nomCollegue(u) }))),
    panne: 'Liste des collègues indisponible pour le moment.',
    envoyer: (lead, valeur) => crmApi.updateLead(lead, { owner: Number(valeur) }),
    fait: (nom) => `Fiche confiée à ${nom}.`,
  },
  classer: {
    champ: 'motif_perte', question: 'Pourquoi classer cette fiche ?', bouton: 'Classer la fiche', vide: 'Choisir un motif',
    suite: 'La fiche passe « Perdu » et toutes ses relances s’arrêtent.',
    choix: () => crmApi.getMotifsPerte({ page_size: 200 }).then((r) => liste(r.data).map((m) => ({ valeur: m.nom, nom: m.nom }))),
    panne: 'Liste des motifs indisponible pour le moment.',
    envoyer: (lead, valeur) => crmApi.updateLead(lead, { perdu: true, motif_perte: valeur }),
    fait: () => 'Fiche classée.',
  },
}

export default function NoterConfier({ mode, etape, libelle, onFerme, onFicheChangee }) {
  const geste = MODES[mode]
  const [valeur, setValeur] = useState('')
  const [options, setOptions] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')

  useEffect(() => {
    if (!geste.choix) return undefined
    let actif = true
    geste.choix()
      .then((lus) => { if (actif) setOptions(lus) })
      .catch(() => { if (actif) { setOptions([]); setRefus(geste.panne) } })
    return () => { actif = false }
  }, [geste])

  const envoyer = async () => {
    setOccupe(true)
    setRefus('')
    try {
      await geste.envoyer(etape.lead, valeur.trim())
      toastSuccess(geste.fait(options?.find((o) => o.valeur === valeur)?.nom))
      if (geste.choix) onFicheChangee?.()
      onFerme()
    } catch (err) {
      setRefus(phraseDuRefus(err, geste.champ))
      setOccupe(false)
    }
  }

  const champ = `${mode}-${etape.id}`
  const decrit = { 'aria-invalid': Boolean(refus), 'aria-describedby': refus ? `${champ}-refus` : undefined }
  return (
    <div className="cs-ligne__hors" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid={`panneau-${mode}`}>
      <Label className="text-xs" htmlFor={champ}>{geste.question}</Label>
      {geste.choix ? (
        <select
          id={champ} className="cs-ligne__choix" value={valeur} disabled={options === null} {...decrit}
          onChange={(e) => { setValeur(e.target.value); setRefus('') }}
        >
          <option value="">{options === null ? 'Chargement…' : geste.vide}</option>
          {(options ?? []).map((o) => <option key={o.valeur} value={o.valeur}>{o.nom}</option>)}
        </select>
      ) : (
        <Textarea id={champ} rows={2} value={valeur} autoFocus {...decrit} onChange={(e) => { setValeur(e.target.value); setRefus('') }} />
      )}
      <p className="text-xs text-muted-foreground">{geste.suite}</p>
      {refus && <p id={`${champ}-refus`} role="alert" className="text-xs text-danger">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={valeur.trim() === '' || occupe} onClick={envoyer}>{geste.bouton}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Annuler</Button>
      </div>
    </div>
  )
}
