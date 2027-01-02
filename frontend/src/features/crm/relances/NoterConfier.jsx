import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Button, Label, Textarea } from '../../../ui'
import BoutonDore from './BoutonDore'
import NumeroACorriger from './NumeroACorriger'
import { phraseSansRefus } from './brouillonTouche'
import { toastSuccess } from '../../../lib/toast'
import { RAISONS_CLASSER, RAISONS_SANS_CONTACT, nomPersonne } from './libellesSuivi'
import { PARCOURS } from './parcours'
import { fetchAllPages } from '../../../utils/fetchAllPages'
import { refusEtape } from '../raisonsFroid'
import { COLD_STAGE, STAGE_LABELS } from '../stages'

/* L5S-291 — « Noter », « Confier » et « Classer », les gestes de la ligne qui touchent la FICHE et jamais
   l'étape : une note libre dans l'historique (`noterLead`) ; la fiche passée à un collègue par le chemin du
   sélecteur de responsable (`updateLead`, champ `owner`) ; la fiche mise au Froid par le chemin du kanban
   (`updateLead`, `stage` + `parc_raison`). « Confier » demande toujours à qui, « Classer » toujours sa raison :
   toucher la raison classe, aucun envoi sans elle. « Perdu » s'atteint par « Il a répondu », jamais par « Classer ». Un refus du serveur se lit sous le champ, le panneau reste ouvert. */

/** Le nom à afficher d'un collègue : celui que sert la route, sinon son prénom. */

function phraseDuRefus(err, champ) {
  const donnees = err?.response?.data
  const message = refusEtape(donnees) || [donnees?.[champ] ?? donnees?.erreurs?.[champ] ?? donnees?.detail].flat()[0]
  if (typeof message === 'string' && message) return message
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de faire ce geste sur cette fiche.'
    : phraseSansRefus(err)
}

const liste = (donnees) => (Array.isArray(donnees) ? donnees : donnees?.results ?? [])

// Ce que chaque geste demande, envoie et dit. `choix` : la liste à charger ; `raisons` : un bouton par
// raison, qui envoie ; ni l'un ni l'autre : une note libre.
const MODES = {
  noter: {
    champ: 'body', question: 'Note pour la fiche', manque: 'Écrivez la note avant de l’enregistrer.', bouton: 'Écrire la note',
    suite: 'La note va dans l’historique de la fiche. L’étape reste à faire.',
    envoyer: (lead, valeur) => crmApi.noterLead(lead, valeur),
    fait: () => 'Note écrite sur la fiche.',
  },
  confier: {
    champ: 'owner', question: 'À qui confier cette fiche ?', manque: 'Choisissez à qui confier la fiche.', bouton: 'Confier la fiche', vide: 'Choisir un collègue',
    suite: 'La fiche passe à ce collègue, avec ses étapes ouvertes.',
    choix: () => crmApi.getAssignableUsers().then((r) => liste(r.data).map((u) => ({ valeur: String(u.id), nom: nomPersonne(u) }))),
    panne: 'Liste des collègues indisponible pour le moment.',
    envoyer: (lead, valeur) => crmApi.updateLead(lead, { owner: Number(valeur) }),
    fait: (nom) => `Fiche confiée à ${nom}.`,
  },
  classer: {
    champ: 'parc_raison', question: 'Pourquoi classer cette fiche ?', raisons: RAISONS_CLASSER,
    suite: `Elle passe en « ${STAGE_LABELS[COLD_STAGE]} », avec cette raison écrite. Elle se reprend à tout moment.`,
    envoyer: (lead, valeur) => crmApi.updateLead(lead, { stage: COLD_STAGE, parc_raison: valeur }),
    fait: () => `Fiche classée en « ${STAGE_LABELS[COLD_STAGE]} ».`,
  },
  // L5S-144 — depuis « Il a répondu » : le chemin du kanban (`perdu` + `motif_perte`), motif obligatoire.
  perdu: {
    champ: 'motif_perte', question: 'Motif de perte (obligatoire)', manque: 'Choisissez le motif de perte.', bouton: PARCOURS.modeles.perdu.label, vide: 'Choisir le motif',
    suite: PARCOURS.modeles.perdu.precision,
    choix: () => fetchAllPages((page, { page_size: pageSize } = {}) => crmApi.getMotifsPerte({ page, page_size: pageSize }).then((r) => r.data))
      .then((lus) => lus.filter((m) => !m.archived).map((m) => ({ valeur: m.nom, nom: m.nom }))),
    panne: 'Motifs indisponibles pour le moment.',
    envoyer: (lead, valeur) => crmApi.updateLead(lead, { perdu: true, motif_perte: valeur }),
    fait: (nom) => `Fiche perdue : ${nom}.`,
  },
}

