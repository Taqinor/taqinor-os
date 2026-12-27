import { useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { frenchError } from '../../../lib/frenchError'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import Confirmation from '../../../pages/installations/contrats/Confirmation'
import { SelectClient } from '../../../pages/ventes/ElementsListeVentes'
import { updateInstallation } from '../store/installationsSlice'

/* D-CHL5-94 — corriger le client du chantier, à tout statut. Avant d'enregistrer, le dialogue dit ce qui
   change (contrat chantier_changement_client), pièce par pièce : ce qui passe au nouveau client, ce qui est à
   réémettre, ce qui reste au nom de l'ancien et le geste à faire. Aucune phrase générale : elle contredirait la liste.
   Rien ne part tant que cette réponse n'est pas arrivée. Après la clôture, le serveur demande le passe-outre
   du Directeur : la fenêtre commune « Passer outre » suit, une fois celle-ci fermée. */
function groupesDe({ client_nouveau: nouveau, brouillons, documents_deplaces: deplaces, a_reemettre: aReemettre, restent }) {
  const anciens = [...new Set(restent.map((r) => r.au_nom_de))]
  return [
    [`S'établiront au nom de ${nouveau}`, brouillons],
    [`Passent sur l'espace client de ${nouveau}`, deplaces],
    [`À réémettre au nom de ${nouveau}`, aReemettre],
    ...anciens.map((nom) => [
      nom ? `Restent au nom de ${nom}` : "Restent au nom d'un autre client",
      restent.filter((r) => r.au_nom_de === nom).map((r) => `${r.piece} : ${r.a_faire}`),
    ]),
  ].filter(([, pieces]) => pieces.length)
}

function CeQuiChange({ apercu }) {
  const groupes = groupesDe(apercu)
  if (!groupes.length) return <p role="status">Aucun document n'est concerné : seul le client du chantier change.</p>
  return (
    <div role="status">
      {apercu.brouillons.length || apercu.documents_deplaces.length ? null
        : <p style={{ margin: '0 0 10px' }}>{`Aucun document ne passe à ${apercu.client_nouveau}.`}</p>}
      {groupes.map(([titre, pieces]) => (
        <div key={titre}>
          <strong>{titre}</strong>
          <ul aria-label={titre} style={{ margin: '4px 0 10px', paddingLeft: 18, listStyle: 'disc' }}>
            {pieces.map((piece, i) => <li key={`${piece}-${i}`}>{piece}</li>)}
          </ul>
        </div>
      ))}
    </div>
  )
}

export default function CorrigerClient({ installation, onFait }) {
  const dispatch = useDispatch()
  const [ouvert, setOuvert] = useState(false)
  const [liste, setListe] = useState({ etat: 'attente', clients: [] })
  const [choix, setChoix] = useState('')
  const [apercu, setApercu] = useState(null) // réponse servie pour `choix`
  const [refusApercu, setRefusApercu] = useState(null)
  const [manque, setManque] = useState(false)
  const [refus, setRefus] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const demande = useRef('') // seule la réponse du dernier client choisi compte
  const actuel = String(installation.client ?? '')

  const lireClients = () => {
    setListe({ etat: 'chargement', clients: [] })
    lireToutesLesPages((page) => crmApi.getClients(page))
      .then((clients) => setListe({ etat: 'pret', clients }))
      .catch(() => setListe({ etat: 'erreur', clients: [] }))
  }
  const choisir = (valeur) => {
    demande.current = valeur
    setChoix(valeur)
    setApercu(null)
    setRefusApercu(null)
    setManque(false)
    if (!valeur) return
    api.get(`/installations/chantiers/${installation.id}/changement-client/`, { params: { client: valeur }, suppressErrorToast: true })
      .then((r) => { if (demande.current === valeur) setApercu(r.data) })
      .catch((err) => { if (demande.current === valeur) setRefusApercu(frenchError(err, 'Impossible de dire ce qui va changer. Réessayez.')) })
  }
  const ouvrir = () => {
    setOuvert(true)
    setRefus(null)
    if (liste.etat !== 'pret') lireClients()
    if (choix) choisir(choix) // un choix refusé est gardé ; ce qui change se relit
  }
  const fermer = () => { setOuvert(false); demande.current = '' }
  const enregistrer = (e) => {
    if (!choix || !apercu) { e.preventDefault(); setManque(true); return }
    fermer()
    setOccupe(true)
    dispatch(updateInstallation({ id: installation.id, data: { client: Number(choix) }, config: { suppressErrorToast: true } })).unwrap()
      .then(() => { setChoix(''); setApercu(null); onFait?.() })
      // « Passer outre » a déjà dit l'effet au Directeur : son « Annuler » n'est pas un échec.
      .catch((err) => { if (err?.passe_outre !== 'directeur') setRefus(frenchError(err, "Le client n'a pas été changé. Réessayez.")) })
      .finally(() => setOccupe(false))
  }

  return (
    <>
      <button type="button" className="ch-client__bouton" disabled={occupe} onClick={ouvrir}
        style={{ minHeight: 'var(--ch-cible, 44px)', padding: 0, background: 'none', color: 'var(--ch-texte-2, inherit)', fontSize: 13, textDecoration: 'underline' }}>
        {occupe ? 'Enregistrement…' : 'Corriger le client'}
      </button>
      {refus ? <p role="alert" className="ch-client__motif" style={{ flexBasis: '100%' }}>{refus}</p> : null}
      {ouvert ? (
        <Confirmation open titre="Corriger le client de ce chantier" destructif={false}
          description="Choisissez le nouveau client : ce qui change pour chaque document se lit ici avant d'enregistrer."
          enfants={(
            <>
              <label htmlFor="ch-corriger-client">Nouveau client</label>
              <SelectClient id="ch-corriger-client" clients={liste.clients.filter((c) => String(c.id) !== actuel)}
                value={choix} onValueChange={choisir} disabled={liste.etat !== 'pret'} />
              {liste.etat === 'chargement' ? <p role="status">Lecture des clients…</p> : null}
              {liste.etat === 'erreur' ? (
                <p role="alert">La liste des clients n'a pas pu être lue.{' '}
                  <button type="button" className="contrats-acte__bouton" onClick={lireClients}>Réessayer</button>
                </p>
              ) : null}
              {choix && !apercu && !refusApercu ? <p role="status">Lecture de ce qui va changer…</p> : null}
              {refusApercu ? <p role="alert">{refusApercu}</p> : null}
              {apercu ? <CeQuiChange apercu={apercu} /> : null}
              {manque && !refusApercu && !apercu ? (
                <p role="alert">{choix ? 'Attendez de voir ce qui va changer avant de continuer.' : 'Choisissez le nouveau client.'}</p>
              ) : null}
            </>
          )}
          libelleConfirmer="Changer le client" onRester={fermer} onConfirmer={enregistrer} />
      ) : null}
    </>
  )
}
