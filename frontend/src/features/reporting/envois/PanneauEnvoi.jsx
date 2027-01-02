import { useState } from 'react'
import reportingApi from '../../../api/reportingApi'
import { getApiError } from '../../../lib/apiError'
import { Button, Checkbox, FormField, Input } from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'
import { toast } from '../../../ui/confirm'
import useDroitMetier from '../../sav/useDroitMetier'
import { CANAUX, SCHEDULES, TARGET_KINDS } from '../envoisProgrammesChoix'
import { CONTACT, HEURE_PAR_DEFAUT, dateHeure, periodeTexte } from './formatsEnvoi'
import { etatInitial, useApercu, useListesCibles, versPayload } from './useFormulaireEnvoi'

/* D16 — panneau « Programmer un envoi » : le rapport se choisit par son NOM. */

const CLASSE_SELECT = 'flex h-[var(--control-h)] w-full rounded-md border border-input bg-card px-[var(--control-px)] '
  + 'text-base text-foreground shadow-ui-xs focus-ring aria-[invalid=true]:border-destructive sm:text-sm'

function Liste({ id, valeur, onChange, erreur, options, children }) {
  return (
    <select
      id={id}
      className={CLASSE_SELECT}
      value={valeur}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={erreur ? true : undefined}
    >
      {options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      {children}
    </select>
  )
}

function ChoixRapport({ form, changer, listes, erreur }) {
  const sansExportStock = !useDroitMetier('stock_export') // ADRG158 / D-ADRG-15
  const standards = TARGET_KINDS.filter(([k]) => ['sales', 'stock', 'service'].includes(k))
  const connues = new Set([
    ...standards.map(([k]) => k),
    ...listes.groupes.flatMap((g) => g.lignes.map((l) => `${g.kind}:${l.id}`)),
  ])
  return (
    <FormField
      label="Rapport à envoyer"
      required
      htmlFor="ep-rapport"
      error={erreur}
      hint={listes.illisibles.length
        ? `Liste illisible : ${listes.illisibles.join(', ')}.` : undefined}
      fullWidth
    >
      <Liste id="ep-rapport" valeur={form.choix} onChange={changer} erreur={erreur}>
        <option value="">Choisissez un rapport</option>
        {form.choix && !connues.has(form.choix)
          && <option value={form.choix}>Rapport actuellement choisi</option>}
        <optgroup label="Rapports standards">
          {standards.map(([k, l]) => (
            <option key={k} value={k} disabled={k === 'stock' && sansExportStock}>
              {k === 'stock' && sansExportStock ? `${l} (droit d'export du stock requis)` : l}
            </option>
          ))}
        </optgroup>
        {listes.groupes.filter((g) => g.lignes.length).map((g) => (
          <optgroup key={g.kind} label={g.titre}>
            {g.lignes.map((l) => <option key={l.id} value={`${g.kind}:${l.id}`}>{l.titre}</option>)}
          </optgroup>
        ))}
      </Liste>
    </FormField>
  )
}

function ChampsRythme({ form, maj, erreurs }) {
  const heures = [['', `${HEURE_PAR_DEFAUT} h (par défaut)`],
    // Le planificateur passe de 6 h à 23 h ; une ancienne heure plus tôt reste lisible.
    ...Array.from({ length: 24 }, (_, h) => [String(h), h < HEURE_PAR_DEFAUT ? `${h} h (part à ${HEURE_PAR_DEFAUT} h)` : `${h} h`])
      .filter(([h]) => Number(h) >= HEURE_PAR_DEFAUT || h === form.heure_envoi)]
  const jours = Array.from({ length: 28 }, (_, i) => [String(i + 1), i ? String(i + 1) : '1er'])
  return (
    <>
      <FormField label="Rythme" htmlFor="ep-schedule" error={erreurs.schedule}>
        <Liste id="ep-schedule" valeur={form.schedule} onChange={maj('schedule')} options={SCHEDULES} />
      </FormField>
      <FormField label="Heure (heure du Maroc)" htmlFor="ep-heure" error={erreurs.heure_envoi}>
        <Liste id="ep-heure" valeur={form.heure_envoi} onChange={maj('heure_envoi')} options={heures} />
      </FormField>
      {form.schedule === 'monthly' && (
        <FormField label="Jour du mois" htmlFor="ep-jour" error={erreurs.jour_du_mois}>
          <Liste id="ep-jour" valeur={form.jour_du_mois} onChange={maj('jour_du_mois')} options={jours} />
        </FormField>
      )}
      <FormField label="Canal" htmlFor="ep-canal" error={erreurs.canal}>
        <Liste id="ep-canal" valeur={form.canal} onChange={maj('canal')} options={CANAUX} />
      </FormField>
    </>
  )
}

function ChampsDestinataires({ form, maj, erreurs, collegues }) {
  const whatsapp = form.canal === 'whatsapp'
  const { champ, cle } = CONTACT[form.canal]
  const { coches, retirees } = form[form.canal]
  const erreur = whatsapp ? erreurs.destinataires_whatsapp : erreurs.recipients
  const coche = (contact) => coches.some((c) => cle(c) === cle(contact))
  const basculer = (contact) => maj(form.canal)({
    retirees,
    coches: coche(contact) ? coches.filter((c) => cle(c) !== cle(contact)) : [...coches, contact],
  })
  const joignables = collegues.filter((c) => c[champ])
  return (
    <fieldset className="flex flex-col gap-2 sm:col-span-2">
      <legend className="text-sm font-medium">Destinataires</legend>
      <p className="text-xs text-muted-foreground">
        {whatsapp
          ? 'Les collègues qui ont un compte actif avec un numéro. Le lien demande de se connecter et montre à chacun ce que son rôle peut voir.'
          : 'Les collègues qui ont un compte actif avec une adresse. Chacun ne reçoit que ce que son rôle peut voir.'}
      </p>
      <div className="max-h-40 overflow-y-auto">
        {joignables.map((c) => (
          <label key={c.id} className="flex min-h-7 items-center gap-2 text-sm">
            <Checkbox checked={coche(c[champ])} onCheckedChange={() => basculer(c[champ])} />
            <span className="min-w-0 break-words">{c.nom}</span>
          </label>
        ))}
        {joignables.length === 0 && (
          <p className="text-sm">
            {whatsapp ? "Aucun collègue n'a de numéro sur son compte." : "Aucun collègue n'a d'adresse sur son compte."}
          </p>
        )}
      </div>
      {retirees.length > 0 && (
        <p className="break-words text-sm text-destructive">
          {`Sans compte actif, ne reçoit plus rien et sera retiré à l'enregistrement : ${retirees.join(', ')}.`}
        </p>
      )}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
    </fieldset>
  )
}

function Apercu({ apercu, canal }) {
  if (!apercu?.prochain_envoi) return null
  const periode = periodeTexte(apercu.periode_du, apercu.periode_au)
  const whatsapp = canal === 'whatsapp'
  const configure = whatsapp ? apercu.whatsapp_configure : apercu.email_configure
  return (
    <div className="rounded-md border p-3 text-sm sm:col-span-2" data-testid="envoi-apercu">
      <p>
        {`Le premier envoi partira le ${dateHeure(apercu.prochain_envoi)} `}
        {apercu.periode_du ? `et couvrira ${periode}.` : `avec la situation ${periode}.`}
      </p>
      {configure === false && (
        <p className="text-destructive">
          {`L'envoi par ${whatsapp ? 'WhatsApp' : 'e-mail'} n'est pas configuré : rien ne partira tant qu'il ne l'est pas.`}
        </p>
      )}
    </div>
  )
}

function useEnregistrement(rapport, form, onEnregistre) {
  const [erreurs, setErreurs] = useState({})
  const [erreurGlobale, setErreurGlobale] = useState('')
  const [occupe, setOccupe] = useState(false)

  const enregistrer = async (event) => {
    event.preventDefault()
    if (occupe) return
    if (!form.choix) {
      setErreurs({ target_kind: 'Choisissez le rapport à envoyer.' })
      return
    }
    setOccupe(true)
    setErreurs({})
    setErreurGlobale('')
    try {
      const payload = versPayload(form)
      if (rapport) await reportingApi.updateSavedReport(rapport.id, payload)
      else await reportingApi.createSavedReport(payload)
      toast.success(rapport ? 'Envoi programmé modifié.' : 'Envoi programmé créé.')
      onEnregistre()
    } catch (err) {
      const { message, fieldErrors } = getApiError(err, 'Enregistrement impossible.')
      setErreurs(fieldErrors ?? {})
      setErreurGlobale(fieldErrors ? '' : message)
    } finally {
      setOccupe(false)
    }
  }
  return { erreurs, erreurGlobale, occupe, enregistrer }
}

export default function PanneauEnvoi({ rapport, collegues, onFerme, onEnregistre }) {
  const [form, setForm] = useState(() => etatInitial(rapport, collegues))
  const { erreurs, erreurGlobale, occupe, enregistrer } = useEnregistrement(rapport, form, onEnregistre)
  const listes = useListesCibles()
  const apercu = useApercu(form)
  const maj = (champ) => (valeur) => setForm((f) => ({ ...f, [champ]: valeur }))

  return (
    <ResponsiveDialog
      open
      onOpenChange={(ouvert) => { if (!ouvert) onFerme() }}
      title={rapport ? "Modifier l'envoi" : 'Programmer un envoi'}
      description="Envoi à rythme fixe"
      className="max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={enregistrer} noValidate className="grid gap-3 sm:grid-cols-2" data-testid="envoi-form-carte">
        {erreurGlobale && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">{erreurGlobale}</p>
        )}
        <ChoixRapport
          form={form}
          listes={listes}
          erreur={erreurs.cible_id || erreurs.target_kind}
          changer={maj('choix')}
        />
        <FormField label="Nom de l'envoi" required htmlFor="ep-name" error={erreurs.name} fullWidth>
          <Input id="ep-name" invalid={!!erreurs.name} value={form.name} onChange={(e) => maj('name')(e.target.value)} />
        </FormField>
        <ChampsRythme form={form} maj={maj} erreurs={erreurs} />
        <ChampsDestinataires form={form} maj={maj} erreurs={erreurs} collegues={collegues} />
        <Apercu apercu={apercu} canal={form.canal} />
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {form.canal === 'whatsapp'
            ? 'Le message WhatsApp porte un lien vers le rapport, à ouvrir une fois connecté à l’ERP.'
            : "L'e-mail écrit la période et l'heure du calcul."}
          {" Un rapport vide ne part pas. Si l'envoi échoue, vous êtes prévenu."}
        </p>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={onFerme}>Annuler</Button>
          <Button type="submit" disabled={occupe}>{rapport ? 'Enregistrer' : 'Programmer'}</Button>
        </div>
      </form>
    </ResponsiveDialog>
  )
}