// L5S-189 — « Numéro à corriger » a son propre formulaire (il n'écrit pas la fiche : il la signale).
export default function NoterConfier(props) {
  if (props.mode === 'numero') return <NumeroACorriger etape={props.etape} onFait={props.onFicheChangee} onFerme={props.onFerme} />
  return <PanneauFiche {...props} />
}

function PanneauFiche({ mode, etape, libelle, onFerme, onFicheChangee }) {
  const geste = MODES[mode]
  const champ = `${mode}-${etape.id}`
  const [valeur, setValeur] = useState('')
  const [options, setOptions] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  // Une fiche jamais contactée ne se classe que pour une raison qui ne demande pas de contact. La liste
  // « Premier contact » le dit d'avance (`attend_depuis_heures`) ; ailleurs, l'étape « Nouveau » ne suffit pas (des
  // appels sans réponse la laissent là) : le refus du serveur nomme ces raisons, et elles prennent la place des autres.
  const [sansContact, setSansContact] = useState(() => etape.attend_depuis_heures != null)
  const raisons = geste.raisons && (sansContact ? RAISONS_SANS_CONTACT : geste.raisons)

  useEffect(() => {
    if (!geste.choix) return undefined
    let actif = true
    geste.choix()
      .then((lus) => { if (actif) setOptions(lus) })
      .catch(() => { if (actif) { setOptions([]); setRefus(geste.panne) } })
    return () => { actif = false }
  }, [geste])

  const envoyer = async (choisie = valeur.trim()) => {
    // L5S-165 — ce qui manque s'écrit sous son champ, le clavier y revient, et rien ne part.
    if (!choisie) { setRefus(geste.manque); document.getElementById(champ)?.focus(); return }
    setOccupe(true)
    setRefus('')
    try {
      await geste.envoyer(etape.lead, choisie)
      toastSuccess(geste.fait(options?.find((o) => o.valeur === valeur)?.nom))
      if (geste.choix || geste.raisons) onFicheChangee?.()
      onFerme()
    } catch (err) {
      const phrase = phraseDuRefus(err, geste.champ)
      if (geste.raisons && RAISONS_SANS_CONTACT.every(([, nom]) => phrase.includes(nom))) setSansContact(true)
      setRefus(phrase)
      setOccupe(false)
    }
  }

  const decrit = { 'aria-invalid': Boolean(refus), 'aria-describedby': refus ? `${champ}-refus` : undefined }
  return (
    <div className="cs-ligne__hors" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid={`panneau-${mode}`}>
      {geste.raisons
        ? <p id={champ} className="text-xs font-medium">{geste.question}</p>
        : <Label className="text-xs" htmlFor={champ}>{geste.question}</Label>}
      {geste.raisons && (
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby={champ} aria-describedby={decrit['aria-describedby']}>
          {raisons.map(([code, nom]) => (
            <Button key={code} type="button" size="sm" variant="outline" disabled={occupe} onClick={() => envoyer(code)}>{nom}</Button>
          ))}
        </div>
      )}
      {!geste.raisons && (geste.choix ? (
        <select
          id={champ} className="cs-ligne__choix" value={valeur} disabled={options === null} {...decrit}
          onChange={(e) => { setValeur(e.target.value); setRefus('') }}
        >
          <option value="">{options === null ? 'Chargement…' : geste.vide}</option>
          {(options ?? []).map((o) => <option key={o.valeur} value={o.valeur}>{o.nom}</option>)}
        </select>
      ) : (
        <Textarea id={champ} rows={2} value={valeur} autoFocus {...decrit} onChange={(e) => { setValeur(e.target.value); setRefus('') }} />
      ))}
      {raisons && sansContact && (
        <p className="text-xs text-muted-foreground">Aucun contact n’est noté sur cette fiche : les autres raisons demandent un premier contact.</p>
      )}
      <p className="text-xs text-muted-foreground">{geste.suite}</p>
      {refus && <p id={`${champ}-refus`} role="alert" className="text-xs cs-refus">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        {geste.bouton && <BoutonDore type="button" size="sm" disabled={occupe || (Boolean(geste.choix) && options === null)} onClick={() => envoyer()}>{geste.bouton}</BoutonDore>}
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Annuler</Button>
      </div>
    </div>
  )
}
