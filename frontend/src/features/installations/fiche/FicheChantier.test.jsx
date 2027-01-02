// Nouveau fichier car : composant neuf
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { documentContrat, exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

/* ACHT1200 — la fiche v2 se rend DANS le dialogue gardé, au-dessus de « Tout le
   détail » : les 7 onglets restent rendus (mutant « fiche à la place des
   onglets » ⇒ rouge). Les quatre blocs des autres lanes sont remplacés par des
   souches qui notent leurs props ; les réponses viennent des contrats commités. */

const vus = vi.hoisted(() => ({}))
const souche = vi.hoisted(() => (nom) => async () => {
  const { createElement } = await import('react')
  return { default: (props) => { vus[nom] = props; return createElement('div', { 'data-testid': `bloc-${nom}` }) } }
})
vi.mock('./FilChantier', souche('fil'))
vi.mock('./PretAPoser', souche('pret'))
vi.mock('./ArgentChantier', souche('argent'))
vi.mock('./ClientChantier', souche('client'))

const api = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', async () => {
  Object.assign(api, (await import('../../../test/selectNatif')).installationsLecturesVides)
  return { default: api }
})
vi.mock('../../../api/ventesApi', async () => (await import('../../../test/selectNatif')).ventesApiMock)
vi.mock('../../../api/crmApi', async () => (await import('../../../test/selectNatif')).crmApiMock)
const tachesApi = vi.hoisted(() => ({ listerTaches: vi.fn(), listerToutesLesTaches: vi.fn(), annulerGeste: vi.fn() }))
vi.mock('../../../api/tachesApi', async (original) => ({ ...(await original()), ...tachesApi }))
vi.mock('../../../api/savApi', async () => (await import('../../../test/selectNatif')).savApiMock)

import recordsApi from '../../../api/recordsApi'
import InstallationDetail from '../../../pages/installations/InstallationDetail'
import FicheChantier from './FicheChantier'
import { detailAvecMessage } from './messageClient'
import { dateCourte } from './dates'
import { todayLocalIso } from '../../../lib/dateLocale'
import { EtatCarte } from '../../../pages/installations/views/KanbanView'
import { ContexteCoque } from '../coque/contexteCoque'

beforeAll(polyfillResizeObserver)
afterEach(() => { cleanup(); vi.clearAllMocks(); Object.keys(vus).forEach((k) => delete vus[k]) })

const detail = reponseContrat('installations', 'chantier_pret_a_poser').data
const LIGNE = { id: 101, reference: 'CHT-202612-0101', statut: 'planifie', annule: false, client_nom: 'Villa Bennani' }

const Ou = () => { const l = useLocation(); return <output data-testid="ou">{l.pathname}{l.search}</output> }

function ouvrir({ argent = Promise.resolve(reponseContrat('installations', 'chantier_argent')), ligne = LIGNE, servi = detail, auth = { role: 'admin', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] }, entree = '/', lireDetail } = {}) {
  api.getInstallation = vi.fn(lireDetail ?? (() => Promise.resolve({ data: { ...LIGNE, ...servi } })))
  api.getChantierArgent = vi.fn(() => argent)
  api.getChantierFil = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_fil')))
  const onClose = vi.fn()
  const store = configureStore({ reducer: {
    auth: (s = auth) => s,
    stock: (s = { produits: [{ id: 1, nom: 'Panneau' }] }) => s,
  } })
  render(
    <Provider store={store}><MemoryRouter initialEntries={[entree]}><ConfirmProvider><Ou />
      <InstallationDetail installation={ligne} onClose={onClose} onSaved={() => {}}
        fiche={(contexte) => <FicheChantier {...contexte} />} />
    </ConfirmProvider></MemoryRouter></Provider>,
  )
  return { onClose }
}

