/* L5F-280 — deux personnes sur la même fiche : l'écran montre le conflit, champ par champ, et ne force rien (docs/audits/l5-crm-fiche/L5F-280-PLAN.md).
   Nouveau fichier car : aucun fichier de la fiche ne porte le refus de version. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  renderLeadWorkspace, renderRafaleLeads, serveurFichesVersionnees,
} from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { CONTACTED_STAGE, QUOTE_SENT_STAGE, STAGE_LABELS } from '../stages'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('./IdentityRail', async () => {
  const [{ identityRailMock }, { CONTACTED_STAGE: etape }] = await Promise.all([
    import('../../../test/leadWorkspaceMocks'), import('../stages')])
  return identityRailMock([[['change-stage', etape], 'Changer l’étape']])
})
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiSections())

installerHooksLeadWorkspace()
beforeEach(() => sessionStorage.clear())

const FICHE = {
  ...LEAD_A, ville: 'Fès', societe: 'Atlas Test', email: 'ali@exemple.test', lock_version: 7,
}
const VOISINE = { ...FICHE, id: 2, nom: 'Sara', ville: 'Oujda', lock_version: 40 }
const MESSAGE = /Cette fiche a changé pendant votre saisie/

const champ = (nom, rang = 0) => document.querySelectorAll(`#lf-${nom}`)[rang]
const taper = (nom, valeur, rang = 0) => fireEvent.change(champ(nom, rang), { target: { value: valeur } })

/* Fait passer `ms` sur une horloge simulée, par tranches : l'écran est rendu entre deux, donc un minuteur armé par
   une réponse compte lui aussi. */
async function laisserPasser(ms, geste = () => {}) {
  vi.useFakeTimers()
  try {
    geste()
    for (let passe = 0; passe < ms; passe += 100) await act(() => vi.advanceTimersByTimeAsync(100))
  } finally {
    vi.useRealTimers()
  }
}
/* Tape puis laisse l'enregistrement automatique partir (1,5 s de silence). */
const taperEtLaisserPartir = (saisies) => laisserPasser(1600, () => {
  Object.entries(saisies).forEach(([nom, valeur]) => taper(nom, valeur))
})

/* Après un envoi raté, le moteur espace ses reprises (2 s puis 5 s) : on laisse passer le palier. */
const taperApresPanne = (saisies) => laisserPasser(6000, () => {
  Object.entries(saisies).forEach(([nom, valeur]) => taper(nom, valeur))
})

/* La fiche est ouverte et sa lecture d'ouverture est posée. */
async function lue(id = 1) {
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(id))
  await act(async () => {})
}
async function ouvrir(props = {}) {
  const rendu = renderLeadWorkspace({ lead: FICHE, ...props })
  await lue()
  return rendu
}

/* Le bandeau du conflit : le texte exact, dans une alerte lue par les lecteurs d'écran. */
const bandeau = () => screen.getByText(MESSAGE).closest('[role="alert"]')
const sansConflit = () => expect(screen.queryByText(MESSAGE)).toBeNull()
/* Les deux gestes sont rangés PAR CHAMP, dans un groupe qui porte le libellé du champ. */
const conflitSur = (libelle) => within(within(bandeau()).getByRole('group', { name: libelle }))
const geste = (libelle, bouton) => laisserPasser(1800, () => {
  fireEvent.click(conflitSur(libelle).getByRole('button', { name: bouton }))
})

