import { Button, FormField, Input, Textarea } from '../../../ui'
import { formatDate } from '../../../lib/format'
import { canRecordCommissioning, canonicalStatus } from '../statuses'

/* Relevé de mise en service du détail d'un chantier (extrait d'InstallationDetail).
   Le bureau saisit et enregistre : l'enregistrement réceptionne le chantier.
   Verdict 1 du lot 3, G1 — le serveur refuse cette route au technicien
   (ACHT1426), qui voyait pourtant les cases, sans bouton : son relevé se
   perdait. Il relève (D-CHL5-19) dans la fiche de recette, que le serveur lui
   ouvre et qui s'enregistre ; ici il LIT ce qui a été noté. */

const Phrase = ({ children }) => <p className="text-sm text-muted-foreground">{children}</p>

function Lecture({ mes, peutRelever, onOuvrirRecette }) {
  const lignes = [
    ['Date de mise en service', mes.date_mise_en_service && formatDate(mes.date_mise_en_service)],
    ['Production test', mes.mes_production_test],
    ['Tension', mes.mes_tension],
    ['Notes / PV', mes.mes_pv_notes],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
  return (
    <>
      {lignes.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-3">
          {lignes.map(([libelle, valeur]) => (
            <div key={libelle}>
              <dt className="text-sm text-muted-foreground">{libelle}</dt>
              <dd className="m-0 text-sm font-medium">{valeur}</dd>
            </div>
          ))}
        </dl>
      )}
      {peutRelever ? (
        <>
          <Phrase>Notez vos mesures dans la fiche de recette : elle s’enregistre. Le bureau prononce ensuite la mise en service.</Phrase>
          <Button variant="outline" onClick={onOuvrirRecette} className="self-start">Noter mes relevés</Button>
        </>
      ) : <Phrase>La mise en service est prononcée par le bureau.</Phrase>}
    </>
  )
}

export default function MiseEnService({ installation, mes, setMes, busy, onEnregistrer, peutGerer, peutRelever, onOuvrirRecette }) {
  if (!peutGerer) return <Lecture mes={mes} peutRelever={peutRelever} onOuvrirRecette={onOuvrirRecette} />
  const change = (cle) => (e) => setMes((s) => ({ ...s, [cle]: e.target.value }))
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Date de mise en service" htmlFor="mes-date">
          <Input id="mes-date" type="date" value={mes.date_mise_en_service ?? ''} onChange={change('date_mise_en_service')} />
        </FormField>
        <FormField label="Production test" htmlFor="mes-prod">
          <Input id="mes-prod" type="number" step="any" value={mes.mes_production_test ?? ''} onChange={change('mes_production_test')} />
        </FormField>
        <FormField label="Tension" htmlFor="mes-tension">
          <Input id="mes-tension" type="number" step="any" value={mes.mes_tension ?? ''} onChange={change('mes_tension')} />
        </FormField>
      </div>
      <FormField label="Notes / PV" htmlFor="mes-notes">
        <Textarea id="mes-notes" rows={2} value={mes.mes_pv_notes ?? ''} onChange={change('mes_pv_notes')} />
      </FormField>
      {/* ACHT3 — le serveur refuse la mise en service avant « Installé » :
          le geste n'est offert que lorsqu'il est actionnable. */}
      {canRecordCommissioning(installation.statut, installation.annule) ? (
        <Button variant="success" loading={busy} onClick={onEnregistrer} className="self-start">
          Enregistrer la mise en service
        </Button>
      ) : (
        <Phrase>{canonicalStatus(installation.statut) === 'cloture' ? 'Chantier clôturé : rouvrez-le d’abord avec un motif de réouverture.' : 'Enregistrement de la mise en service disponible à partir d’Installé.'}</Phrase>
      )}
    </>
  )
}
