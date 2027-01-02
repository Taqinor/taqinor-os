import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderLeadWorkspace, echecReseauAutosaveVille } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from './LeadWorkspace'
import fieldLabels from './fieldLabels'

/* RÈGLE FONDATEUR 08/09/2026 — « all the errors should point at the field
   creating this error and even say what is exactly the error so it is easy
   to solve ». Incident déclencheur : « Non enregistré — Réessayer » + un
   toast « Assurez-vous qu'il n'y a pas plus de 3 chiffres avant la virgule »
   SANS jamais dire quel champ (equip_clim_kw). Ce fichier reprend le patron
   de mocks/rendu de LeadWorkspace.test.jsx (même LEAD_A, mêmes neutralisations
   des rails) pour prouver que le chip d'échec d'autosauvegarde NOMME
   désormais le champ fautif, et garde une action « Réessayer » distincte et
   visible. */

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('./TimelineTab', () => ({ default: () => null }))
vi.mock('./IdentityRail', () => ({
  default: () => <div data-testid="identity-rail" />,
}))


vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiSections())

installerHooksLeadWorkspace()
// La copie anti-perte d'un test précédent (brouillon refusé) ne doit pas repartir dans le suivant.
beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear() })

function renderEdit(props = {}, auth = {}) {
  return renderLeadWorkspace({ lead: LEAD_A, ...props }, 42, auth)
}

async function settled() {
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
}

/* Tape la ville puis joue l'autosauvegarde (1,5 s de silence) sur une horloge simulée : le chip est là au retour,
   quelle que soit la charge de la machine. */
async function saisirEtLaisserPartir(champ, valeur) {
  vi.useFakeTimers()
  try {
    fireEvent.change(document.querySelector(champ), { target: { value: valeur } })
    await act(() => vi.advanceTimersByTimeAsync(1500))
  } finally {
    vi.useRealTimers()
  }
}

const saisirVilleEtLaisserPartir = (valeur) => saisirEtLaisserPartir('#lf-ville', valeur)

const refus = (data) => ({ response: { status: 400, data } })
const EMAIL_FAUX = 'Saisissez une adresse e-mail valide.'
const LAT_FAUSSE = 'La latitude doit être comprise entre -90 et 90.'