describe('la version lue part avec chaque enregistrement', () => {
  it('le PATCH porte la version de la fiche ouverte', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    expect(serveur.corps()).toEqual([{ ville: 'Rabat', lock_version: 7 }])
  })

  it('après un succès, le PATCH suivant porte la version RENDUE, même quand elle a monté de plus de 1', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    serveur.pas = 3
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    await taperEtLaisserPartir({ societe: 'Rif Test' })
    expect(serveur.corps()).toEqual([
      { ville: 'Rabat', lock_version: 7 }, { societe: 'Rif Test', lock_version: 10 },
    ])
    sansConflit()
  })

  it('frappe pendant un enregistrement en vol : le second PATCH attend la réponse du premier et porte sa version', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    const laisserRepondre = serveur.retenirReponse()
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    await taperEtLaisserPartir({ societe: 'Rif Test' })
    expect(serveur.corps()).toHaveLength(1)
    await laisserPasser(1800, laisserRepondre)
    expect(serveur.corps()).toEqual([
      { ville: 'Rabat', lock_version: 7 }, { societe: 'Rif Test', lock_version: 8 },
    ])
    sansConflit()
  })

  it('une lecture lente partie avant un enregistrement ne ramène ni l’ancienne valeur ni l’ancienne version', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    let rendreLecture
    crmApi.getLead.mockImplementationOnce(() => new Promise((r) => { rendreLecture = r }))
    const ancienne = { ...serveur.fiche() }
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    await laisserPasser(100, () => rendreLecture({ data: ancienne }))
    expect(champ('ville')).toHaveValue('Rabat')
    await taperEtLaisserPartir({ societe: 'Rif Test' })
    expect(serveur.corps().at(-1)).toEqual({ societe: 'Rif Test', lock_version: 8 })
    sansConflit()
  })
})

