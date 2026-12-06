// VISITE-QUALIF — étape « Qualification client » à la fin de la visite
// terrain (wizard VT5/VT6/VT7). 6 questions à un tap (chips larges, DÉFAUT
// TOUJOURS pré-sélectionné — rapide, utilisable mains gantées) + un champ
// texte conditionnel (« Quoi changer ? », requis seulement si le devis ne
// convient pas) + un conseil de closing en texte libre optionnel.
//
// RÈGLE fondateur erreurs (`errors_point_at_field_rule`) : jamais un message
// générique — la garde client (devis_details manquant) ET les erreurs 400 du
// serveur (`POST .../qualification/` → `{champ: message}`) s'affichent TOUTES
// deux SOUS le champ fautif exact, via le même état `erreurs`.
//
// Lecture seule (visite `validée`) : rendu en résumé texte, jamais les chips
// interactives — mêmes libellés que `visiteHelpers.labelQualification`.
import { useState } from 'react'
import {
  enregistrerQualification, lireBrouillon, ecrireBrouillon, effacerBrouillon,
} from '../../features/visites/visitesOffline'
import { Button, Card, Input, Label, Textarea } from '../../ui'
import { toast } from '../../ui/confirm'
import { cn } from '../../lib/cn'
import { QUALIFICATION_SCHEMA, labelQualification } from './visiteHelpers'
import MicDicteeButton from '../../components/MicDicteeButton'

// AVIS52 — aucune réponse présélectionnée : une visite jamais qualifiée
// s'ouvre vide ; une qualification déjà enregistrée se rouvre avec ses réponses.
const toForm = (qualification) => ({
  ...Object.fromEntries(QUALIFICATION_SCHEMA.map((q) => [q.key, qualification?.[q.key] ?? ''])),
  devis_details: qualification?.devis_details ?? '',
  conseil_closing: qualification?.conseil_closing ?? '',
})

