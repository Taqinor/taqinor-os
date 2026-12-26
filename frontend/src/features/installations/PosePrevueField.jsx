import { FormField, Input } from '../../ui'

/* ACHT1431 — une seule date de pose : quand une intervention de pose est
   planifiée (date_de_pose.py), le champ la MONTRE en lecture et
   l'enregistrement ne réécrit jamais l'autre date. */
export default function PosePrevueField({ current, fields, set }) {
  const datePoseIntervention = current.equipe_pose?.par_intervention && current.equipe_pose.date_debut
    ? String(current.equipe_pose.date_debut).slice(0, 10) : null
  return (
    <FormField label="Pose prévue le" htmlFor="ch-pp"
               hint={datePoseIntervention
                 ? "Date de l'intervention de pose : elle fait foi, à modifier dans l'onglet Interventions"
                 : undefined}>
      {datePoseIntervention ? (
        <Input id="ch-pp" type="date" value={datePoseIntervention} readOnly />
      ) : (
        <Input id="ch-pp" type="date" value={fields.date_pose_prevue ?? ''}
               onChange={(e) => set('date_pose_prevue', e.target.value)} />
      )}
    </FormField>
  )
}
