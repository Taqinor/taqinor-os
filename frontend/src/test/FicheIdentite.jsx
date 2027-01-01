/* Le bandeau de la fiche, le haut de la fiche et les pièces d'identité rangées dans les
   groupes, posés ensemble avec les seules props du haut : les tests de ces pièces lisent
   la même chose que l'utilisatrice sans monter toute la fiche. */
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import BandeauFiche from '../features/crm/workspace/BandeauFiche'
import IdentityRail from '../features/crm/workspace/IdentityRail'
import PucesIdentite from '../features/crm/workspace/PucesIdentite'
import FaitsIdentite from '../features/crm/workspace/FaitsIdentite'
import { LiensContact, ProchaineActivite, ScoreExplique } from '../features/crm/workspace/PiecesIdentite'
import etatDevisAuto from '../features/crm/workspace/etatDevisAuto'
import lireConception from '../features/crm/workspace/lectureConception'
import { getField } from '../features/crm/workspace/draftCore'

const magasin = configureStore({ reducer: { auth: () => ({ user: { id: 42, username: 'Commercial 1' } }) } })

export default function FicheIdentite(props) {
  const { state, users, contact, onAction = () => {}, archiveBusy } = props
  const server = state.server || {}
  const lecture = lireConception(server)
  const auto = etatDevisAuto(server)
  return (
    <Provider store={magasin}>
      <BandeauFiche state={state} users={users} contact={contact} onAction={onAction} archiveBusy={archiveBusy} onFermer={() => {}} />
      <IdentityRail {...props} onAction={onAction} />
      <ScoreExplique server={server} />
      <ProchaineActivite server={server} onAction={onAction} />
      <LiensContact state={state} />
      <PucesIdentite
        server={server} pompage={getField(state, 'type_installation') === 'agricole'} lecture={lecture}
        devisReady={auto.pret} devisNotReadyMsg={auto.raison}
      />
      <FaitsIdentite state={state} conceptionCalepinage={lecture.conceptionCalepinage} />
    </Provider>
  )
}
