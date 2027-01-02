import './leadWorkspaceMocks'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { vi, expect } from 'vitest'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer from '../features/crm/store/crmSlice'
import crmApi from '../api/crmApi'
import { ConfirmProvider } from '../providers/ConfirmProvider'
import LeadWorkspace from '../features/crm/workspace/LeadWorkspace'

/* Rendu COMMUN des suites LeadWorkspace (ENF19) : store Redux minimal
   (utilisateur connecté) + routeur mémoire autour du vrai `LeadWorkspace`.
   Importe `leadWorkspaceMocks` d'abord, donc les neutralisations communes sont
   enregistrées avant le chargement du composant. */
export function makeStore(userId = 42, auth = {}) {
  return configureStore({ reducer: { crm: crmReducer, auth: (s = { user: { id: userId }, ...auth }) => s } })
}

/** Monte `LeadWorkspace` (onClose/onSaved neutres, surchargeables via `props`) ;
    `auth` complète `state.auth` (ex. `permissions` d'un rôle du registre). */
export function renderLeadWorkspace(props = {}, userId = 42, auth = {}) {
  return render(
    <Provider store={makeStore(userId, auth)}>
      <MemoryRouter>
        <LeadWorkspace onClose={vi.fn()} onSaved={vi.fn()} {...props} />
      </MemoryRouter>
    </Provider>,
  )
}

/** Le même rendu avec la VRAIE boîte de confirmation ; `lead` est aussi la réponse du GET. */
export function renderAvecConfirmation(lead, auth = {}) {
  crmApi.getLead.mockResolvedValue({ data: lead })
  return render(
    <Provider store={makeStore(42, auth)}>
      <MemoryRouter>
        <ConfirmProvider>
          <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
        </ConfirmProvider>
      </MemoryRouter>
    </Provider>,
  )
}

/** Autosave en échec RÉSEAU (503) sur « ville » d'un lead ouvert : attend le GET
    d'ouverture, tape, puis l'affordance « Réessayer » (brouillon intact). */
export async function echecReseauAutosaveVille(lead) {
  crmApi.updateLead.mockRejectedValueOnce({ response: { status: 503 } })
  renderLeadWorkspace({ lead })
  await waitFor(() => expect(crmApi.getLead.mock.calls.length).toBeGreaterThan(0))
  fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
  await waitFor(
    () => expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument(),
    { timeout: 3000 },
  )
}

/** Rafale ◀▶ : la fiche affiche `leads[0]`, puis celle que `onNavigateLead` demande (touches J/K, flèches). */
export function renderRafaleLeads(leads, props = {}) {
  function Rafale() {
    const [lead, setLead] = useState(leads[0])
    return <LeadWorkspace onClose={vi.fn()} onSaved={vi.fn()} {...props} lead={lead} leadsQueue={leads} onNavigateLead={setLead} />
  }
  return render(<Provider store={makeStore()}><MemoryRouter><Rafale /></MemoryRouter></Provider>)
}

/** Faux serveur de fiches VERSIONNÉES (NTPLT17 / L5F-279), branché sur `crmApi.getLead` / `updateLead`.
    Règles tenues : version lue dans le corps (`lock_version`) ; dépassée → 409 et rien n'est écrit ; absente → accepté
    sans protection ; un succès rend la fiche et sa nouvelle version (de `pas`, parfois plus de 1) ; un PATCH sans
    changement réel ne monte pas la version. L'exemple de contrat `crm/lead_conflit_version.json` n'est pas encore
    sur main : le remplacer ici dès qu'il y est. */
export function serveurFichesVersionnees(...departs) {
  const fiches = new Map()
  const poser = (id, valeurs, pas = 1) => {
    const lock_version = (fiches.get(id)?.lock_version ?? 0) + pas
    const date_modification = new Date(Date.UTC(2026, 0, 1, 8, lock_version)).toISOString()
    fiches.set(id, { ...fiches.get(id), ...valeurs, lock_version, date_modification })
  }
  departs.forEach((f) => poser(f.id, f, f.lock_version))
  const reseau = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
  const serveur = {
    horsLigne: false,
    pas: 1,              // de combien un PATCH accepté monte la version
    avantPatch: null,    // appelée à l'arrivée de chaque PATCH (un collègue écrit juste avant)
    perdreReponse: false, // le prochain PATCH est écrit, mais sa réponse n'arrive jamais
    porte: null,         // promesse qui retient la prochaine réponse de PATCH
    patchs: [],          // corps reçus, dans l'ordre : [id, corps]
    fiche: (id = departs[0].id) => fiches.get(id),
    corps: (id = departs[0].id) => serveur.patchs.filter(([i]) => i === id).map(([, c]) => c),
    /** Un collègue (ou un autre onglet) écrit : la version monte. */
    ecrireAilleurs: (valeurs, id = departs[0].id) => poser(id, { ...valeurs, updated_by_nom: 'collegue' }),
    /** Retient la réponse du prochain PATCH (traité à l'arrivée) ; rend la fonction qui la laisse partir. */
    retenirReponse() {
      let laisser
      serveur.porte = new Promise((r) => { laisser = r })
      return laisser
    },
  }
  const traiter = (id, { lock_version: envoyee, ...champs }) => {
    serveur.avantPatch?.()
    const actuel = fiches.get(id)
    if (envoyee != null && envoyee !== actuel.lock_version) {
      const changes = Object.keys(champs).filter((c) => c in actuel && champs[c] !== actuel[c])
      const detail = "Cet enregistrement a été modifié par quelqu'un d'autre depuis son ouverture. Rechargez-le avant d'enregistrer."
      return { refus: { response: { status: 409, data: {
        detail, code: 'conflit_version', lock_version: actuel.lock_version, actuel: { ...actuel },
        champs_changes: changes.map((c) => ({ champ: c, libelle: c, valeur_actuelle: actuel[c] })),
        error: { code: 'version_conflict', message: detail, request_id: 'test' },
      } } } }
    }
    if (Object.keys(champs).some((c) => champs[c] !== actuel[c])) poser(id, champs, serveur.pas)
    return { fiche: { ...fiches.get(id) } }
  }
  crmApi.getLead.mockImplementation(async (id) => {
    if (serveur.horsLigne) throw reseau()
    return { data: { ...fiches.get(id) } }
  })
  crmApi.updateLead.mockImplementation(async (id, corps) => {
    if (serveur.horsLigne) throw reseau()
    serveur.patchs.push([id, corps])
    const { refus, fiche } = traiter(id, corps)
    const { porte, perdreReponse } = serveur
    serveur.porte = null
    serveur.perdreReponse = false
    if (porte) await porte
    if (perdreReponse) throw reseau()
    if (refus) throw refus
    return { data: fiche }
  })
  return serveur
}
