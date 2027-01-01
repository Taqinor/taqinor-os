// Les fenêtres que la page des leads ouvre par-dessus ses vues : planification, doublons,
// import, acceptation d'un devis, saisie express.
import { useDispatch } from 'react-redux'
import { creerLeadPuisRelire, leadStagePatched } from '../../../features/crm/store/crmSlice'
import { CONVERSION_STAGE } from '../../../features/crm/stages'
import CallLogPopover from '../../../features/crm/CallLogPopover'
import ExcelImport from '../../../components/ExcelImport'
import DoublonsPanel from './DoublonsPanel'
import SigneDialog from './SigneDialog'
import LeadExpressModal from './LeadExpressModal'

export default function ModalesLeads({
  relanceLead, setRelanceLead, relanceOuverte, setRelanceOuverte, relire, refetch,
  showDoublons, fermerDoublons, refreshDoublonsCount, showImport, setShowImport, dialogueSaisie,
  signeLead, setSigneLead, signeSaisie, setSigneSaisie, rouvrirSigne,
  showExpressModal, setShowExpressModal, ouvrirLeadCree, ouvrirFormulaireComplet, onOpenDuplicate,
}) {
  const dispatch = useDispatch()
  return (
    <>
      {/* EZ1 — LA surface unique de planification rapide. Le MÊME popover que
          le journal d'appel, en mode planification : date libre + objet
          optionnel, et la relance déjà posée affichée avec le choix
          « Remplacer / Garder » (fin de l'écrasement silencieux). Ancré au
          centre de l'écran : il est ouvert depuis une carte ou une ligne, pas
          depuis un déclencheur fixe. */}
      {relanceLead && (
        <CallLogPopover
          key={relanceLead.id}
          leadId={relanceLead.id}
          mode="planification"
          relanceActuelle={relanceLead.relance_date ?? null}
          open={relanceOuverte}
          onOpenChange={(o) => setRelanceOuverte(o)}
          onLogged={() => { setRelanceLead(null); setRelanceOuverte(false); relire(relanceLead.id) }}
          onPartiel={() => relire(relanceLead.id)}
          trigger={<span className="lp-relance-anchor" aria-hidden="true" />}
        />
      )}

      {showDoublons && (
        <DoublonsPanel
          onClose={fermerDoublons}
          // Les devis de l'absorbé passent au lead gardé : plusieurs lignes changent.
          onAnyMerge={() => { refetch(); refreshDoublonsCount() }}
        />
      )}

      {showImport && (
        <ExcelImport
          target="leads"
          onClose={() => setShowImport(false)}
          onDone={refetch}
        />
      )}

      {dialogueSaisie}
      {signeLead && (
        <SigneDialog
          lead={signeLead}
          saisieInitiale={signeSaisie}
          onClose={() => { setSigneLead(null); setSigneSaisie(null); relire(signeLead.id) }}
          onConfirmed={() => {
            // La carte passe en « Signé » tout de suite (fête dès le clic) ;
            // le serveur confirme pendant la fête, puis on resynchronise.
            dispatch(leadStagePatched({ id: signeLead.id, stage: CONVERSION_STAGE }))
            setSigneLead(null)
          }}
          onAccepted={() => { setSigneSaisie(null); relire(signeLead.id) }}
          onFailed={(echec) => {
            if (echec) dispatch(leadStagePatched({ id: signeLead.id, stage: signeLead.stage }))
            relire(signeLead.id)
            rouvrirSigne(signeLead, echec)
          }}
        />
      )}

      {/* FG35 — saisie courte d'un lead */}
      {showExpressModal && (
        <LeadExpressModal
          onClose={() => setShowExpressModal(false)}
          creer={(payload) => dispatch(creerLeadPuisRelire(payload))}
          onSaved={ouvrirLeadCree}
          onFormulaireComplet={ouvrirFormulaireComplet}
          // L5F-185 — la saisie ne se ferme qu'une fois la fiche lue : une lecture ratée ne perd rien.
          onOuvrirDoublon={(d) => onOpenDuplicate(d.id, () => setShowExpressModal(false))}
        />
      )}
    </>
  )
}