describe('RÈGLE FONDATEUR 08/09/2026 — le chip d’échec d’autosauvegarde NOMME le champ fautif', () => {
  it('un 400 { equip_clim_kw: [...] } fait apparaître « Puissance totale climatisation » dans le chip, avec « Réessayer » toujours visible', async () => {
    crmApi.updateLead.mockRejectedValueOnce({
      response: {
        status: 400,
        data: { equip_clim_kw: ["Assurez-vous qu'il n'y a pas plus de 3 chiffres avant la virgule."] },
      },
    })
    renderEdit()
    await settled()
    await saisirVilleEtLaisserPartir('Rabat')

    const chip = await waitFor(
      () => screen.getByRole('button', { name: /Puissance totale climatisation/ }),
      { timeout: 3000 },
    )
    expect(chip).toHaveTextContent("Assurez-vous qu'il n'y a pas plus de 3 chiffres avant la virgule.")
    // T4-U3-001 — le refus nomme aussi la SECTION où vit le champ.
    expect(chip).toHaveTextContent("Section « Questionnaire d'appel »")
    // « Réessayer » reste une action DISTINCTE, jamais absorbée par le clic
    // qui nomme/navigue vers le champ.
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    // Le brouillon reste intact (même garantie que l'échec réseau générique).
    expect(document.querySelector('#lf-ville').value).toBe('Rabat')
  })

  // L5F-211 — fige : un champ de « Compléments » ne nomme aucune section.
  it('un 400 sur un champ de « Compléments » ne nomme aucune section', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 400, data: { note: ['Note trop longue.'] } } })
    renderEdit()
    await settled()
    await saisirVilleEtLaisserPartir('Salé')
    const chip = await waitFor(() => screen.getByRole('button', { name: /Note trop longue/ }), { timeout: 3000 })
    expect(chip).not.toHaveTextContent('Section «')
  })

  it('cliquer le chip nommé ne jette pas (jumpToField, cible potentiellement repliée) — Réessayer reste opérant', async () => {
    crmApi.updateLead.mockRejectedValueOnce({
      response: {
        status: 400,
        data: { equip_clim_kw: ['Trop de chiffres.'] },
      },
    })
    renderEdit()
    await settled()
    await saisirVilleEtLaisserPartir('Fès')
    const chip = await waitFor(
      () => screen.getByRole('button', { name: /Puissance totale climatisation/ }),
      { timeout: 3000 },
    )
    expect(() => fireEvent.click(chip)).not.toThrow()

    // Réessayer relance bien un PATCH (2e appel à updateLead).
    crmApi.updateLead.mockResolvedValueOnce({ data: { id: 1 } })
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledTimes(2))
  })

  // L5F-238 — tous les champs faux sont nommés, et chacun mène à son champ.
  it('deux champs faux : deux noms, le nombre exact, texte entier ; un clic met le curseur dans le champ', async () => {
    crmApi.updateLead.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          equip_clim_kw: ["Assurez-vous qu'il n'y a pas plus de 3 chiffres avant la virgule."],
          equip_ve_km_semaine: ['Valeur trop grande.'],
        },
      },
    })
    // « km par semaine » n'est posé qu'avec un véhicule électrique.
    const lead = { ...LEAD_A, equip_voiture_electrique: true }
    crmApi.getLead.mockResolvedValue({ data: lead })
    // Un champ désactivé (sans `crm_modifier`) ne prend pas le curseur.
    renderEdit({ lead }, { permissions: ['crm_modifier'] })
    await settled()
    await saisirVilleEtLaisserPartir('Agadir')
    const titre = await screen.findByText('2 champs à corriger')
    const bandeau = titre.closest('[role="alert"]')
    const liens = within(bandeau).getAllByRole('button')
    expect(liens).toHaveLength(2)
    expect(liens[0]).toHaveTextContent("Puissance totale climatisation (kW) » : Assurez-vous qu'il n'y a pas plus de 3 chiffres avant la virgule.")
    expect(liens[1]).toHaveTextContent('Valeur trop grande.')

    fireEvent.click(liens[1])
    fireEvent.click(liens[1])
    await waitFor(() => expect(document.activeElement?.id).toBe(fieldLabels.equip_ve_km_semaine.inputId))
  })

  // D3 — un second refus ne doit pas effacer le premier : chaque erreur reste sous son champ.
  it('e-mail refusé puis latitude refusée : les deux erreurs restent, le bandeau compte les deux', async () => {
    crmApi.updateLead
      .mockRejectedValueOnce(refus({ email: [EMAIL_FAUX] }))
      .mockRejectedValueOnce(refus({ gps_lat: [LAT_FAUSSE] }))
    renderEdit({}, { permissions: ['crm_modifier'] })
    await settled()
    await saisirEtLaisserPartir('#lf-email', 'a@b')
    await screen.findByText('1 champ à corriger')
    await saisirEtLaisserPartir('#lf-gps-lat', '999')
    expect(await screen.findByText('2 champs à corriger')).toBeInTheDocument()
    expect(document.getElementById('lf-email-error')).toHaveTextContent(EMAIL_FAUX)
    expect(document.getElementById('lf-gps-lat-error')).toHaveTextContent(LAT_FAUSSE)
    expect(document.querySelector('#lf-email').value).toBe('a@b')
  })

  // D5 — un champ vidé redevient propre : ni erreur, ni « Non enregistré », ni nouvel envoi.
  it('latitude refusée puis vidée : l’erreur et « Non enregistré » partent', async () => {
    crmApi.updateLead.mockRejectedValueOnce(refus({ gps_lat: [LAT_FAUSSE] }))
    // Le serveur sert `null` pour un GPS jamais saisi.
    const lead = { ...LEAD_A, gps_lat: null, gps_lng: null }
    crmApi.getLead.mockResolvedValue({ data: lead })
    renderEdit({ lead }, { permissions: ['crm_modifier'] })
    await settled()
    await saisirEtLaisserPartir('#lf-gps-lat', '999')
    await screen.findByText('1 champ à corriger')
    await saisirEtLaisserPartir('#lf-gps-lat', '')
    await waitFor(() => expect(screen.queryByText(/champs? à corriger/)).toBeNull())
    expect(screen.queryByText(/Non enregistré/)).toBeNull()
    expect(document.querySelector('#lf-gps-lat')).not.toHaveAttribute('aria-invalid', 'true')
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('latitude vidée pendant qu’un autre champ reste refusé : seule son erreur part', async () => {
    crmApi.updateLead
      .mockRejectedValueOnce(refus({ email: [EMAIL_FAUX] }))
      .mockRejectedValueOnce(refus({ gps_lat: [LAT_FAUSSE] }))
    renderEdit({}, { permissions: ['crm_modifier'] })
    await settled()
    await saisirEtLaisserPartir('#lf-email', 'a@b')
    await saisirEtLaisserPartir('#lf-gps-lat', '999')
    await screen.findByText('2 champs à corriger')
    await saisirEtLaisserPartir('#lf-gps-lat', '')
    expect(await screen.findByText('1 champ à corriger')).toBeInTheDocument()
    expect(document.querySelector('#lf-gps-lat')).not.toHaveAttribute('aria-invalid', 'true')
    expect(document.getElementById('lf-email-error')).toHaveTextContent(EMAIL_FAUX)
  })

  it('un échec SANS champ exploitable (réseau) garde le chip générique historique « Non enregistré — Réessayer »', async () => {
    await echecReseauAutosaveVille(LEAD_A)
    // Un seul bouton (pas de second « Réessayer » séparé) — comportement
    // historique inchangé pour ce cas, zéro régression.
    expect(screen.getAllByRole('button', { name: /Réessayer/ })).toHaveLength(1)
  })
})
