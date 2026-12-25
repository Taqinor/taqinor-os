import TableauDefilant from '../../../ui/TableauDefilant'
import { Button, Input } from '../../../ui'
import { formatDate } from '../../../lib/format'
import { TABLEAU_ENVELOPPE, TABLEAU_CLASSE, enTeteTableau } from '../../../pages/installations/approvisionnementShared'
import ChoixTechnicien from './ChoixTechnicien'
import GestesIntervention from './GestesIntervention'
import { etatIntervention } from './interventions'

const TITRES = ['Type', 'État', 'Prévue', 'Réalisée', 'Technicien', 'Compte rendu', '']

/* Les interventions du chantier (« Tout le détail »). Au téléphone, chaque ligne devient
   une carte (T7-6, 62-fiche.css) : `data-titre` y porte le nom de la colonne. */
export default function TableInterventions({ interventions, edition, setEdition, users, peutAgir, droit, occupe, onEnregistrer, onEditer, onAnnuler, onSupprimee }) {
  return (
    <TableauDefilant enveloppe={`${TABLEAU_ENVELOPPE} ch-interv`} className={TABLEAU_CLASSE}>
      {enTeteTableau(TITRES)}
      <tbody>
      {interventions.map((iv) => {
        const editing = edition?.id === iv.id
        return (
          <tr key={iv.id} className="border-t border-border">
            <td data-titre="Type" className="px-3 py-2">{iv.type_intervention_display ?? iv.type_intervention}</td>
            <td data-titre="État" className="px-3 py-2 whitespace-nowrap">{etatIntervention(iv)}</td>
            <td data-titre="Prévue" className="px-3 py-2">
              {editing ? (
                <Input type="date" aria-label="Prévue" value={edition.date_prevue}
                       onChange={(e) => setEdition(s => ({ ...s, date_prevue: e.target.value }))} />
              ) : formatDate(iv.date_prevue)}
            </td>
            <td data-titre="Réalisée" className="px-3 py-2">
              {editing ? (
                <Input type="date" aria-label="Réalisée" value={edition.date_realisee}
                       onChange={(e) => setEdition(s => ({ ...s, date_realisee: e.target.value }))} />
              ) : formatDate(iv.date_realisee)}
            </td>
            <td data-titre="Technicien" className="px-3 py-2">
              {editing ? (
                <ChoixTechnicien aria-label="Technicien" users={users} valeur={edition.technicien}
                                 onChange={(v) => setEdition(s => ({ ...s, technicien: v }))} />
              ) : (iv.technicien_nom ?? '—')}
            </td>
            <td data-titre="Compte rendu" className="px-3 py-2">
              {editing ? (
                <Input aria-label="Compte rendu" value={edition.compte_rendu}
                       onChange={(e) => setEdition(s => ({ ...s, compte_rendu: e.target.value }))} />
              ) : (iv.compte_rendu ?? '—')}
            </td>
            <td data-titre="Gestes" className="px-3 py-2 whitespace-nowrap">
              {!peutAgir ? null : editing ? (
                <span className="flex gap-1">
                  <Button size="sm" loading={occupe} onClick={onEnregistrer}>
                    Enregistrer
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdition(null)}>
                    Annuler
                  </Button>
                </span>
              ) : (
                <GestesIntervention iv={iv} peutRedater={droit(iv, 'peut_redater')} peutAnnuler={droit(iv, 'peut_annuler')}
                  onEditer={() => onEditer(iv)} onAnnuler={() => onAnnuler(iv)} onSupprimee={onSupprimee} />
              )}
            </td>
          </tr>
        )
      })}
      </tbody>
    </TableauDefilant>
  )
}