// Groupe de chips larges à un tap — sélection unique, aucune valeur
// tant que le technicien n'a pas répondu (AVIS52).
function ChipQuestion({ id, question, aide, options, value, onChange, disabled }) {
  return (
    <div>
      <p id={id} className="text-sm font-medium">{question}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby={id}>
        {options.map((o) => {
          const actif = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={actif}
              disabled={disabled}
              onClick={() => onChange(o.value)}
              className={cn(
                'min-h-12 rounded-full border px-4 py-2 text-sm font-medium transition-colors',
                'focus-ring disabled:cursor-not-allowed disabled:opacity-60',
                actif
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input bg-card text-foreground hover:bg-accent',
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {aide && <p className="mt-1 text-xs text-muted-foreground">{aide}</p>}
    </div>
  )
}

// Résumé lecture seule (visite validée, ou verrouillée pour toute autre
// raison serveur) — mêmes libellés FR que le formulaire, jamais recalculés.
function QualificationResume({ qualification }) {
  if (!qualification) {
    return <p className="text-sm text-muted-foreground">Qualification non renseignée.</p>
  }
  return (
    <dl className="grid grid-cols-1 gap-x-3 gap-y-1 text-sm sm:grid-cols-2">
      {QUALIFICATION_SCHEMA.map((q) => (
        <div key={q.key} className="contents">
          <dt className="text-muted-foreground">{q.question}</dt>
          <dd>{labelQualification(q.key, qualification[q.key])}</dd>
        </div>
      ))}
      {qualification.devis !== 'convient' && qualification.devis_details && (
        <div className="contents">
          <dt className="text-muted-foreground">Quoi changer ?</dt>
          <dd>{qualification.devis_details}</dd>
        </div>
      )}
      {qualification.conseil_closing && (
        <div className="contents">
          <dt className="text-muted-foreground">Conseil closing</dt>
          <dd>{qualification.conseil_closing}</dd>
        </div>
      )}
    </dl>
  )
}

export default function VisiteQualificationForm({ visiteId, qualification, lectureSeule, onSaved }) {
  // AVIS71 — la qualification en cours de saisie survit à la fermeture de
  // l'appli : brouillon local (JSON du formulaire) à chaque changement.
  const cleBrouillon = `qualification:${visiteId}`
  const [form, setFormEtat] = useState(() => {
    const base = toForm(qualification)
    try {
      const brouillon = JSON.parse(lireBrouillon(cleBrouillon) ?? 'null')
      return brouillon && typeof brouillon === 'object' ? { ...base, ...brouillon } : base
    } catch {
      return base
    }
  })
  const setForm = (maj) => setFormEtat((prev) => {
    const suivant = typeof maj === 'function' ? maj(prev) : maj
    ecrireBrouillon(cleBrouillon, JSON.stringify(suivant))
    return suivant
  })
  const [erreurs, setErreurs] = useState({})
  const [saving, setSaving] = useState(false)
  const [manque, setManque] = useState('')

  const setChamp = (key, v) => {
    setForm((prev) => ({ ...prev, [key]: v }))
    setErreurs((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  if (lectureSeule) {
    return (
      <Card className="mb-3 p-3" data-testid="visite-qualification">
        <p className="text-sm font-medium">Qualification client</p>
        <div className="mt-2">
          <QualificationResume qualification={qualification} />
        </div>
      </Card>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    // Garde CLIENT : même règle que le serveur (devis_details requis dès que
    // le devis ne convient pas), pour éviter l'aller-retour réseau évitable —
    // mais le message reste SOUS le champ, jamais un toast générique.
    // AVIS52 — une question sans réponse est NOMMÉE, rien n'est envoyé.
    const sansReponse = QUALIFICATION_SCHEMA.filter((q) => !form[q.key])
    if (sansReponse.length > 0) {
      setErreurs(Object.fromEntries(sansReponse.map((q) => [q.key, 'Choisissez une réponse.'])))
      setManque(`Réponses manquantes : ${sansReponse.map((q) => q.question).join(' ; ')}`)
      return
    }
    setManque('')
    if (form.devis !== 'convient' && !form.devis_details.trim()) {
      setErreurs((prev) => ({ ...prev, devis_details: 'Précisez ce qu’il faut changer.' }))
      // AVIS52 — l'écran vient au champ fautif (focus : annoncé par le lecteur).
      const champ = document.getElementById('visite-qualif-devis-details')
      champ?.scrollIntoView?.({ block: 'center' })
      champ?.focus()
      return
    }
    setSaving(true)
    setErreurs({})
    const payload = {
      temperature: form.temperature,
      devis: form.devis,
      devis_details: form.devis !== 'convient' ? form.devis_details.trim() : '',
      decideur: form.decideur,
      frein: form.frein,
      declencheur: form.declencheur,
      rappel: form.rappel,
      conseil_closing: form.conseil_closing.trim(),
    }
    try {
      // AVIS20 — même POST, via le branchement hors ligne : sans réseau la
      // qualification part en file et l'écran le DIT.
      const res = await enregistrerQualification(visiteId, payload)
      effacerBrouillon(cleBrouillon) // envoyée ou en file (IndexedDB)
      if (res.queued) {
        onSaved?.(null, { queued: true, clientOpId: res.clientOpId })
        toast.success('Qualification enregistrée sur l’appareil — elle partira au retour du réseau.')
      } else {
        onSaved?.(res.data)
        toast.success('Qualification enregistrée.')
      }
    } catch (err) {
      // Revue Fable (15/09) — le serveur ENVELOPPE toujours ses erreurs de
      // champ : {erreurs: {champ: [message]}} (même forme que mesures/ —
      // voir VisiteMesuresForm). Lire l'objet nu rendait tout 400 muet.
      const enveloppe = err?.response?.data?.erreurs
      if (enveloppe && typeof enveloppe === 'object') {
        setErreurs(Object.fromEntries(Object.entries(enveloppe).map(
          ([champ, messages]) => [champ,
            Array.isArray(messages) ? messages[0] : String(messages)],
        )))
      } else {
        toast.error('Enregistrement de la qualification impossible.')
      }
    } finally {
      setSaving(false)
    }
  }

  // ALEA57 : toute clé d'erreur hors question / devis_details (ex. `statut`)
  // est affichée en alerte — sinon le refus serveur reste muet.
  const erreursHorsChamp = Object.entries(erreurs).filter(
    ([k]) => k !== 'devis_details' && !QUALIFICATION_SCHEMA.some((q) => q.key === k),
  )

  return (
    <Card className="mb-3 p-3" data-testid="visite-qualification">
      <form noValidate onSubmit={submit} className="space-y-4">
        <p className="text-sm font-medium">Qualification client</p>
        {QUALIFICATION_SCHEMA.map((q) => (
          <div key={q.key}>
            <ChipQuestion
              id={`visite-qualif-${q.key}`}
              question={q.question}
              aide={q.aide}
              options={q.options}
              value={form[q.key]}
              onChange={(v) => setChamp(q.key, v)}
            />
            {erreurs[q.key] && (
              <p role="alert" className="mt-1 text-xs text-destructive">{erreurs[q.key]}</p>
            )}
            {q.key === 'devis' && form.devis && form.devis !== 'convient' && (
              <div className="mt-2">
                <Label htmlFor="visite-qualif-devis-details">Quoi changer ?</Label>
                <Input
                  id="visite-qualif-devis-details"
                  value={form.devis_details}
                  maxLength={300}
                  aria-invalid={erreurs.devis_details ? 'true' : undefined}
                  onChange={(e) => setChamp('devis_details', e.target.value)}
                />
                {erreurs.devis_details && (
                  <p role="alert" className="mt-1 text-xs text-destructive">{erreurs.devis_details}</p>
                )}
              </div>
            )}
          </div>
        ))}
        {manque && <p role="alert" className="text-sm text-destructive">{manque}</p>}
        {erreursHorsChamp.map(([k, msg]) => (
          <p key={k} role="alert" className="text-xs text-destructive">{msg}</p>
        ))}
        <div>
          <Label htmlFor="visite-qualif-conseil">Conseil pour l’appel de closing</Label>
          <div className="flex items-start gap-2">
            <Textarea
              id="visite-qualif-conseil"
              value={form.conseil_closing}
              maxLength={500}
              placeholder="Ce qui l’a fait vibrer, ce qu’il faut éviter…"
              onChange={(e) => setChamp('conseil_closing', e.target.value)}
              className="flex-1"
            />
            {/* Dictée : mise à jour FONCTIONNELLE — plusieurs résultats
                finaux s'enchaînent dans une même dictée, un état capturé au
                rendu perdrait les segments précédents. */}
            <MicDicteeButton
              onTexte={(texte) => setForm((prev) => ({
                ...prev,
                conseil_closing: prev.conseil_closing
                  ? `${prev.conseil_closing} ${texte}` : texte,
              }))}
            />
          </div>
        </div>
        <Button type="submit" className="min-h-12" disabled={saving}>Enregistrer la qualification</Button>
      </form>
    </Card>
  )
}