describe('ACHT1200 — FicheChantier dans le dialogue de la fiche', () => {
  it('TT-75 — les tâches liées au chantier se voient depuis sa barre, avec le droit Tâches seulement', async () => {
    tachesApi.listerTaches.mockResolvedValue({ data: { results: [{ id: 1, titre: 'Appeler la mairie' }], next: null } })
    ouvrir({ entree: '/chantiers?id=101', auth: { role: 'admin', permissions: ['installation_voir', 'taches_voir'] } })
    expect(await screen.findByRole('button', { name: 'Tâches liées à cette fiche (1 ouvertes)' })).toBeInTheDocument()
    expect(tachesApi.listerTaches).toHaveBeenCalledWith({ cible: 'installations.installation', cible_id: 101, ouvertes: 1 })
  })

  it('dialogue gardé, FicheChantier au-dessus, 7 onglets encore rendus', async () => {
    ouvrir()
    const dialogue = screen.getByRole('dialog')
    await within(dialogue).findByTestId('bloc-argent')
    const fiche = dialogue.querySelector('.ch-fiche')
    // « Tout le détail » REPLIÉ à l'ouverture : un seul bouton or visible (la
    // prochaine action), aucune seconde « Prochaine action » ; le contenu est
    // toujours monté (rien supprimé) et se déplie au clic.
    const bascule = within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' })
    expect(bascule).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialogue).queryByRole('tablist')).toBeNull()
    expect(within(dialogue).queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(dialogue.querySelector('[role="tablist"]')).not.toBeNull()
    expect(within(dialogue).queryByText('Prochaine action :')).toBeNull()
    await userEvent.click(bascule)
    expect(within(dialogue).getByRole('button', { name: 'Replier le détail' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(dialogue).queryByText('Prochaine action :')).toBeNull()
    const onglets = within(dialogue).getByRole('tablist')
    expect(fiche.compareDocumentPosition(onglets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(onglets).getAllByRole('tab')).toHaveLength(7)
    expect(dialogue.querySelector('#ch-ville')).not.toBeNull()
    expect(within(dialogue).getByText(`Chantier — ${LIGNE.reference}`)).toBeInTheDocument()
    expect(within(dialogue).getByRole('heading', { name: 'Tout le détail' })).toBeInTheDocument()
    // Contenu servi transmis tel quel ; un seul bouton or (la prochaine action).
    expect(vus.pret.pretAPoser).toEqual(detail.pret_a_poser)
    expect(vus.argent.argent).toEqual(reponseContrat('installations', 'chantier_argent').data)
    expect(vus.fil.fil).toEqual(reponseContrat('installations', 'chantier_fil').data)
    expect(vus.client.installation.reference).toBe(LIGNE.reference)
    expect(dialogue.querySelectorAll('.ch-prochaine__bouton')).toHaveLength(1)
    // Une seule ligne sous l'étape : rang, date de pose en toutes lettres (en gras) et équipe servies.
    const sous = dialogue.querySelector('.ch-frise__sous')
    expect(sous.textContent).toBe(`étape 3 sur 7 · pose le mercredi 23 décembre, ${detail.equipe_pose.equipe_nom}`)
    expect(sous.querySelector('strong').textContent).toBe('mercredi 23 décembre')
    // Fiche v2 : pas de croix ; un seul « Annuler le chantier » ; la barre de
    // commandes vit dans « Tout le détail », après les onglets.
    const zone = dialogue.querySelector('section.ch-fiche__detail')
    expect(within(zone).getByRole('button', { name: 'Mettre à jour' })).toBeInTheDocument()
    expect(within(dialogue).getAllByRole('button', { name: 'Annuler le chantier' })).toHaveLength(1)
    expect(within(dialogue).getAllByRole('button', { name: 'Fermer', exact: true })).toHaveLength(1)
    expect(zone.contains(within(dialogue).getByRole('button', { name: 'Fermer', exact: true }))).toBe(true)
  })

  it('C2 — « Demander l’acompte » : bouton qui ouvre la vente du devis lié, pour qui lit les ventes', async () => {
    const acompte = { ...detail.prochaine_action, cle: 'demander_acompte', libelle: 'Demander l’acompte', geste: 'demander_acompte' }
    ouvrir({ servi: { ...detail, devis: 77, prochaine_action: acompte } })
    const dialogue = screen.getByRole('dialog')
    await within(dialogue).findByTestId('bloc-argent')
    const bouton = within(dialogue.querySelector('.ch-prochaine')).getByRole('button', { name: 'Ouvrir la vente' })
    expect(bouton).toHaveClass('ch-prochaine__bouton')
  })

  it('C2 — « Demander l’acompte » sans droit de lire les ventes : pas de bouton, le bloc dit qui agit', async () => {
    const acompte = { ...detail.prochaine_action, cle: 'demander_acompte', libelle: 'Demander l’acompte', geste: 'demander_acompte' }
    ouvrir({
      servi: { ...detail, devis: 77, prochaine_action: acompte },
      auth: { role: 'technicien', role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer'] },
      argent: { then: (_ok, ko) => ko({ response: { status: 403 } }) }, // refus servi, lu seulement si l'écran appelle
    })
    const bloc = await screen.findByRole('region', { name: 'Prochaine action' })
    expect(within(bloc).queryByRole('button')).toBeNull()
    expect(within(bloc).getByText(/À faire depuis la vente/)).toBeInTheDocument()
  })

  it('rejeu 4 R3 — carte du planning : chargement, jamais la date de la carte ni « À renseigner »', async () => {
    let rendre
    ouvrir({ servi: detail })
    api.getInstallation = vi.fn(() => new Promise((r) => { rendre = r }))
    cleanup()
    render(
      <Provider store={configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s, stock: (s = { produits: [{ id: 1, nom: 'Panneau' }] }) => s } })}><MemoryRouter><ConfirmProvider>
        <InstallationDetail installation={{ ...LIGNE, date_pose_prevue: '2026-12-26' }} onClose={() => {}} onSaved={() => {}}
          fiche={(contexte) => <FicheChantier {...contexte} />} />
      </ConfirmProvider></MemoryRouter></Provider>,
    )
    const dialogue = screen.getByRole('dialog')
    expect(within(dialogue).getByText('Chargement de la fiche…')).toBeInTheDocument()
    // La fiche seule : « Tout le détail », replié dessous, a ses propres champs « À renseigner ».
    const fiche = dialogue.querySelector('.ch-fiche')
    expect(fiche).toHaveTextContent('Chargement de la fiche…')
    expect(fiche.textContent).not.toMatch(/samedi 26 décembre|À renseigner|Rien dans le fil/)
    await vi.waitFor(() => expect(rendre).toBeTypeOf('function'))
    rendre({ data: { ...LIGNE, ...detail } })
    await vi.waitFor(() => expect(within(dialogue).queryByText('Chargement de la fiche…')).toBeNull())
    expect(dialogue.querySelector('.ch-frise__sous strong')?.textContent).toBe('mercredi 23 décembre')
  })

  it('rejeu 4 R7 — sans le droit des ventes : aucun appel à argent ; chantier en lecture seule : aucun appel à approvisionnement', async () => {
    ouvrir({ servi: { ...detail, peut_modifier: false }, auth: { role: 'technicien', role_nom: 'Technicien', permissions: ['installation_voir'] } })
    api.getApprovisionnement = vi.fn(() => Promise.resolve({ data: {} }))
    const dialogue = screen.getByRole('dialog')
    await vi.waitFor(() => expect(within(dialogue).queryByText('Chargement de la fiche…')).toBeNull())
    expect(api.getChantierArgent).not.toHaveBeenCalled()
    expect(api.getApprovisionnement).not.toHaveBeenCalled()
  })

  it('fiche minimale (sans equipe_pose) : la date de pose vient du champ existant date_pose_prevue', async () => {
    ouvrir({ servi: { ...detail, equipe_pose: undefined, date_pose_prevue: '2026-12-23' } })
    const dialogue = screen.getByRole('dialog')
    await vi.waitFor(() => expect(dialogue.querySelector('.ch-frise__sous strong')?.textContent).toBe('mercredi 23 décembre'))
    expect(dialogue.querySelector('.ch-frise__sous').textContent).toMatch(/pose le mercredi 23 décembre$/)
  })

  it('rejeu lot 2 R6 — chantier en pose : « Replanifier la pose » ouvre le dialogue « Replanifier la pose », pour qui planifie', async () => {
    ouvrir({ servi: { ...detail, statut: 'en_cours', date_pose_prevue: '2026-12-24' }, auth: { role: 'responsable', permissions: [] } })
    const bouton = await screen.findByRole('button', { name: 'Replanifier la pose' })
    expect(screen.queryByRole('button', { name: 'Planifier la pose' })).toBeNull()
    await userEvent.click(bouton)
    expect(await screen.findByText(/^Replanifier la pose · /)).toBeInTheDocument()
    // Rejeu 2 N3 — la date de l'en-tête (equipe_pose.date_debut), jamais le champ figé date_pose_prevue.
    expect(screen.getByLabelText('Date de pose')).toHaveValue(detail.equipe_pose.date_debut)
    expect(detail.equipe_pose.date_debut).not.toBe('2026-12-24')
  })

  it('clôturé avec un reste dû : la fiche avertit, jamais « Chantier clôturé » tout court', async () => {
    const etat = { niveau: 'a_surveiller', libelle: 'Clôturé, 4 800 DH dus' }
    ouvrir({ servi: { ...detail, statut: 'cloture', prochaine_action: null, etat_fiche: etat, etat_carte: etat } })
    const bloc = await screen.findByRole('region', { name: 'Prochaine action' })
    expect(await within(bloc).findByText('Clôturé, 4 800 DH dus')).toBeInTheDocument()
    expect(screen.queryByText('Chantier clôturé')).toBeNull()
  })

  it('rejeu lot 2 R6 — ni avant la pose, ni pour un technicien : aucun « Replanifier la pose »', async () => {
    ouvrir({ servi: { ...detail, statut: 'planifie' }, auth: { role: 'responsable', permissions: [] } })
    await vi.waitFor(() => expect(document.querySelector('.ch-fiche__haut')).not.toBeNull())
    expect(screen.queryByRole('button', { name: 'Replanifier la pose' })).toBeNull()
    cleanup()
    ouvrir({ servi: { ...detail, statut: 'en_cours' }, auth: { role: 'normal', permissions: ['installation_voir'] } })
    await vi.waitFor(() => expect(document.querySelector('.ch-fiche__haut')).not.toBeNull())
    expect(screen.queryByRole('button', { name: 'Replanifier la pose' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ouvrir le planning' })).toBeNull()
  })

  it('« … » du bandeau : « Annuler ce chantier… » ouvre la même confirmation ; « Ce que voit le client » ouvre l’aperçu', async () => {
    api.getSuiviClient = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_suivi_client')))
    ouvrir()
    const dialogue = screen.getByRole('dialog')
    await within(dialogue).findByTestId('bloc-argent')
    const autres = within(dialogue).getByRole('button', { name: /^Autres actions/ })
    expect(autres.getAttribute('aria-label')).not.toMatch(/annuler le chantier|mettre à jour/i)
    await userEvent.click(autres)
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Annuler ce chantier…' }))
    expect(await screen.findByRole('alertdialog', { name: 'Annuler ce chantier ?' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ce que voit le client' }))
    expect(await screen.findByRole('dialog', { name: 'Ce que voit le client' })).toBeInTheDocument()
    expect(api.getSuiviClient).toHaveBeenCalledWith(LIGNE.id)
  })

  it('403 sur argent (technicien) : le bloc n’est pas rendu, aucune erreur à l’écran', async () => {
    const refus = reponseContrat('installations', 'chantier_argent', 'exemple_technicien_refus').data
    ouvrir({ argent: Promise.reject({ response: { status: 403, data: refus } }) })
    const dialogue = screen.getByRole('dialog')
    await within(dialogue).findByTestId('bloc-client')
    await vi.waitFor(() => expect(vus.fil?.fil).toBeTruthy())
    // Laisse la chaîne du refus aller au bout avant d'affirmer l'absence.
    await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() })
    expect(api.getChantierArgent).toHaveBeenCalledWith(LIGNE.id)
    expect(within(dialogue).queryByTestId('bloc-argent')).toBeNull()
    expect(screen.queryByText(refus.detail)).toBeNull()
  })

  it('le retour du bandeau ferme le dialogue', async () => {
    const { onClose } = ouvrir()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Retour aux chantiers' }))
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })
})

describe('« Tout le détail » replié : prochaine action unique, garde intacte', () => {
  it('sans prochaine action servie (serveur d’aujourd’hui), l’action calculée reste dans le détail', async () => {
    ouvrir({ servi: { ...detail, prochaine_action: null } })
    const dialogue = screen.getByRole('dialog')
    await within(dialogue).findByTestId('bloc-argent')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' }))
    expect(within(dialogue).getByText('Prochaine action :')).toBeInTheDocument()
  })

  it('la pastille « Tout le détail » déplie la section ; saisie gardée repliée ; la garde tient à la fermeture', async () => {
    const { onClose } = ouvrir()
    const dialogue = screen.getByRole('dialog')
    await vi.waitFor(() => expect(vus.fil?.onPastille).toBeTypeOf('function'))
    act(() => vus.fil.onPastille('detail'))
    expect(within(dialogue).getByRole('button', { name: 'Replier le détail' })).toBeInTheDocument()
    const ville = dialogue.querySelector('#ch-ville')
    await userEvent.clear(ville)
    await userEvent.type(ville, 'Rabat')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Replier le détail' }))
    expect(dialogue.querySelector('#ch-ville')).toHaveValue('Rabat')
    await userEvent.click(within(dialogue).getByRole('link', { name: 'Retour aux chantiers' }))
    expect(await screen.findByText('Quitter sans enregistrer ?')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('Fin du fil : la page suivante est chargée et ajoutée', () => {
  it('« Voir les N plus anciennes » ⇒ GET fil?page=2, « Devis signé » rejoint le fil, sans doublon', async () => {
    ouvrir()
    await vi.waitFor(() => expect(vus.fil?.fil).toBeTruthy())
    const page1 = reponseContrat('installations', 'chantier_fil').data
    const devisSigne = {
      id: 'creation-1', genre: 'creation', date_heure: '2026-12-01T18:02:00+01:00',
      titre: 'Devis signé : chantier créé tout seul', detail: 'DEV-202611-0148', auteur: 'Salma', lien: null,
    }
    // La page 2 recouvre une entrée déjà reçue (une note ajoutée entre-temps décale l'offset).
    api.getChantierFil = vi.fn(() => Promise.resolve({ data: {
      ...page1, entrees: [page1.entrees.at(-1), devisSigne], suite: 0, page: 2,
    } }))
    await act(async () => { await vus.fil.onVoirPlus(2) })
    expect(api.getChantierFil).toHaveBeenCalledWith(LIGNE.id, 2)
    const titres = vus.fil.fil.entrees.map((e) => e.titre)
    expect(titres).toEqual([...page1.entrees.map((e) => e.titre), devisSigne.titre])
    expect(vus.fil.fil.suite).toBe(0)
    expect(vus.fil.fil.page).toBe(2)
  })
})

describe('ACHT1205 — pastilles vers « Tout le détail »', () => {
  // Les pastilles vivent dans l'en-tête du fil (une seule rangée, maquette) :
  // FilChantier remonte le code de la pastille (FilChantier.test), la fiche
  // ouvre l'onglet qui porte ce détail.
  it('chaque pastille ouvre son onglet ; les 7 onglets restent rendus', async () => {
    ouvrir()
    const dialogue = screen.getByRole('dialog')
    await vi.waitFor(() => expect(vus.fil?.onPastille).toBeTypeOf('function'))
    expect(dialogue.querySelector('.ch-fiche__pastilles')).toBeNull()
    const attendus = [
      ['materiel', /Matériel/],
      ['photos', /^Photos$/],
      ['documents', /Documents/],
      ['plan', /Aperçu/],
      ['detail', /Aperçu/],
    ]
    // Replié à l'ouverture : la première pastille déplie « Tout le détail ».
    expect(within(dialogue).queryByRole('tablist')).toBeNull()
    act(() => vus.fil.onPastille('materiel'))
    for (const [pastille, onglet] of attendus) {
      await userEvent.click(within(dialogue).getByRole('tab', { name: /Contrats/ }))
      act(() => vus.fil.onPastille(pastille))
      expect(within(dialogue).getByRole('tab', { name: onglet })).toHaveAttribute('aria-selected', 'true')
      expect(within(dialogue).getAllByRole('tab')).toHaveLength(7)
    }
  })

  it('« Photos N » se recompte après un ajout et un retrait, sans recharger la page', async () => {
    const image = { id: 7, filename: 'toit.jpg', mime: 'image/jpeg', phase: 'avant', url: '/a/7' }
    const espions = [
      vi.spyOn(recordsApi, 'getAttachments').mockResolvedValue({ data: [image] }),
      vi.spyOn(recordsApi, 'deleteAttachment').mockResolvedValue({}),
      vi.spyOn(recordsApi, 'uploadAttachment').mockResolvedValue({}),
    ]
    try {
      ouvrir()
      const servi = reponseContrat('installations', 'chantier_fil').data
      const compter = (photos) => api.getChantierFil.mockResolvedValue({ data: { ...servi, compteurs: { ...servi.compteurs, photos } } })
      await vi.waitFor(() => expect(vus.fil?.fil?.compteurs.photos).toBe(9))
      act(() => vus.fil.onPastille('photos'))
      await screen.findByAltText('toit.jpg')
      compter(10)
      await userEvent.upload(document.querySelector('input[type="file"]'), new File(['x'], 'plan.pdf', { type: 'application/pdf' }))
      await vi.waitFor(() => expect(vus.fil.fil.compteurs.photos).toBe(10))
      compter(8)
      await userEvent.click(screen.getByRole('button', { name: 'Retirer' }))
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Retirer' }))
      await vi.waitFor(() => expect(vus.fil.fil.compteurs.photos).toBe(8))
      expect(api.getChantierFil).toHaveBeenCalledTimes(3)
    } finally { espions.forEach((e) => e.mockRestore()) }
  })

  it('N1 — la pastille défile jusqu’à l’onglet demandé et y pose le focus ; « Plan de pose » mène au plan', async () => {
    const defile = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = defile
    try {
      ouvrir()
      const dialogue = screen.getByRole('dialog')
      await vi.waitFor(() => expect(vus.fil?.onPastille).toBeTypeOf('function'))
      act(() => vus.fil.onPastille('photos'))
      await vi.waitFor(() => expect(document.activeElement).toBe(within(dialogue).getByRole('tab', { name: /^Photos$/ })))
      expect(defile).toHaveBeenCalled()
      act(() => vus.fil.onPastille('plan'))
      const plan = dialogue.querySelector('#ch-detail-plan-pose')
      await vi.waitFor(() => expect(document.activeElement).toBe(plan))
      expect(within(dialogue).getByRole('tab', { name: /Aperçu/ })).toHaveAttribute('aria-selected', 'true')
      expect(defile.mock.contexts.at(-1)).toBe(plan)
    } finally {
      Element.prototype.scrollIntoView = avant
    }
  })
})

describe('T1-2 — un seul bouton or : le pied de « Tout le détail »', () => {
  it('« Mettre à jour » n’est or qu’avec des modifications ; « Annuler le chantier » est un contour discret', async () => {
    ouvrir()
    const dialogue = screen.getByRole('dialog')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir tout le détail' }))
    const maj = within(dialogue).getByRole('button', { name: 'Mettre à jour' })
    const annuler = within(dialogue).getByRole('button', { name: 'Annuler le chantier' })
    expect(maj).not.toHaveAttribute('data-modifie')
    expect(annuler).toHaveClass('ch-fiche__annuler')
    expect(annuler.className).not.toMatch(/bg-destructive/)
    await userEvent.type(within(dialogue).getByLabelText('Ville'), ' Anfa')
    expect(within(dialogue).getByRole('button', { name: 'Mettre à jour' })).toHaveAttribute('data-modifie', 'oui')
  })
})

describe('Fiche plein écran — rail de la coque', () => {
  it('dans la coque, la fiche reprend le rail des vues ; hors coque, aucun rail', async () => {
    const config = { nav: { items: [{ to: '/chantiers', label: 'Chantiers', roles: ['admin'] }] }, routes: [] }
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
    api.getChantierArgent = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_argent')))
    api.getChantierFil = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_fil')))
    const fiche = <FicheChantier installation={{ ...LIGNE, ...detail }} />
    const { rerender } = render(
      <Provider store={store}><MemoryRouter initialEntries={['/chantiers']}>
        <ContexteCoque.Provider value={{ config, badgeMateriel: null }}>{fiche}</ContexteCoque.Provider>
      </MemoryRouter></Provider>,
    )
    const rail = screen.getByRole('navigation', { name: 'Vues du module' })
    expect(within(rail).getByRole('link', { name: /Chantiers/ })).toHaveAttribute('aria-current', 'page')
    rerender(<Provider store={store}><MemoryRouter initialEntries={['/chantiers']}>{fiche}</MemoryRouter></Provider>)
    expect(screen.queryByRole('navigation', { name: 'Vues du module' })).toBeNull()
    await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve() })
  })
})

describe('ACHT1902 — coche du responsable « le client a confirmé »', () => {
  const contratPose = (nom) => exempleContrat('installations', 'chantier_confirmation_date_pose', nom)
  const A_CONFIRMER = { ...contratPose('exemple_a_confirmer'), installation: 101 }
  const CONFIRMEE = { ...contratPose('exemple'), installation: 101 }

  it('relit la question, envoie la date de pose servie, puis relit la fiche et le fil', async () => {
    api.getConfirmationDatePose = vi.fn(() => Promise.resolve({ data: A_CONFIRMER }))
    api.confirmerDatePose = vi.fn(() => Promise.resolve({ data: CONFIRMEE }))
    ouvrir()
    await vi.waitFor(() => expect(vus.pret?.confirmation).toEqual(A_CONFIRMER))
    const lectures = api.getInstallation.mock.calls.length
    act(() => { vus.pret.onConfirmer() })
    const dialogue = await screen.findByText('Le client a confirmé au téléphone ?')
    expect(api.confirmerDatePose).not.toHaveBeenCalled()
    expect(dialogue).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Oui, il a confirmé' }))
    await vi.waitFor(() => expect(vus.pret.confirmation).toEqual(CONFIRMEE))
    expect(api.confirmerDatePose).toHaveBeenCalledWith(101, '2026-12-23')
    await vi.waitFor(() => expect(api.getInstallation.mock.calls.length).toBeGreaterThan(lectures))
  })

  it('409 « la date a changé » : la phrase du serveur est dite et l’état relu', async () => {
    const phrase = 'La date de pose a changé : elle est maintenant le 24/12/2026. Rechargez la page.'
    api.getConfirmationDatePose = vi.fn(() => Promise.resolve({ data: A_CONFIRMER }))
    api.confirmerDatePose = vi.fn(() => Promise.reject({ response: { status: 409, data: { detail: phrase } } }))
    ouvrir()
    await vi.waitFor(() => expect(vus.pret?.confirmation).toEqual(A_CONFIRMER))
    act(() => { vus.pret.onConfirmer() })
    await userEvent.click(await screen.findByRole('button', { name: 'Oui, il a confirmé' }))
    await vi.waitFor(() => expect(vus.pret.refus).toBe(phrase))
    expect(api.getConfirmationDatePose.mock.calls.length).toBeGreaterThan(1)
  })
})

describe('Verdict 1 du lot 3 — héros, technicien, saisie retenue', () => {
  const ACTION = { cle: 'confirmer_pose', libelle: 'Confirmer la pose avec M. Bennani', detail: 'Sa réponse manque encore.', geste: 'confirmer_pose' }
  const POSE = { id: 9, type_intervention: 'pose', annulee: false, date_prevue: '2026-12-23' }

  it('« confirmer la pose » : le rappel est montré avec la page de suivi, puis WhatsApp par le lien du serveur', async () => {
    api.getLienClientIntervention = vi.fn(() => Promise.resolve({ data: { token: 't', url: 'https://exemple.test/intervention/t' } }))
    api.getLienWhatsappChantier = vi.fn(() => Promise.resolve({ data: { wa_url: 'https://wa.me/212600000000?text=x' } }))
    const ouvrirWa = vi.spyOn(window, 'open').mockImplementation(() => null)
    ouvrir({ servi: { ...detail, prochaine_action: ACTION, interventions: [{ ...POSE, id: 8, annulee: true }, POSE] } })
    expect(await screen.findByText('Confirmer la pose avec M. Bennani')).toBeInTheDocument()
    expect(screen.getByText('Sa réponse manque encore.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le rappel par WhatsApp' }))
    const apercu = await screen.findByText(/est prévue le mercredi 23 décembre.*https:\/\/exemple\.test\/intervention\/t/)
    expect(api.getLienClientIntervention).toHaveBeenCalledWith(9)
    expect(api.getLienWhatsappChantier).toHaveBeenCalledWith(101, apercu.textContent)
    expect(ouvrirWa).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrirWa).toHaveBeenCalledWith('https://wa.me/212600000000?text=x', '_blank', 'noopener')
    ouvrirWa.mockRestore()
  })

  describe('FID6-3 — Aujourd’hui dit la pose à déplacer', () => {
    const servi = { ...detail, prochaine_action: { ...ACTION, geste: 'envoyer_rappel_whatsapp' } }
    const lignes = documentContrat('installations', 'chantiers_aujourdhui')
    afterEach(() => { delete api.getChantiersAujourdhui })
    const aujourdhui = (a_regler) => { api.getChantiersAujourdhui = vi.fn(() => Promise.resolve({ data: { a_regler } })) }

    it.each([['exemple_ligne_pose_a_deplacer', 'installation_id', 'Replanifier et prévenir'], ['exemple_ligne_conflit', 'installation_ids', 'Régler le conflit au planning']])(
      '%s : la raison est dite, le planning remplace le rappel', async (cle, champ, titre) => {
        aujourdhui([{ ...lignes[cle], [champ]: champ === 'installation_ids' ? [7, 101] : 101 }])
        ouvrir({ servi })
        expect(await screen.findByText(lignes[cle].detail)).toBeInTheDocument()
        expect(screen.getByText(titre)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toBeNull()
        await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le planning' }))
        // Delta 9 (D4) — un conflit ouvre le planning sur SON jour ; sans jour servi, la semaine courante.
        const jour = lignes[cle].conflit?.date
        expect(screen.getByTestId('ou').textContent).toBe(jour ? `/planification?jour=${jour}&chantier=101` : '/planification')
      })

    it('D4 — conflit servi par la fiche : « Ouvrir le planning » porte le jour du conflit', async () => {
      ouvrir({ servi: { ...detail, prochaine_action: { cle: 'regler_conflit', libelle: 'Régler le conflit au planning', detail: 'Conflit vendredi : Équipe Karim aussi sur ZQ Alpha.', geste: 'ouvrir_planning', jour: '2027-01-01' } } })
      await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir le planning' }))
      expect(screen.getByTestId('ou').textContent).toBe('/planification?jour=2027-01-01&chantier=101')
    })

    it('la ligne d’un AUTRE chantier ne change rien ; sans rappel à offrir, aucune lecture', async () => {
      aujourdhui([lignes.exemple_ligne_pose_a_deplacer])
      ouvrir({ servi })
      expect(await screen.findByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toBeInTheDocument()
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toBeEnabled())
      cleanup(); aujourdhui([])
      ouvrir({ servi: { ...detail, prochaine_action: { cle: 'terminer_pose', libelle: 'Terminer la pose', geste: null } } })
      await screen.findByText('Terminer la pose')
      expect(api.getChantiersAujourdhui).not.toHaveBeenCalled()
    })

    it('maquette : « Il n’a pas encore répondu au message du … » quand le fil porte ce message, jamais sans', async () => {
      const detailServi = "Tout est prêt de notre côté. Pose du 23 déc. : le client n'a pas encore confirmé."
      const phrase = (fil) => detailAvecMessage(detailServi, fil)
      const message = (date) => ({ entrees: [{ genre: 'message_client', date_heure: `${date}T16:05:00+01:00` }] })
      expect(phrase({ entrees: [] })).toBe(detailServi)
      expect(phrase(null)).toBe(detailServi)
      expect(phrase(message('2020-11-16'))).toBe("Tout est prêt de notre côté. Il n'a pas encore répondu au message du 16 nov.")
      expect(phrase(message(todayLocalIso()))).toBe(`Tout est prêt de notre côté. Il n'a pas encore répondu au message du ${dateCourte(todayLocalIso()).split(' ')[0]}.`)
      expect(detailAvecMessage('Pose du 23 déc. : le client propose plutôt le 27 déc., à confirmer avec lui.', message('2026-12-16'))).toMatch(/propose plutôt/)
    })
  })

  it('client opposé APRÈS l’ouverture de la fiche (409 au clic) : la phrase du serveur est dite, aucun aperçu', async () => {
    api.getLienWhatsappChantier = vi.fn(() => Promise.reject({ response: { status: 409, data: { detail: 'Ce client ne veut plus être contacté.' } } }))
    ouvrir({ servi: { ...detail, prochaine_action: ACTION, interventions: [] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Envoyer le rappel par WhatsApp' }))
    expect(await screen.findByText('Ce client ne veut plus être contacté.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).toBeNull()
  })

  it('T1 — `peut_modifier` faux : la confirmation est lue sans coche (« N sur M » commun), jamais les photos à relire', async () => {
    const servie = exempleContrat('installations', 'chantier_confirmation_date_pose', 'exemple_a_confirmer')
    api.getConfirmationDatePose = vi.fn(() => Promise.resolve({ data: { ...servie, peut_confirmer: false } }))
    api.getPhotosClientChantier = vi.fn(() => Promise.reject({ response: { status: 404 } }))
    ouvrir({ servi: { ...detail, peut_modifier: false, prochaine_action: { ...ACTION, geste: null } } })
    await screen.findByTestId('bloc-pret')
    expect(screen.queryByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toBeNull()
    expect(screen.getByText('À faire par le bureau : il appelle ou écrit au client.')).toBeInTheDocument()
    await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve() })
    expect(api.getConfirmationDatePose).toHaveBeenCalled()
    await vi.waitFor(() => expect(vus.pret.confirmation).toEqual({ ...servie, peut_confirmer: false }))
    expect(api.getPhotosClientChantier).not.toHaveBeenCalled()
  })

  it('RF-4 — sans le droit servi (`peut_lire_confirmation`), aucun appel à la confirmation ; avec, l’appel part', async () => {
    api.getConfirmationDatePose = vi.fn(() => Promise.reject({ response: { status: 403 } }))
    const attendre = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve() })
    ouvrir({ servi: { ...detail, peut_lire_confirmation: false } })
    await screen.findByTestId('bloc-pret')
    await attendre()
    expect(api.getConfirmationDatePose).not.toHaveBeenCalled()
    cleanup()
    ouvrir({ servi: { ...detail, peut_lire_confirmation: true } })
    await vi.waitFor(() => expect(api.getConfirmationDatePose).toHaveBeenCalledWith(101))
  })

  it('« Terminer la pose » : l’écran dit qui agit, jamais un bouton WhatsApp', async () => {
    ouvrir({ servi: { ...detail, prochaine_action: { cle: 'terminer_pose', libelle: 'Terminer la pose', detail: null, geste: null } } })
    expect(await screen.findByText('À faire sur place, par l’équipe de pose.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Écrire sur WhatsApp' })).toBeNull()
  })

  it('conflit d’équipe du jour : la fiche dit la phrase d’Aujourd’hui en tête et sous « Régler le conflit au planning »', async () => {
    const { detail: phrase } = documentContrat('installations', 'chantiers_aujourdhui').exemple_ligne_conflit
    ouvrir({ servi: { ...detail, retard: null, etat_fiche: { niveau: 'a_regler', libelle: phrase.replace(/\.$/, '') },
      prochaine_action: { cle: 'regler_conflit', libelle: 'Régler le conflit au planning', detail: phrase, geste: 'ouvrir_planning' } } })
    await screen.findByTestId('bloc-fil')
    const etat = document.querySelector('.ch-bandeau .cte-etat')
    expect(etat.textContent).toBe(`à régler : ${phrase.replace(/\.$/, '')}`)
    expect(etat).toHaveClass('cte-etat--a_regler')
    expect(screen.getByText('Régler le conflit au planning')).toBeInTheDocument()
    expect(screen.getByText(phrase)).toBeInTheDocument()
  })

  it('un geste SERVI a toujours son bouton, même quand la fiche ne se modifie pas', async () => {
    api.getLienWhatsappChantier = vi.fn(() => Promise.resolve({ data: { wa_url: 'https://wa.me/212600000000?text=' } }))
    ouvrir({ servi: { ...detail, peut_modifier: false, prochaine_action: { ...ACTION, geste: 'envoyer_rappel_whatsapp' } } })
    expect(await screen.findByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toBeInTheDocument()
    expect(screen.queryByText(/À faire par le bureau/)).toBeNull()
  })

  it('G5 — une note tapée dans le fil retient Échap : « Rester » garde la fiche ouverte', async () => {
    const { onClose } = ouvrir()
    await screen.findByTestId('bloc-fil')
    act(() => { vus.fil.onSaisie(true) })
    await userEvent.keyboard('{Escape}')
    await userEvent.click(await screen.findByRole('button', { name: 'Rester' }))
    expect(onClose).not.toHaveBeenCalled()
    act(() => { vus.fil.onSaisie(false) })
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('G5 — Échap ferme d’abord le menu « ··· », puis la fiche', async () => {
    const { onClose } = ouvrir()
    await screen.findByTestId('bloc-fil')
    const menu = screen.getByRole('button', { name: /^Autres actions/ })
    await userEvent.click(menu)
    await userEvent.keyboard('{Escape}')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  const DEPUIS_ACCUEIL = { pathname: '/chantiers', search: `?id=${LIGNE.id}`, state: { retour: '/chantiers/aujourdhui' } }

  it('ouverte depuis « Aujourd’hui » : Échap et le retour y ramènent', async () => {
    const { onClose } = ouvrir({ entree: DEPUIS_ACCUEIL })
    await screen.findByTestId('bloc-fil')
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.getByTestId('ou')).toHaveTextContent(/^\/chantiers\/aujourdhui$/))
    cleanup()
    ouvrir({ entree: DEPUIS_ACCUEIL })
    await screen.findByTestId('bloc-fil')
    const retour = screen.getByRole('link', { name: 'Retour à l’écran précédent' })
    expect(retour).toHaveAttribute('href', '/chantiers/aujourdhui')
    await userEvent.click(retour)
    await vi.waitFor(() => expect(screen.getByTestId('ou')).toHaveTextContent(/^\/chantiers\/aujourdhui$/))
    expect(onClose).not.toHaveBeenCalled()
  })

  it.each([
    ['sans origine', { ...DEPUIS_ACCUEIL, state: null }],
    ['origine d’une autre fiche', { ...DEPUIS_ACCUEIL, search: '?id=7' }],
    ['ouverte sur le planning', { ...DEPUIS_ACCUEIL, pathname: '/planification' }],
    ['adresse extérieure', { ...DEPUIS_ACCUEIL, state: { retour: '//ailleurs.example' } }],
  ])('%s : la fermeture d’avant, inchangée', async (_nom, entree) => {
    const { onClose } = ouvrir({ entree })
    await screen.findByTestId('bloc-fil')
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('pose commencée : « pose depuis le 23 déc. · jour 2 sur 4 » ; « Replanifier » dans l’en-tête, sans date passée préremplie', async () => {
    const commencee = { ...detail.equipe_pose, commencee: true, jour: { n: 2, total: 4 } }
    ouvrir({ servi: { ...detail, statut: 'en_cours', equipe_pose: commencee }, auth: { role: 'responsable', permissions: [] } })
    const bouton = await screen.findByRole('button', { name: 'Replanifier la pose' })
    expect(bouton.closest('.ch-bandeau')).not.toBeNull()
    expect(document.querySelector('.ch-frise__sous').textContent)
      .toBe(`étape 4 sur 7 · pose depuis le 23 déc. · jour 2 sur 4, ${detail.equipe_pose.equipe_nom}`)
    await userEvent.click(bouton)
    expect(await screen.findByLabelText('Date de pose')).toHaveValue('')
  })

  it('pose commencée sans pose aujourd’hui : le début seul, aucun rang inventé', async () => {
    ouvrir({ servi: { ...detail, statut: 'en_cours', equipe_pose: { ...detail.equipe_pose, commencee: true, jour: null } } })
    await vi.waitFor(() => expect(document.querySelector('.ch-frise__sous')?.textContent).toMatch(/pose depuis le 23 déc\., /))
  })

  it('onglet Jalons : les réserves ouvertes sont annoncées, pas les retirées', async () => {
    api.getReservesChantier = vi.fn(() => Promise.resolve({ data: [
      { id: 1, statut: 'ouverte', retrait: null }, { id: 2, statut: 'ouverte', retrait: null },
      { id: 3, statut: 'ouverte', retrait: { motif: 'doublon' } }, { id: 4, statut: 'levee', retrait: null },
    ] }))
    ouvrir()
    await screen.findByTestId('bloc-fil')
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
    expect(await screen.findByRole('tab', { name: 'Jalons 2 réserves ouvertes' })).toBeInTheDocument()
  })

  it('« Ouvrir tout le détail » amène le détail à l’écran', async () => {
    const vers = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = vers
    try {
      ouvrir()
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
      await vi.waitFor(() => expect(vers).toHaveBeenCalled())
      expect(vers.mock.contexts[0]).toHaveAttribute('id', 'ch-tout-le-detail')
    } finally { Element.prototype.scrollIntoView = avant }
  })

  it('n° de série tapé sans cocher : changer d’onglet ou fermer avertit', async () => {
    for (const lecture of ['getEtapesChantier', 'getRecette', 'getPackRemise']) api[lecture] = vi.fn(() => Promise.resolve({ data: null }))
    api.getChecklist = vi.fn(() => Promise.resolve({ data: { completion: 0, items: [
      { id: 1, cle: 'pan', libelle: 'Panneaux posés', fait: false, capture_serie: true, photos_count: 0 }] } }))
    const { onClose } = ouvrir()
    await screen.findByTestId('bloc-fil')
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
    await userEvent.click(screen.getByRole('tab', { name: /^Jalons/ }))
    expect(screen.getByText('Un numéro de série s’enregistre quand vous cochez son étape.')).toBeInTheDocument()
    const champ = await screen.findByPlaceholderText(/^N° de série/)
    await userEvent.type(champ, 'SN-1')
    await userEvent.click(screen.getByRole('tab', { name: /^Interventions/ }))
    expect(await screen.findByText(/Le numéro de série tapé n’est pas enregistré/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Rester' }))
    expect(screen.getByPlaceholderText(/^N° de série/)).toHaveValue('SN-1')
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitter' }))
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  // ACHT1512 — l'exemple de contrat de la CARTE, servi à la fiche sous `etat_fiche`.
  it.each(['exemple', 'exemple_equipe_a_choisir_sans_materiel', 'exemple_manque', 'exemple_en_retard'])(
    'carte et fiche : même phrase, même niveau (%s)', async (variante) => {
      const carte = reponseContrat('installations', 'chantiers_liste_carte', variante).data
      const { container } = render(<EtatCarte carte inst={carte} />)
      const attendu = container.querySelector('.cte-etat')
      const [phrase, classe] = [attendu.textContent, attendu.className]
      expect(classe).toBe(`cte-etat cte-etat--${carte.etat_carte.niveau}`)
      cleanup()
      ouvrir({ servi: { ...detail, retard: carte.retard, etat_fiche: carte.etat_carte } })
      await screen.findByTestId('bloc-fil')
      const lu = document.querySelector('.ch-bandeau .cte-etat')
      expect(lu.textContent).toBe(phrase)
      expect(lu.className).toBe(classe)
      expect(screen.queryByText("À l'heure")).toBeNull()
    })

  it('pendant le chargement : « Chargement… », aucun verdict ; détail illisible : l’état de la ligne de liste', async () => {
    let refuser
    ouvrir({ lireDetail: () => new Promise((_ok, ko) => { refuser = ko }), ligne: { ...LIGNE, retard: { en_retard: false, jours: null }, etat_carte: { niveau: 'a_regler', libelle: 'Acompte attendu' } } })
    const entete = await vi.waitFor(() => { const e = document.querySelector('.ch-bandeau'); expect(e).not.toBeNull(); return e })
    expect(within(entete).getByText('Chargement…')).toHaveAttribute('data-ton', 'neutre')
    expect(within(entete).queryByText("À l'heure")).toBeNull()
    await act(async () => { refuser(new Error('panne')) })
    expect(await within(entete).findByText('Acompte attendu')).toBeInTheDocument()
    expect(within(entete).queryByText("À l'heure")).toBeNull()
  })

  it('F-6 — les réserves ouvertes sont nommées dans Jalons', async () => {
    api.getReservesChantier = vi.fn(() => Promise.resolve({ data: [
      { id: 1, description: 'Goulotte à refixer', statut: 'ouverte', retrait: null, bloquante: true, date_echeance: '2026-12-28' },
      { id: 2, description: 'Doublon', statut: 'ouverte', retrait: { motif: 'x' } }] }))
    for (const lecture of ['getEtapesChantier', 'getRecette', 'getPackRemise']) api[lecture] = vi.fn(() => Promise.resolve({ data: null }))
    ouvrir()
    await screen.findByTestId('bloc-fil')
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Jalons 1 réserve ouverte' }))
    const liste = screen.getByRole('region', { name: 'Réserves ouvertes' })
    expect(liste).toHaveTextContent('Goulotte à refixer')
    expect(liste).toHaveTextContent('bloquante · à lever pour le 28 déc.')
    expect(liste).not.toHaveTextContent('Doublon')
  })

  describe('au téléphone', () => {
    const mm = window.matchMedia
    beforeEach(() => { window.matchMedia = (q) => ({ matches: /max-width/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) })
    afterEach(() => { window.matchMedia = mm })
    const EN_POSE = { ...detail, statut: 'en_cours', equipe_pose: { ...detail.equipe_pose, commencee: true, jour: null },
      interventions: [{ ...POSE, id: 7, date_prevue: '2099-01-05', statut: 'a_preparer' }, { ...POSE, id: 6, statut: 'terminee' }] }

    it('F-3 — « … » garde « Replanifier la pose » : la journée à faire, même route que le bureau, refus dit', async () => {
      api.planifierPose = vi.fn().mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Équipe Hamza est prise ce jour-là.' } } }).mockResolvedValueOnce({ data: {} })
      ouvrir({ servi: EN_POSE, auth: { role: 'responsable', permissions: ['installation_gerer', 'intervention_gerer'] } })
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: /^Autres actions/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      const champ = await screen.findByLabelText('Nouvelle date')
      expect(champ).toHaveValue('2099-01-05')
      await userEvent.clear(champ)
      await userEvent.type(champ, '2099-01-08')
      const lectures = api.getInstallation.mock.calls.length
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer la date' }))
      expect(await screen.findByText('Équipe Hamza est prise ce jour-là.')).toBeInTheDocument()
      expect(api.planifierPose).toHaveBeenCalledWith(101, { date_pose_prevue: '2099-01-08' })
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer la date' }))
      await vi.waitFor(() => expect(screen.queryByLabelText('Nouvelle date')).toBeNull())
      expect(api.getInstallation.mock.calls.length).toBeGreaterThan(lectures)
    })

    it('F-3 — chantier que la fiche ne laisse pas modifier : pas de « Replanifier »', async () => {
      ouvrir({ servi: { ...EN_POSE, peut_modifier: false }, auth: { role: 'responsable', permissions: ['installation_gerer', 'intervention_gerer'] } })
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: /^Autres actions/ }))
      expect(screen.queryByRole('button', { name: 'Replanifier la pose' })).toBeNull()
    })

    // Le drapeau du CHANTIER : c'est la route `planifier-pose` que ce geste appelle, pas celle de la journée.
    it.each([[false, 0], [true, 1], [undefined, 1]])('« … » suit `ecritures.planifier_pose` (%s)', async (planifier_pose, n) => {
      ouvrir({ servi: { ...EN_POSE, ecritures: { planifier_pose } }, auth: { role: 'responsable', permissions: ['installation_gerer', 'intervention_gerer'] } })
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: /^Autres actions/ }))
      expect(screen.queryAllByRole('button', { name: 'Replanifier la pose' })).toHaveLength(n)
    })

    it('F-7 — le pied collé ne porte que « Fermer » et « Mettre à jour » ; les autres gestes restent au-dessus', async () => {
      ouvrir()
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
      const pied = document.querySelector('.ch-fiche__actions')
      expect([...pied.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Fermer', 'Mettre à jour'])
      expect(within(document.querySelector('.ch-fiche__gestes')).getByRole('button', { name: 'Annuler le chantier' })).toBeInTheDocument()
    })
  })

  it('F-10 — Replanifier une pose commencée part de la journée encore à faire', async () => {
    ouvrir({ servi: { ...detail, statut: 'en_cours', equipe_pose: { ...detail.equipe_pose, commencee: true, jour: null },
      interventions: [{ ...POSE, id: 7, date_prevue: '2099-01-05', statut: 'a_preparer' }] }, auth: { role: 'responsable', permissions: [] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByLabelText('Date de pose')).toHaveValue('2099-01-05')
  })

  // La vraie feuille est posée dans la page : on lit le style CALCULÉ des éléments rendus.
  // jsdom n'applique ni `@media` ni `::before` : ombres de la colonne et cible de 44 px se jugent à l'écran.
  describe('avec la feuille de la fiche', () => {
    let feuille
    beforeEach(() => {
      feuille = document.createElement('style')
      feuille.textContent = readFileSync('src/styles/chantiers/62-fiche.css', 'utf8')
      document.head.append(feuille)
    })
    afterEach(() => feuille.remove())

    it('T3-F1, T3-F4 : l’adresse longue du rappel se coupe et défile dans son cadre ; la fiche passe sous le voile', async () => {
      const longue = `https://exemple.test/intervention/${'eyJhbGciOiJIUzI1NiJ9'.repeat(10)}`
      api.getLienClientIntervention = vi.fn(() => Promise.resolve({ data: { token: 't', url: longue } }))
      api.getLienWhatsappChantier = vi.fn(() => Promise.resolve({ data: { wa_url: 'https://wa.me/212600000000?text=x' } }))
      ouvrir({ servi: { ...detail, prochaine_action: ACTION, interventions: [POSE] } })
      await userEvent.click(await screen.findByRole('button', { name: 'Envoyer le rappel par WhatsApp' }))
      const message = await screen.findByText((texte) => texte.includes(longue))
      expect(getComputedStyle(message).overflowWrap).toBe('anywhere')
      expect(getComputedStyle(message).overflowY).toBe('auto')
      expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ne pas envoyer' })).toBeInTheDocument()
      expect(getComputedStyle(document.querySelector('.ch-fiche-dialogue')).zIndex).toBe('var(--z-overlay)')
    })

    it('« À l’heure » dans l’entête : une coche à la place du point, au corps de l’entête', async () => {
      const cartes = document.createElement('style')
      cartes.textContent = readFileSync('src/styles/chantiers/63-tous-les-chantiers.css', 'utf8')
      document.head.prepend(cartes)
      ouvrir({ servi: { ...detail, etat_fiche: { niveau: 'tout_va_bien', libelle: 'À l’heure' } } })
      await screen.findByTestId('bloc-fil')
      const etat = document.querySelector('.ch-bandeau .cte-etat--tout_va_bien')
      expect(getComputedStyle(etat.querySelector('.cte-forme')).display).toBe('none')
      expect(getComputedStyle(etat).fontSize).not.toBe('13px')
      expect(getComputedStyle(etat).fontWeight).not.toBe('600')
      cartes.remove()
    })

    it('T3-F9 : la case de la liste de contrôle n’est pas étirée à la hauteur des boutons', async () => {
      api.getChecklist = vi.fn(() => Promise.resolve({ data: { completion: 0, items: [
        { id: 1, cle: 'pan', libelle: 'Panneaux posés', fait: false, photos_count: 0 }] } }))
      for (const lecture of ['getEtapesChantier', 'getRecette', 'getPackRemise']) api[lecture] = vi.fn(() => Promise.resolve({ data: null }))
      ouvrir()
      await screen.findByTestId('bloc-fil')
      await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
      const onglet = screen.getByRole('tab', { name: /^Jalons/ })
      await userEvent.click(onglet)
      expect(getComputedStyle(onglet).minHeight).toBe('var(--ch-cible)')
      expect(getComputedStyle((await screen.findAllByRole('checkbox'))[0]).minHeight).not.toBe('var(--ch-cible)')
    })
  })

  it.each([[true, 1], [false, 0]])('P45-07 — « Ouvrir le planning » suit le droit d’agir sur le chantier (peut_modifier %s)', async (peut_modifier, n) => {
    ouvrir({ servi: { ...detail, peut_modifier, prochaine_action: { cle: 'poser', libelle: 'Poser le 23 déc.', detail: null, geste: 'ouvrir_planning' } },
      auth: { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] } })
    await screen.findByTestId('bloc-fil')
    expect(screen.getByRole('dialog')).toHaveTextContent('Poser le 23 déc.')
    expect(screen.queryAllByRole('button', { name: 'Ouvrir le planning' })).toHaveLength(n)
  })

  describe('tours 6 à 8 — contact du client : la réponse servie avec le chantier, jamais le numéro seul', () => {
    const MOTIF = 'Contact refusé : la personne a demandé à ne plus être contactée'
    const CODES = ['installation_voir', 'installation_gerer', 'intervention_gerer']
    const { telephone } = detail.client_site
    const servi = (site) => ({ ...detail, contact_site_telephone: telephone, client_site: { ...detail.client_site, ...site },
      prochaine_action: { cle: 'donner_nouvelles', libelle: 'Donner des nouvelles', detail: null, geste: 'donner_nouvelles' } })
    const OPPOSE = { peut_appeler: false, motif: MOTIF }
    const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: CODES }
    const contact = () => vus.client.contact
    const liensDeContact = () => document.querySelectorAll('a[href^="tel:"], a[href*="wa.me"]')

    // Chaque rôle du registre, avec ses codes réels. Le numéro n'est servi à personne (ACHT1923) ; le champ saisi par le bureau l'est encore.
    const ROLES = JSON.parse(readFileSync('../backend/django_core/apps/roles/golden/registre_permissions.json', 'utf8'))
      .registres_roles.CANONICAL_SYSTEM_ROLES
    it('le registre porte bien les rôles attendus', () => {
      expect(ROLES.map(([nom]) => nom)).toEqual(expect.arrayContaining(['Directeur', 'Admin Ventes', 'Commercial', 'Technicien responsable', 'Technicien']))
    })
    it.each(ROLES.flatMap(([nom, codes]) => ['admin', 'responsable', 'normal'].map((palier) => [nom, palier, codes])))('client opposé, rôle %s (palier %s) : le motif servi, aucun renvoi, aucun lien tel: ni wa.me', async (nom, palier, codes) => {
      const saisi = nom === 'Technicien' ? null : telephone
      ouvrir({ servi: { ...servi({ ...OPPOSE, telephone: null }), contact_site_telephone: saisi, peut_modifier: codes.includes('installation_gerer') && nom !== 'Technicien' },
        auth: { role: palier, role_nom: nom, permissions: codes } })
      await vi.waitFor(() => expect(contact()?.motif).toBe(MOTIF))
      expect(contact()).toMatchObject({ present: true, appeler: null, whatsapp: null, refus: MOTIF })
      expect(vus.fil.enTete.props.refusContact).toBe(MOTIF)
      expect(screen.getAllByText(MOTIF).length).toBeGreaterThan(0)
      expect(document.body).not.toHaveTextContent(/fiche commerciale/)
      expect(screen.queryByRole('button', { name: 'Écrire sur WhatsApp' })).toBeNull()
      expect(liensDeContact()).toHaveLength(0)
    })

    it.each(ROLES)('client joignable, rôle %s : les deux gestes sont ouverts, sans autre appel au serveur', async (nom, codes) => {
      api.getLienWhatsappChantier = vi.fn()
      ouvrir({ servi: servi({ peut_appeler: true, motif: null }), auth: { role: 'normal', role_nom: nom, permissions: codes } })
      await vi.waitFor(() => expect(contact()?.appeler).toBe(`tel:${telephone}`))
      expect(contact()).toMatchObject({ whatsapp: expect.any(Function), motif: null, refus: null })
      expect(api.getLienWhatsappChantier).not.toHaveBeenCalled()
    })

    it.each([
      ['Maison Opposée', OPPOSE, { appeler: null, whatsapp: null, refus: MOTIF }],
      ['Maison Sans Nouvelle', { peut_appeler: true, motif: null }, { appeler: `tel:${telephone}`, whatsapp: expect.any(Function), refus: null }],
    ])('D-CHL5-5 — fiche de « %s », neuf jours sans nouvelle : seul le refus ferme le contact, jamais le silence', async (client_nom, site, attendu) => {
      ouvrir({ servi: { ...servi(site), client_nom, sans_nouvelle_jours: 9 }, auth: DIRECTEUR })
      await vi.waitFor(() => expect(contact()).toMatchObject(attendu))
    })

    it('numéro sans WhatsApp possible : l’appel reste, WhatsApp est fermé avec son motif', async () => {
      ouvrir({ servi: servi({ telephone: '1234', peut_appeler: true, motif: null }), auth: DIRECTEUR })
      await vi.waitFor(() => expect(contact()?.appeler).toBe('tel:1234'))
      expect(contact()).toMatchObject({ whatsapp: null, refus: null, motif: expect.stringContaining('WhatsApp') })
    })

    const appuyer = async (lien) => {
      const onglet = { opener: window, location: { href: '' }, close: vi.fn() }
      const open = vi.spyOn(window, 'open').mockReturnValue(onglet)
      api.getLienWhatsappChantier = vi.fn(lien)
      ouvrir({ servi: servi({ peut_appeler: true, motif: null }), auth: DIRECTEUR })
      await userEvent.click(await screen.findByRole('button', { name: 'Écrire sur WhatsApp' }))
      expect(api.getLienWhatsappChantier).toHaveBeenCalledWith(101, '')
      open.mockRestore()
      return onglet
    }

    it('« Écrire sur WhatsApp » ouvre le lien rendu par le serveur', async () => {
      const onglet = await appuyer(() => Promise.resolve({ data: { wa_url: 'https://wa.me/212699999999' } }))
      await vi.waitFor(() => expect(onglet.location.href).toBe('https://wa.me/212699999999'))
      expect(contact()).toMatchObject({ motif: null, refus: null })
    })

    it('client opposé depuis l’ouverture de la fiche : le serveur refuse à l’appui, tous les gestes se ferment', async () => {
      const onglet = await appuyer(() => Promise.reject({ response: { status: 409, data: { detail: MOTIF } } }))
      await vi.waitFor(() => expect(contact()).toMatchObject({ appeler: null, whatsapp: null, motif: MOTIF, refus: MOTIF }))
      expect(onglet.close).toHaveBeenCalledTimes(1)
      expect(onglet.location.href).toBe('')
      expect(screen.queryByRole('button', { name: 'Écrire sur WhatsApp' })).toBeNull()
      expect(liensDeContact()).toHaveLength(0)
    })

    it('panne à l’appui : c’est dit, le geste reste possible', async () => {
      const onglet = await appuyer(() => Promise.reject({ response: { status: 500, data: {} } }))
      await vi.waitFor(() => expect(contact().motif).toBeTruthy())
      expect(onglet.close).toHaveBeenCalledTimes(1)
      expect(contact()).toMatchObject({ appeler: `tel:${telephone}`, whatsapp: expect.any(Function), refus: null })
    })

    it('`ecritures.lien_whatsapp` servi faux : l’appel reste, aucun geste WhatsApp', async () => {
      ouvrir({ servi: { ...servi({ peut_appeler: true, motif: null }), ecritures: { lien_whatsapp: false } }, auth: { ...DIRECTEUR, role: 'normal', role_nom: 'Technicien' } })
      await vi.waitFor(() => expect(contact()?.appeler).toBe(`tel:${telephone}`))
      expect(contact()).toMatchObject({ ecrire: false, whatsapp: null, motif: null, refus: null })
      expect(screen.queryByRole('button', { name: 'Écrire sur WhatsApp' })).toBeNull()
    })

    it.each([[undefined], [false], [null]])('garde absente ou muette (peut_appeler : %s) : gestes fermés, et c’est dit', async (peut_appeler) => {
      ouvrir({ servi: servi({ peut_appeler, motif: undefined }), auth: DIRECTEUR })
      await vi.waitFor(() => expect(contact()?.motif).toMatch(/^Vérification du contact impossible/))
      expect(contact()).toMatchObject({ appeler: null, whatsapp: null, refus: null })
      expect(liensDeContact()).toHaveLength(0)
    })
  })

  describe('T6-2 — « Renseigner le dossier réseau » mène au champ', () => {
    const DOSSIER = { cle: 'dossier_82_21', libelle: 'Renseigner le dossier réseau', detail: null, geste: null }
    const CODES = ['installation_voir', 'installation_gerer', 'intervention_gerer']

    it('Responsable : le bouton ouvre l’Aperçu, le statut du dossier défile à l’écran et reçoit le focus', async () => {
      const avant = Element.prototype.scrollIntoView
      const vers = vi.fn()
      Element.prototype.scrollIntoView = function defiler() { vers(this.id) }
      try {
        const points = detail.pret_a_poser.points.map((p) => (p.cle === 'dossier_82_21' ? { ...p, ok: false, valeur: 'à renseigner' } : p))
        ouvrir({ servi: { ...detail, dossier_statut: 'non_concerne', pret_a_poser: { ...detail.pret_a_poser, points }, prochaine_action: DOSSIER }, auth: { role: 'responsable', permissions: CODES } })
        // PLA6-M2 — la ligne « Prêt à poser ? » mène au même endroit.
        expect(await screen.findByRole('button', { name: 'Ouvrir le dossier réseau' })).toBeEnabled()
        act(() => vus.pret.onDossier())
        await vi.waitFor(() => expect(document.activeElement?.id).toBe('ch-dstatut'))
        document.activeElement.blur()
        await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir le dossier réseau' }))
        await vi.waitFor(() => expect(document.activeElement?.id).toBe('ch-dstatut'))
        expect(document.activeElement).toBeEnabled()
        // T7-4 — la valeur de départ se lit comme « Prêt à poser », jamais « Non concerné ».
        expect(document.activeElement).toHaveTextContent('À renseigner')
        expect(vers).toHaveBeenLastCalledWith('ch-dstatut')
      } finally { Element.prototype.scrollIntoView = avant }
    })

    it('Technicien : la phrase et qui agit, sans bouton vers un champ fermé', async () => {
      ouvrir({ servi: { ...detail, prochaine_action: DOSSIER, peut_modifier: false }, auth: { role: 'normal', role_nom: 'Technicien', permissions: CODES } })
      expect(await screen.findByText('Renseigner le dossier réseau')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ouvrir le dossier réseau' })).toBeNull()
      expect(vus.pret.onDossier).toBeUndefined()
      expect(screen.getByText('À faire par le responsable du chantier.')).toBeInTheDocument()
    })
  })

  describe('T10-1 — régime et statut du dossier : la réponse servie, jamais la valeur de départ', () => {
    const avec = (point, champs) => ({ ...detail, regime_8221: 'non_concerne', dossier_statut: 'non_concerne', ...champs,
      pret_a_poser: { ...detail.pret_a_poser, points: detail.pret_a_poser.points.map((p) => (p.cle === 'dossier_82_21' ? { ...p, ...point } : p)) } })
    const DIT = { ok: true, valeur: 'Non concerné' }
    const PAR_DEFAUT = { ok: false, valeur: 'à renseigner' }
    const lus = () => ['ch-regime', 'ch-dstatut'].map((id) => document.getElementById(id)?.textContent)
    const auth = { role: 'responsable', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] }

    it.each([
      ['dit', DIT, {}, ['Non concerné', 'Non concerné']],
      ['par défaut', PAR_DEFAUT, {}, ['À renseigner', 'À renseigner']],
      ['déclaration sans état', PAR_DEFAUT, { regime_8221: 'declaration_bt' }, ['Déclaration', 'À renseigner']],
    ])('%s', async (_cas, point, champs, attendu) => {
      ouvrir({ servi: avec(point, champs), auth })
      await vi.waitFor(() => expect(lus()).toEqual(attendu))
    })

    it('« Non concerné » choisi sur un dossier non renseigné est une vraie modification', async () => {
      ouvrir({ servi: avec(PAR_DEFAUT), auth })
      await vi.waitFor(() => expect(lus()).toEqual(['À renseigner', 'À renseigner']))
      await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
      document.getElementById('ch-dstatut').focus()
      await userEvent.keyboard('{Enter}')
      await userEvent.click(await screen.findByRole('option', { name: 'Non concerné' }))
      expect(lus()).toEqual(['À renseigner', 'Non concerné'])
      expect(screen.getByRole('button', { name: 'Mettre à jour' })).toHaveAttribute('data-modifie', 'oui')
      api.updateInstallation = vi.fn(() => Promise.resolve({ data: avec(DIT) }))
      await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
      await vi.waitFor(() => expect(api.updateInstallation).toHaveBeenCalled())
      expect(api.updateInstallation.mock.calls[0][1]).toEqual({ dossier_statut: 'non_concerne' })
    })
  })

  it('T6-3 — « sans nouvelle » : la phrase de la carte dans l’en-tête dès que le détail sert le nombre de jours', async () => {
    ouvrir({ servi: { ...detail, etat_fiche: { niveau: 'a_surveiller', libelle: 'Acompte reçu' }, sans_nouvelle_jours: 9 } })
    await vi.waitFor(() => expect(document.querySelector('.ch-bandeau__etat')).toHaveTextContent(/Client sans nouvelle depuis 9\sjours/))
    // Verdict 12, chantier 75 : la carte dit aussi ses réserves ouvertes, la fiche les dit au même endroit.
    cleanup()
    ouvrir({ servi: { ...detail, etat_fiche: { niveau: 'a_surveiller', libelle: 'Installé, réception pas encore faite' }, reserves_ouvertes: 2 } })
    await vi.waitFor(() => expect(document.querySelector('.ch-bandeau__etat')).toHaveTextContent(/Réception à faire.*2\sréserves ouvertes/))
  })

  it('T10-3 et F12-1 — horaires trop longs : une seule phrase, rien n’est envoyé ; les pièces du dossier renvoient à leur onglet', async () => {
    api.updateInstallation = vi.fn()
    ouvrir({ servi: detail })
    await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir tout le détail' }))
    fireEvent.change(screen.getByLabelText("Horaires d'accès"), { target: { value: 'x'.repeat(230) } })
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findAllByText(/^Horaires d'accès : 230 signes, 200 au plus\./)).toHaveLength(1)
    expect(api.updateInstallation).not.toHaveBeenCalled()
    expect(screen.getByText('Joignez les pièces du dossier dans l’onglet « Photos ».')).toBeInTheDocument()
  })

  it('T6-3 — réserves ouvertes : la seconde ligne de la carte est aussi dans l’en-tête dès que le détail la sert', async () => {
    ouvrir({ servi: { ...detail, etat_fiche: { niveau: 'a_surveiller', libelle: 'Réception à faire' }, reserves_ouvertes: 2 } })
    await vi.waitFor(() => expect(document.querySelector('.ch-bandeau__etat')).toHaveTextContent(/Réception à faire.*2\sréserves ouvertes/))
  })

  it('Admin Ventes (P46-05, P45-07) : aucun lien vers un planning où il ne place rien ; l’onglet Photos dit à qui les demander', async () => {
    ouvrir({ servi: { ...detail, prochaine_action: { cle: 'fixer_date_pose', libelle: 'Fixer la date de pose', detail: null, geste: 'fixer_date_pose' } },
      auth: { user: { portee: 'interne' }, role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'ventes_creer'] } })
    expect(await screen.findByText('Fixer la date de pose')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ouvrir le planning' })).toBeNull()
    expect(screen.getByText('À faire par le responsable du chantier.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir tout le détail' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Photos' }))
    expect(await screen.findByText(/réservées à l’équipe du chantier et au Directeur : demandez-les au responsable/)).toBeInTheDocument()
  })

  // `ecritures` : la réponse de la route pour CE compte. Faux = refus certain ; clé absente = serveur d'avant.
  describe('un geste que le serveur refusera n’est pas offert', () => {
    const DROITS = [['faux', { X: false }, false], ['vrai', { X: true }, true], ['clé absente', {}, true], ['sans réponse', undefined, true]]
    const cas = (cle) => DROITS.map(([nom, e, offert]) => [nom, e && ('X' in e ? { [cle]: e.X } : e), offert])

    it.each(cas('noter'))('note du fil (%s)', async (_nom, ecritures, offert) => {
      ouvrir({ servi: { ...detail, ecritures } })
      await screen.findByTestId('bloc-fil')
      expect(Boolean(vus.fil.onNoter)).toBe(offert)
      expect(vus.fil.onDeposer).toBeTypeOf('function')
    })

    it.each(cas('joindre'))('dépôt de fichier dans le fil (%s)', async (_nom, ecritures, offert) => {
      ouvrir({ servi: { ...detail, ecritures } })
      await screen.findByTestId('bloc-fil')
      expect(Boolean(vus.fil.onDeposer)).toBe(offert)
      expect(vus.fil.onNoter).toBeTypeOf('function')
    })

    it.each(cas('planifier_pose'))('« Replanifier la pose », à l’ordinateur (%s)', async (_nom, ecritures, offert) => {
      ouvrir({ servi: { ...detail, statut: 'en_cours', ecritures }, auth: { role: 'responsable', permissions: [] } })
      await screen.findByTestId('bloc-fil')
      expect(screen.queryAllByRole('button', { name: 'Replanifier la pose' })).toHaveLength(offert ? 1 : 0)
    })

    it.each(cas('lien_whatsapp'))('rappel par WhatsApp (%s) : sans le bouton, la phrase dit qui agit', async (_nom, ecritures, offert) => {
      ouvrir({ servi: { ...detail, ecritures, prochaine_action: ACTION } })
      expect(await screen.findByText(ACTION.libelle)).toBeInTheDocument()
      expect(screen.getByText(ACTION.detail)).toBeInTheDocument()
      expect(screen.queryAllByRole('button', { name: 'Envoyer le rappel par WhatsApp' })).toHaveLength(offert ? 1 : 0)
      expect(screen.queryAllByText('À faire par le bureau : il appelle ou écrit au client.')).toHaveLength(offert ? 0 : 1)
    })
  })
})
