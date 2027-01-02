import RelancesDuJourWidget from '../pages/crm/RelancesDuJourWidget'
import DispositionSuivi from '../features/crm/relances/ColonneSuivi'

/* L5S-186 — la file montée COMME le cockpit la monte : dans la coque (`enCoque`), habillée par la
   disposition du suivi. Aucun écran ne la dessine seule. */
export default function WidgetEnCoque(props) {
  return (
    <RelancesDuJourWidget
      enCoque {...props}
      habiller={({ carte, lignes, entiere, illisible, chargement, ouvrirMessage, bandeau, mouvement, relireLead, tete, filtres, telephone }) => (
        <DispositionSuivi
          tete={tete} filtres={filtres} telephone={telephone} file={carte}
          lignes={lignes} entiere={entiere} illisible={illisible} chargement={chargement}
          onOuvrirMessage={ouvrirMessage} bandeau={bandeau} mouvement={mouvement} onFicheModifiee={relireLead}
        />
      )}
    />
  )
}