describe('un même champ changé des deux côtés : le conflit est montré', () => {
  async function conflitSurLaVille(props) {
    const serveur = serveurFichesVersionnees(FICHE)
    const rendu = await ouvrir(props)
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    await taperEtLaisserPartir({ ville: 'Rabat' })
    return { serveur, ...rendu }
  }

  it('409 : message, champ désigné, valeur de l’autre montrée, saisie gardée, rien d’écrasé', async () => {
    const { serveur } = await conflitSurLaVille()
    expect(serveur.fiche().ville).toBe('Agadir')
    expect(bandeau()).toHaveTextContent('Ville / quartier : vous avez écrit « Rabat », la fiche dit maintenant « Agadir ».')
    expect(conflitSur('Ville / quartier').getByRole('button', { name: 'Garder la mienne' })).toBeEnabled()
    expect(conflitSur('Ville / quartier').getByRole('button', { name: 'Prendre la sienne' })).toBeEnabled()
    expect(champ('ville')).toHaveValue('Rabat')
    expect(champ('ville')).toHaveAttribute('aria-invalid', 'true')
    expect(document.body).not.toHaveTextContent('conflit_version')
  })

  it('tant qu’aucun geste n’est fait, le champ en conflit n’est jamais renvoyé', async () => {
    const { serveur } = await conflitSurLaVille()
    bandeau()
    await laisserPasser(30000)
    expect(serveur.corps()).toHaveLength(1)
    expect(serveur.fiche().ville).toBe('Agadir')
  })

  it('« Garder la mienne » renvoie la saisie avec la nouvelle version', async () => {
    const { serveur } = await conflitSurLaVille()
    await geste('Ville / quartier', 'Garder la mienne')
    expect(serveur.corps().at(-1)).toEqual({ ville: 'Rabat', lock_version: 8 })
    expect(serveur.fiche().ville).toBe('Rabat')
    sansConflit()
    expect(champ('ville')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('« Prendre la sienne » pose la valeur du serveur sans aucun PATCH', async () => {
    const { serveur } = await conflitSurLaVille()
    await geste('Ville / quartier', 'Prendre la sienne')
    expect(champ('ville')).toHaveValue('Agadir')
    expect(serveur.corps()).toHaveLength(1)
    sansConflit()
  })

  it('« Garder la mienne », mais le champ a encore changé entre-temps : un nouveau conflit, jamais un écrasement', async () => {
    const { serveur } = await conflitSurLaVille()
    serveur.ecrireAilleurs({ ville: 'Tanger' })
    await geste('Ville / quartier', 'Garder la mienne')
    expect(serveur.fiche().ville).toBe('Tanger')
    expect(bandeau()).toHaveTextContent('Tanger')
    expect(champ('ville')).toHaveValue('Rabat')
  })

  it('fermer avec un conflit ouvert : la fiche reste, le conflit aussi ; une fois tranché, elle se ferme', async () => {
    const onClose = vi.fn()
    await conflitSurLaVille({ onClose })
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await laisserPasser(100)
    expect(onClose).not.toHaveBeenCalled()
    await geste('Ville / quartier', 'Prendre la sienne')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('deux onglets, même champ : le second est averti, aucune des deux valeurs ne disparaît en silence', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    await ouvrir()
    await laisserPasser(1600, () => taper('ville', 'Agadir', 0))
    await laisserPasser(1600, () => taper('ville', 'Rabat', 1))
    expect(serveur.fiche().ville).toBe('Agadir')
    expect(screen.getAllByText(MESSAGE)).toHaveLength(1)
    expect(bandeau()).toHaveTextContent('Agadir')
    expect(champ('ville', 1)).toHaveValue('Rabat')
  })
})

describe('la fiche a changé ailleurs, sans conflit sur ce qui est tapé ici', () => {
  it.each([
    ['un collègue a changé un AUTRE champ', { societe: 'Rif Test' }, 'Rif Test'],
    ['un de nos gestes (appel, note) a seulement monté la version', {}, 'Atlas Test'],
  ])('%s : rechargé en silence, la saisie repart avec la nouvelle version', async (_cas, ailleurs, societe) => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.ecrireAilleurs(ailleurs)
    await taperEtLaisserPartir({ ville: 'Rabat' })
    expect(serveur.corps()).toEqual([
      { ville: 'Rabat', lock_version: 7 }, { ville: 'Rabat', lock_version: 8 },
    ])
    expect(serveur.fiche()).toMatchObject({ ville: 'Rabat', societe })
    expect(champ('societe')).toHaveValue(societe)
    sansConflit()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
  })

  it('deux champs tapés, un seul en conflit : l’autre est enregistré tout de suite', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    await taperEtLaisserPartir({ ville: 'Rabat', societe: 'Rif Test' })
    expect(serveur.corps().at(-1)).toEqual({ societe: 'Rif Test', lock_version: 8 })
    expect(serveur.fiche()).toMatchObject({ ville: 'Agadir', societe: 'Rif Test' })
    expect(within(bandeau()).getAllByRole('group')).toHaveLength(1)
    expect(champ('ville')).toHaveValue('Rabat')
  })

  it('réponse perdue de NOTRE enregistrement : au renvoi, pas de faux conflit contre soi-même', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    serveur.perdreReponse = true
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await laisserPasser(1600)
    sansConflit()
    await taperEtLaisserPartir({ societe: 'Rif Test' })
    expect(serveur.corps().at(-1)).toEqual({ societe: 'Rif Test', lock_version: 8 })
  })

  it('réponse perdue de NOTRE enregistrement, puis ancienne valeur remise : c’est la dernière frappe qui reste', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    serveur.perdreReponse = true
    await ouvrir()
    await taperEtLaisserPartir({ ville: 'Rabat' })
    await taperApresPanne({ ville: 'Fès' })
    expect(serveur.fiche().ville).toBe('Fès')
    expect(serveur.corps().at(-1)).toEqual({ ville: 'Fès', lock_version: 8 })
    sansConflit()
  })

  it('la fiche bouge sans arrêt : trois renvois au plus, puis « Réessayer », la saisie gardée', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.avantPatch = () => serveur.ecrireAilleurs({})
    await taperEtLaisserPartir({ ville: 'Rabat' })
    expect(serveur.corps()).toHaveLength(4)
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeEnabled()
    expect(champ('ville')).toHaveValue('Rabat')
  })
})

describe('hors ligne, réouverture, navigation, étape', () => {
  it('hors ligne puis retour : le renvoi porte l’ANCIENNE version, le serveur juge, le conflit est montré', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.horsLigne = true
    await taperEtLaisserPartir({ ville: 'Rabat' })
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    serveur.horsLigne = false
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await laisserPasser(1600)
    expect(serveur.corps()[0]).toEqual({ ville: 'Rabat', lock_version: 7 })
    expect(serveur.fiche().ville).toBe('Agadir')
    expect(bandeau()).toHaveTextContent('Agadir')
    expect(champ('ville')).toHaveValue('Rabat')
  })

  it('saisie restée hors ligne, fiche fermée puis rouverte : comparée à ce qu’elle remplaçait, jamais renvoyée en douce', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    const { unmount } = await ouvrir()
    serveur.horsLigne = true
    await taperEtLaisserPartir({ ville: 'Rabat' })
    unmount()
    await act(async () => {})
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    serveur.horsLigne = false
    await laisserPasser(3000, () => renderLeadWorkspace({ lead: FICHE }))
    expect(serveur.corps()).toEqual([])
    expect(serveur.fiche().ville).toBe('Agadir')
    expect(bandeau()).toHaveTextContent('Agadir')
    expect(champ('ville')).toHaveValue('Rabat')
  })

  it('valeur remise à l’origine après un échec : la ville du collègue n’est pas écrasée quand une autre saisie part', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.horsLigne = true
    await taperEtLaisserPartir({ ville: 'Rabat' })
    await taperEtLaisserPartir({ ville: 'Fès' })
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    serveur.horsLigne = false
    await taperApresPanne({ societe: 'Rif Test' })
    expect(serveur.fiche()).toMatchObject({ ville: 'Agadir', societe: 'Rif Test' })
    expect(champ('ville')).toHaveValue('Agadir')
    expect(serveur.corps().at(-1)).toEqual({ societe: 'Rif Test', lock_version: 8 })
  })

  it('▶ pendant un enregistrement réussi : la fiche suivante part avec SA version', async () => {
    const serveur = serveurFichesVersionnees(FICHE, VOISINE)
    const laisserRepondre = serveur.retenirReponse()
    renderRafaleLeads([FICHE, VOISINE])
    await lue()
    await laisserPasser(100, () => { taper('ville', 'Rabat'); fireEvent.keyDown(document, { key: 'j' }) })
    await laisserPasser(100, laisserRepondre)
    await waitFor(() => expect(champ('ville')).toHaveValue('Oujda'))
    await lue(2)
    await taperEtLaisserPartir({ ville: 'Taza' })
    expect(serveur.corps(1)).toEqual([{ ville: 'Rabat', lock_version: 7 }])
    expect(serveur.corps(2)).toEqual([{ ville: 'Taza', lock_version: 40 }])
  })

  it('▶ alors que la saisie est refusée pour version dépassée : on reste sur la fiche, conflit montré', async () => {
    const serveur = serveurFichesVersionnees(FICHE, VOISINE)
    renderRafaleLeads([FICHE, VOISINE])
    await lue()
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    await laisserPasser(100, () => { taper('ville', 'Rabat'); fireEvent.keyDown(document, { key: 'j' }) })
    expect(serveur.fiche().ville).toBe('Agadir')
    expect(bandeau()).toHaveTextContent('Agadir')
    expect(champ('ville')).toHaveValue('Rabat')
  })

  const passerAContacte = () => laisserPasser(500, () => {
    fireEvent.click(screen.getByRole('button', { name: 'Changer l’étape' }))
  })

  it('étape changée ailleurs : la nôtre n’est pas forcée, celle du collègue est montrée', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.ecrireAilleurs({ stage: QUOTE_SENT_STAGE })
    await passerAContacte()
    expect(serveur.fiche().stage).toBe(QUOTE_SENT_STAGE)
    expect(conflitSur('Étape').getByRole('button', { name: 'Garder la mienne' })).toBeEnabled()
    expect(bandeau()).toHaveTextContent(STAGE_LABELS[QUOTE_SENT_STAGE])
  })

  it('étape inchangée ailleurs : le changement d’étape repart seul avec la nouvelle version', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.ecrireAilleurs({ societe: 'Rif Test' })
    await passerAContacte()
    expect(serveur.corps()).toEqual([
      { stage: CONTACTED_STAGE, lock_version: 7 }, { stage: CONTACTED_STAGE, lock_version: 8 },
    ])
    sansConflit()
  })
})
