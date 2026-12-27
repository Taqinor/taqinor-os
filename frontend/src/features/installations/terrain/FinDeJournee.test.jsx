// Nouveau fichier car : vue neuve (ACHT1361 — téléphone « Fin de journée »).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { render as rendreSeul, screen, within, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReactReduxContext } from 'react-redux'
import FinDeJournee from './FinDeJournee'
import { ConfirmContext } from '../../../providers/confirm-context'

// « Terminer la journée » demande une confirmation : ici, toujours acceptée.
const Accepte = ({ children }) => <ConfirmContext.Provider value={() => Promise.resolve(true)}>{children}</ConfirmContext.Provider>
const render = (ui) => rendreSeul(ui, { wrapper: Accepte })

vi.mock('../../../api/installationsApi', () => ({
  default: {
    noterMuet: vi.fn(() => Promise.resolve({ data: {} })),
    noterInterventionMuet: vi.fn(() => Promise.resolve({ data: {} })),
    retourDepotMuet: vi.fn(() => Promise.resolve({ data: {} })),
    getLienRapportIntervention: vi.fn(),
    // ACHT1903 — sans réponse du serveur, « Pour le client » n'est pas rendu.
    getPhotosClient: vi.fn(() => Promise.reject(new Error('non servi'))),
    choisirPhotosClient: vi.fn(),
    getHistoriqueMuet: vi.fn(() => Promise.resolve({ data: [] })),
    getInterventionHistoriqueMuet: vi.fn(() => Promise.resolve({ data: [] })),
    getPhotos: vi.fn(() => Promise.reject(new Error('non servi'))),
    getSafety: vi.fn(() => Promise.reject(new Error('non servi'))),
  },
}))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour', SERIAL: 'intervention.serial' },
  BINARY_OPS: { PHOTO_INTERVENTION: 'intervention.photo', CHOIX_PHOTOS_CLIENT: 'intervention.photos_client', MOT_POUR_DEMAIN: 'intervention.mot_demain' },
  laisserMot: async ({ chantier, corps, cle }) => (await import('../../../api/installationsApi')).default.noterMuet(chantier, corps, cle),
  filerMot: vi.fn(() => Promise.resolve()),
  filerChoixPhotos: vi.fn(() => Promise.resolve()),
  oublierChoixPhotos: vi.fn(() => Promise.resolve()),
  fieldOutbox: { pending: async () => file.ops }, binaryOutbox: { pending: async () => file.photos },
  withOfflineFallback: vi.fn((appel) => appel().then((data) => ({ queued: false, data }))),
}))
// C8 — la liste de préparation existante s'ouvre sur place (ses appels sont testés chez elle).
vi.mock('../InterventionFieldExecution', () => ({
  envoyerPhoto: vi.fn(() => Promise.resolve(true)),
  ImageChantier: ({ src }) => <img src={src} alt="" />,
  PreparationPanel: ({ intervention }) => <section aria-label="Liste de préparation">préparation {intervention.id}</section>,
}))
const fileHorsLigne = { online: false, pending: 2, pendingPhotos: 1, failed: [], flushing: false }
const etatFile = vi.hoisted(() => ({ courant: null }))
// Ce que le téléphone garde : les saisies et les photos en attente.
const file = vi.hoisted(() => ({ ops: [], photos: [] }))
vi.mock('../offline/useFieldOutbox', async () => {
  const { useEnvoisEnCours } = await import('../offline/envoisEnCours')
  return { useFieldOutbox: () => ({ enCours: useEnvoisEnCours(), ...etatFile.courant, flush: vi.fn() }) }
})

import installationsApi from '../../../api/installationsApi'
import { readCache } from '../../offlinesync/readCache'
import { filerChoixPhotos, filerMot, oublierChoixPhotos, withOfflineFallback } from '../offline/fieldOutbox'
import { notifyOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { suivreEnvoi } from '../offline/envoisEnCours'
import { etatJournee, finDeJourneeLe, journeeTermineeIci, noterJourneeTerminee, noterMotEnvoye } from './etatJournee'
import { etatJournee as deMaJournee } from '../../../pages/interventions/MaJourneePage'
import { envoyerPhoto } from '../InterventionFieldExecution'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const arret = (variante) => ({
  ...reponseContrat('installations', 'ma_tournee_journee', variante).data.stops[0],
  installation: 12, client_nom: 'Usine Atlas Plast', statut: 'sur_site', contact_site_telephone: '0661000000',
})
// L'exemple servi est celui d'un Technicien ; le bureau, lui, reçoit le lien du compte rendu.
const avecEcritures = (stop, plus) => ({ ...stop, ecritures: { ...stop.ecritures, ...plus } })
const duBureau = (stop) => avecEcritures(stop, { lien_rapport: true })
const DATE = reponseContrat('installations', 'ma_tournee_journee').data.date
// NEUF-C — le DERNIER jour de pose (ou un arrêt d'un jour) tente « Terminée ».
const dernierJour = (stop) => ({ ...stop, jour_chantier: { n: stop.jour_chantier.total, total: stop.jour_chantier.total } })

// ACHT1903 — forme du contrat `intervention_photos_client.json` (lot srv-terrain,
// commit « contrat d'abord ») : trois photos, une choisie, une déjà relue, une libre.
const photosClient = (extra = {}) => ({ data: {
  intervention: 31, max: 3, peut_choisir: true,
  photos: [
    { id: 9104, url: '/api/django/records/attachments/9104/download/', creneau: 'panneaux_en_pose', etat: 'choisie' },
    { id: 9103, url: '/api/django/records/attachments/9103/download/', creneau: 'cablage', etat: 'acceptee' },
    { id: 9102, url: '/api/django/records/attachments/9102/download/', creneau: '', etat: null },
    { id: 9101, url: '/api/django/records/attachments/9101/download/', creneau: 'coffret', etat: null },
  ],
  ...extra,
} })

beforeEach(async () => {
  vi.clearAllMocks()
  localStorage.clear()
  // La copie lue dans un cas ne sert pas au suivant.
  await readCache.vider()
  etatFile.courant = fileHorsLigne
  Object.assign(file, { ops: [], photos: [] })
  delete window.SpeechRecognition
})

describe('FinDeJournee (ACHT1361)', () => {
  it('le bilan servi se remplit seul ; null se lit « à renseigner » ; un seul bouton or', () => {
    // `panneaux_poses` est servi depuis le lot 3 (ACHT1517) : ici, le cas « pas de relevé » (null).
    const base = arret('exemple')
    const stop = { ...base, bilan_du_jour: { ...base.bilan_du_jour, panneaux_poses: null } }
    const b = stop.bilan_du_jour
    const { container } = render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(within(auj).getByText(String(b.photos))).toBeInTheDocument()
    expect(within(auj).getByText(`${Math.floor(b.duree_sur_site_min / 60)}`)).toBeInTheDocument()
    expect(within(auj).getByText(`${String(b.duree_sur_site_min % 60).padStart(2, '0')}`)).toBeInTheDocument()
    // ACHT1416 / fid-tel-2 : la check-list du jour seule (celle du chantier faisait doublon).
    // Rejeu 5 — les coches du jour sans « sur total » ; le seul « N sur M » est celui du chantier.
    expect(within(auj).getByText(/^Check-list/)).toHaveTextContent(
      `Check-list : ${stop.checklist.faits} sur ${stop.checklist.total}, dont ${b.checklist_jour.faits} aujourd'hui`)
    expect(within(auj).queryByText(`${b.checklist_jour.faits} sur ${b.checklist_jour.total}`)).toBeNull()
    // panneaux_poses : null servi → « à renseigner », jamais 0 ; series.total est servi (ACHT1414).
    expect(within(auj).getAllByText('à renseigner')).toHaveLength(1)
    expect(within(auj).getAllByText(/^Check-list/)).toHaveLength(1)
    expect(auj).not.toHaveTextContent('Check-list du chantier')
    // Tour 3 : le relevé du jour n'est plus dit, la ligne du total tient sur une ligne.
    expect(within(auj).getByText(String(b.series_total))).toBeInTheDocument()
    expect(container.querySelectorAll('.ch-fin__or')).toHaveLength(1)
    // ACHT1903 en attente : aucun choix de photos pour le client.
    expect(screen.queryByText(/choisissez|Le client reçoit/i)).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/MAD|DH|prix|marge/i)
  })

  it("durée null ⇒ aucune durée affichée ; aucun bloc d'envoi de photos au client", () => {
    render(<FinDeJournee stop={arret('exemple_sans_donnee')} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(within(auj).queryByText('sur site')).not.toBeInTheDocument()
    expect(auj.textContent).not.toMatch(/0\s*h\s*00/)
    expect(screen.queryByRole('region', { name: /Photos pour le client/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/choisissez|Le client reçoit/i)).not.toBeInTheDocument()
  })

  it('« Terminer la journée » : la note part au fil du chantier, le retour par la file hors ligne', async () => {
    const onTerminee = vi.fn()
    const stop = dernierJour(arret('exemple'))
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={onTerminee} />)
    expect(screen.getByRole('status')).toHaveTextContent("3 envois partiront dès qu'il y a du réseau")
    await userEvent.type(screen.getByLabelText("Note pour l'équipe de demain"), 'Reste la rangée nord.')
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(stop))
    expect(installationsApi.noterMuet).toHaveBeenCalledWith(12, 'Un mot pour demain : Reste la rangée nord.', expect.any(String))
    expect(withOfflineFallback).toHaveBeenCalledWith(expect.any(Function), 'intervention.retour', { intervention: stop.id })
    expect(installationsApi.retourDepotMuet).toHaveBeenCalledWith(stop.id)
    // fin-tel — confirmation visible, qui n'a pas l'air d'un bouton ; le mot parti reste en écho.
    const confirme = await screen.findByText('Journée terminée, envoyée.')
    expect(confirme.closest('button')).toBeNull()
    expect(confirme.closest('.ch-fin__confirme').querySelector('svg')).not.toBeNull()
    expect(screen.getByText('Votre mot pour demain : « Reste la rangée nord. »')).toBeInTheDocument()
    expect(screen.queryByLabelText("Note pour l'équipe de demain")).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Journée terminée/ })).toBeDisabled()
    // Un second appui n'envoie rien : UN noter, UN retour.
    await userEvent.click(screen.getByRole('button', { name: /Journée terminée/ }))
    expect(installationsApi.noterMuet).toHaveBeenCalledTimes(1)
    expect(installationsApi.retourDepotMuet).toHaveBeenCalledTimes(1)
  })

  it('fin-tel — « Tout est envoyé » se lit en état ok, jamais en couleur d’alerte', () => {
    etatFile.courant = { online: true, pending: 0, pendingPhotos: 0, failed: [], flushing: false }
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    const etat = screen.getByRole('status')
    expect(etat).toHaveTextContent('Tout est envoyé.')
    expect(etat).toHaveAttribute('data-etat', 'ok')
    expect(etat).not.toHaveAttribute('data-echec')
  })

  it('fin-tel — envois en attente : état « attente », pas « ok »', () => {
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    expect(screen.getByRole('status')).toHaveAttribute('data-etat', 'attente')
  })

  it('fin-tel — « Dicter » porte un libellé visible quand la dictée existe', () => {
    window.SpeechRecognition = function SpeechRecognition() {}
    const { container } = render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    const libelle = container.querySelector('.ch-fin__dictee-libelle')
    expect(libelle).not.toBeNull()
    expect(libelle).toHaveTextContent('Dicter')
    expect(within(container.querySelector('.ch-fin__dictee')).getByRole('button', { name: /Dicter/ })).toBeInTheDocument()
  })

  it('fin-tel — sans dictée : aucun micro (le libellé est masqué avec lui en CSS)', () => {
    const { container } = render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    expect(container.querySelector('.ch-fin__dictee button')).toBeNull()
  })

  it('fix-tel S2 — un double appui n’envoie qu’UN retour ; hors ligne : « Gardé sur le téléphone »', async () => {
    let finir
    installationsApi.retourDepotMuet.mockImplementationOnce(() => new Promise((ok) => { finir = ok }))
    withOfflineFallback.mockImplementationOnce((appel) => appel().then(() => ({ queued: true })))
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    const bouton = screen.getByRole('button', { name: /Terminer la journée/ })
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    await userEvent.click(bouton)
    finir({ data: {} })
    expect(await screen.findByText(/Journée terminée à \d\d:\d\d\. Gardé sur le téléphone, envoyé au retour du réseau\./)).toBeInTheDocument()
    expect(installationsApi.retourDepotMuet).toHaveBeenCalledTimes(1)
    expect(withOfflineFallback).toHaveBeenCalledTimes(1)
  })

  it('C8 — statut refusé (409) : jamais « Journée terminée, envoyée » ; ce qui est noté, ce qui ne l’est pas, et le geste', async () => {
    const raison = 'Confirmez « Tout est chargé » dans la liste de préparation avant de quitter « À préparer ».'
    const onTerminee = vi.fn()
      .mockResolvedValueOnce({ cible: 'terminee', applique: false, raison })
      .mockResolvedValueOnce({ cible: 'terminee', applique: true })
    const stop = { ...dernierJour(arret('exemple')), statut: 'a_preparer' }
    const { container } = render(<FinDeJournee stop={stop} date={DATE} indiceStatut={raison} onRetour={() => {}} onTerminee={onTerminee} />)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Retour au dépôt noté.')
    expect(alerte).toHaveTextContent(`n’est pas passée à « Terminée » : ${raison}`)
    expect(screen.queryByText('Journée terminée, envoyée.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Journée terminée/ })).not.toBeInTheDocument()
    // La raison n'est dite qu'une fois (pas de doublon avec l'indice de la page).
    expect(container.textContent.split(raison)).toHaveLength(2)
    // Le geste qui débloque : la liste de préparation existante, sur place.
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir la liste de préparation' }))
    expect(screen.getByRole('region', { name: 'Liste de préparation' })).toHaveTextContent(`préparation ${stop.id}`)
    expect(container.querySelectorAll('.ch-fin__or')).toHaveLength(1)
    // Puis on retente : l'appel repart de l'état AVANT le retour (la dérivation voit le retour).
    await userEvent.click(screen.getByRole('button', { name: /Terminer l’intervention/ }))
    expect(onTerminee).toHaveBeenLastCalledWith(expect.objectContaining({ id: stop.id, retour_depot_le: null }))
    expect(await screen.findByText('Journée terminée, envoyée.')).toBeInTheDocument()
    expect(installationsApi.retourDepotMuet).toHaveBeenCalledTimes(1)
  })

  it('C8 — rouverte après un refus (retour noté, statut encore « À préparer ») : rien ne dit « terminée »', () => {
    const stop = { ...dernierJour(arret('exemple')), statut: 'a_preparer', retour_depot_le: '2026-12-18T17:30:00Z', journee_terminee_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Retour au dépôt noté à \d\d:\d\d\. L’intervention n’est pas passée à « Terminée » : elle est encore « À préparer »\./)
    expect(screen.queryByRole('button', { name: /Journée terminée/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Terminer l’intervention/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Ouvrir la liste de préparation' })).toBeInTheDocument()
  })

  it('K5c — réseau coupé : « Terminer l’intervention » est grisé et expliqué avant le geste', () => {
    const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const stop = { ...dernierJour(arret('exemple')), statut: 'a_preparer', retour_depot_le: '2026-12-18T17:30:00Z', journee_terminee_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Terminer l’intervention/ })).toBeDisabled()
    expect(screen.getByText('Terminer l’intervention demande du réseau.')).toBeInTheDocument()
    reseau.mockRestore()
  })

  it('NEUF-C — jour intermédiaire (N < M) : retour noté, « Terminée » jamais tenté, aucun refus', async () => {
    const onTerminee = vi.fn().mockResolvedValue(null)
    const stop = arret('exemple')
    const { n, total } = stop.jour_chantier
    expect(n).toBeLessThan(total)
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={onTerminee} />)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(await screen.findByText('Journée terminée, envoyée. L’intervention reste ouverte.')).toBeInTheDocument()
    expect(installationsApi.retourDepotMuet).toHaveBeenCalledWith(stop.id)
    // La journée est relue (null), aucune dérivation vers « Terminée ».
    expect(onTerminee).toHaveBeenCalledWith(null)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('le dernier jour de pose')
  })

  it.each([
    ['', '2026-12-18T17:30:00Z'],
    [', noté avant l’heure d’arrivée', '2026-12-18T02:37:00Z'],
  ])('NEUF-C — jour intermédiaire rouvert après le retour%s : rien ne dit « pas passée à Terminée »', (_cas, fin) => {
    const stop = { ...arret('exemple'), arrivee_site_le: '2026-12-18T08:12:00Z', depart_depot_le: '2026-12-18T07:30:00Z', retour_depot_le: fin, journee_terminee_le: fin }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Journée terminée/ })).toBeDisabled()
  })

  it('NEUF-C — dernier jour refusé (photos manquantes) : le refus dit et le chemin pour compléter', async () => {
    const raison = 'Photos obligatoires manquantes avant « Terminée » : toiture.'
    const onTerminee = vi.fn().mockResolvedValue({ cible: 'terminee', applique: false, raison })
    const onCompleter = vi.fn()
    const stop = dernierJour(arret('exemple'))
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={onTerminee} onCompleter={onCompleter} />)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(`n’est pas passée à « Terminée » : ${raison}`)
    expect(onTerminee).toHaveBeenCalledWith(stop)
    await userEvent.click(screen.getByRole('button', { name: 'Compléter sur « Sur le toit »' }))
    expect(onCompleter).toHaveBeenCalledWith(stop)
  })

  it('fix-tel S2 — la note non partie reste dans le champ', async () => {
    installationsApi.noterMuet.mockRejectedValueOnce({ response: { status: 503, data: {} } })
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    await userEvent.type(screen.getByLabelText("Note pour l'équipe de demain"), 'Rangée nord')
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Le texte reste ici.')
    expect(screen.getByLabelText("Note pour l'équipe de demain")).toHaveValue('Rangée nord')
  })

  it('ACHT1414 / ACHT1408 C — total servi : « Au total : 148 sur 216, séries relevées », un constat coché', () => {
    const stop = arret('exemple')
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`Au total : ${stop.bilan_du_jour.series_total} sur ${stop.series.total}, séries relevées`)
    // Maquette TelPhotos : la ligne du total est un relevé fait (coche), pas un rond vide.
    const ligne = within(auj).getByText(/séries relevées/).closest('li')
    expect(ligne).toHaveAttribute('data-fait', 'true')
    expect(within(ligne).getByRole('img', { name: 'fait' })).toBeInTheDocument()
  })

  it.each([
    ['hiver, GMT', '2026-12-24T17:30:00Z', '17:30'],
    ['été 2026, encore UTC+1', '2026-07-15T17:30:00Z', '18:30'],
    ['été 2027, GMT toute l’année', '2027-07-15T17:30:00Z', '17:30'],
  ])('heure du Maroc (%s) : la même sur tout téléphone', async (_cas, instant, attendu) => {
    const stop = { ...arret('exemple'), statut: 'terminee', retour_depot_le: instant }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    expect(screen.getByText(`Retour au dépôt enregistré à ${attendu}.`)).toBeInTheDocument()
    await screen.findByText('Aucun mot laissé pour demain.')
  })

  it('rejeu P4-1 (défaut 12) — « 0 sur 17 séries relevées » : un tiret, jamais une coche verte', () => {
    const base = arret('exemple')
    const stop = { ...base, series: { jour: 0, faits: 0, total: 17 }, bilan_du_jour: { ...base.bilan_du_jour, series_jour: 0, series_total: 0 } }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const ligne = within(screen.getByRole('region', { name: "Aujourd'hui" })).getByText(/^Au total/).closest('li')
    expect(ligne).toHaveTextContent('Au total : 0 sur 17, série relevée')
    expect(ligne).not.toHaveAttribute('data-fait')
    expect(within(ligne).getByRole('img', { name: 'aucune série relevée' })).toHaveClass('lucide-minus')
  })

  it.each([
    ['rien n’était parti', 0, /Au total : 1 sur 17, série relevée, à envoyer/],
    ['deux déjà sur le serveur', 2, /Au total : 3 sur 17, séries relevées, dont 1 à envoyer/],
  ])('C09 — une série gardée sur le téléphone est comptée (%s)', async (_cas, envoyees, attendu) => {
    const base = arret('exemple')
    const stop = { ...base, series: { jour: envoyees, faits: envoyees, total: 17 }, bilan_du_jour: { ...base.bilan_du_jour, series_jour: envoyees, series_total: envoyees } }
    file.ops = [{ client_op_id: 's1', op_type: 'intervention.serial', payload: { intervention: stop.id, numero_serie: 'SN-HL-0002' } }]
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    await waitFor(() => expect(auj.textContent).toMatch(attendu))
  })

  it('lot 3 (ACHT1408 écart 5) — aucun rond vide : 0 relevé aujourd’hui : la ligne du total reste seule, sans ligne à part', () => {
    const base = arret('exemple')
    const stop = { ...base, bilan_du_jour: { ...base.bilan_du_jour, panneaux_poses: null, series_jour: 0, checklist_jour: { faits: 0, total: 11 }, chantier_nettoye: undefined } }
    const { container } = render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj).not.toHaveTextContent(/Numéros de série relevés aujourd/)
    expect(auj.textContent).not.toContain(`· 0 aujourd'hui`)
    expect(auj.querySelectorAll('.ch-fin__ligne')).toHaveLength(2)
    // Plus aucun cercle (lucide « circle ») ni libellé « pas terminé » : un tiret neutre.
    expect(container.querySelector('svg.lucide-circle')).toBeNull()
    expect(within(auj).queryByRole('img', { name: 'pas terminé' })).toBeNull()
    expect(within(auj).getByRole('img', { name: 'rien aujourd’hui' })).toHaveClass('lucide-minus')
  })

  it('lot 3 (ACHT1408 écart 2) — l’en-tête dit « Usine Atlas Plast · jour 2 sur 4 » ; sans rang servi, le nom seul', () => {
    const stop = arret('exemple')
    const { container, unmount } = render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    expect(container.querySelector('.ch-fin__sous').textContent).toBe(
      `Usine Atlas Plast · jour ${stop.jour_chantier.n} sur ${stop.jour_chantier.total}`)
    unmount()
    const sans = render(<FinDeJournee stop={{ ...stop, jour_chantier: null }} date={DATE} onRetour={() => {}} />)
    expect(sans.container.querySelector('.ch-fin__sous').textContent).toBe('Usine Atlas Plast')
  })

  it('lot 3 (ACHT1408) — la feuille : champ du mot sans bordure ni poignée, pied posé par une ombre vers le haut', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/69-fin-de-journee.css`, 'utf8')
    const regle = (selecteur) => css.split('}').find((r) => r.trim().split('{')[0].trim().endsWith(selecteur)) ?? ''
    expect(regle('.chantiers-v2 .ch-fin__saisie textarea')).toMatch(/resize: none/)
    expect(regle('.chantiers-v2 .ch-fin__saisie textarea')).toMatch(/border: 0/)
    expect(regle('.chantiers-v2 .ch-fin__pied')).toMatch(/box-shadow: 0 -1px 0 var\(--ch-filet\)/)
  })

  describe('lot 3 (ACHT1903) — « Pour le client » : le technicien choisit, le bureau relit, rien ne part tout seul', () => {
    it('le bloc de la maquette : compte, consigne, vignettes ; un appui choisit et REMPLACE le choix en attente', async () => {
      const user = userEvent.setup()
      installationsApi.getPhotosClient.mockResolvedValue(photosClient())
      installationsApi.choisirPhotosClient.mockResolvedValue(photosClient({ photos: photosClient().data.photos
        .map((p) => (p.id === 9102 ? { ...p, etat: 'choisie' } : p)) }))
      const stop = arret('exemple')
      render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
      const bloc = await screen.findByRole('region', { name: 'Photos pour le client' })
      expect(installationsApi.getPhotosClient).toHaveBeenCalledWith(stop.id, { suppressErrorToast: true })
      expect(within(bloc).getByRole('heading', { name: 'Pour le client' })).toBeInTheDocument()
      // Une choisie + une déjà relue par le bureau = 2 sur 3.
      expect(within(bloc).getByText('2 sur 3 choisies')).not.toHaveAttribute('data-complet')
      expect(bloc).toHaveTextContent('Choisissez 3 photos. Le bureau les relit avant l’envoi.')
      expect(within(bloc).getByRole('button', { name: 'Photo Panneaux en pose, choisie en premier' })).toHaveAttribute('aria-pressed', 'true')
      // Déjà relue : gardée, ni redemandée ni retirée d'ici.
      expect(within(bloc).getByRole('button', { name: 'Photo Cablage, relue par le bureau, gardée pour le client' })).toBeDisabled()
      await user.click(within(bloc).getByRole('button', { name: 'Photo, pas choisie' }))
      expect(installationsApi.choisirPhotosClient).toHaveBeenCalledWith(stop.id, [9104, 9102])
      const complet = await within(bloc).findByText('3 sur 3 choisies')
      expect(complet).toHaveAttribute('data-complet', 'true')
      expect(within(bloc).getByRole('button', { name: 'Photo, choisie en deuxième' })).toBeInTheDocument()
      // Au plus 3 : la quatrième est refusée en clair, sans appel au serveur.
      await user.click(within(bloc).getByRole('button', { name: 'Photo Coffret, pas choisie' }))
      expect(within(bloc).getByRole('alert')).toHaveTextContent('Au plus 3 photos pour le client : retirez-en une d’abord.')
      expect(installationsApi.choisirPhotosClient).toHaveBeenCalledTimes(1)
      // D-CHL5-4 : aucune promesse d'envoi automatique au client.
      expect(screen.queryByText(/Le client reçoit|avant l'envoi/i)).not.toBeInTheDocument()
    })

    it('le libellé du créneau est celui du serveur (« Câblage »), pas la clé brute', async () => {
      installationsApi.getPhotosClient.mockResolvedValue(photosClient())
      installationsApi.getPhotos.mockResolvedValueOnce({ data: { groupes: { avant: [], pendant: [{ cle: 'cablage', libelle: 'Câblage', photos: [] }], apres: [] } } })
      render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      expect(await screen.findByRole('button', { name: 'Photo Câblage, relue par le bureau, gardée pour le client' })).toBeInTheDocument()
    })

    it('un second appui retire la photo ; un refus du serveur est dit et le choix revient', async () => {
      const user = userEvent.setup()
      installationsApi.getPhotosClient.mockResolvedValue(photosClient())
      installationsApi.choisirPhotosClient.mockRejectedValue({ response: { status: 409, data: { detail: 'Intervention annulée : aucune photo à proposer.' } } })
      render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      const bloc = await screen.findByRole('region', { name: 'Photos pour le client' })
      await user.click(within(bloc).getByRole('button', { name: 'Photo Panneaux en pose, choisie en premier' }))
      expect(installationsApi.choisirPhotosClient).toHaveBeenCalledWith(31, [])
      expect(await within(bloc).findByRole('alert')).toHaveTextContent('Choix non enregistré : Intervention annulée : aucune photo à proposer.')
      expect(within(bloc).getByRole('button', { name: 'Photo Panneaux en pose, choisie en premier' })).toBeInTheDocument()
      expect(within(bloc).getByText('2 sur 3 choisies')).toBeInTheDocument()
    })

    it('aucune photo ce jour : le bloc le dit (plus de vide) ; au-delà de 6, les autres se déplient', async () => {
      installationsApi.getPhotosClient.mockResolvedValue(photosClient({ photos: [] }))
      const vide = render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      const bloc = await screen.findByRole('region', { name: 'Photos pour le client' })
      expect(bloc).toHaveTextContent('0 sur 3 choisies')
      expect(bloc).toHaveTextContent('Aucune photo prise aujourd’hui : rien à choisir pour le client.')
      expect(within(bloc).queryAllByRole('button')).toHaveLength(0)
      vide.unmount()
      const neuf = Array.from({ length: 9 }, (_, i) => ({ id: 100 + i, url: `/p/${i}`, creneau: '', etat: i === 8 ? 'choisie' : null }))
      installationsApi.getPhotosClient.mockResolvedValue(photosClient({ photos: neuf }))
      const user = userEvent.setup()
      render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      const plein = await screen.findByRole('region', { name: 'Photos pour le client' })
      // Cinq vignettes et la case « autres » ; la photo choisie (la plus ancienne) toujours là.
      expect(plein.querySelectorAll('.ch-fin__photo')).toHaveLength(5)
      expect(within(plein).getByRole('button', { name: 'Photo, choisie en premier' })).toBeInTheDocument()
      await user.click(within(plein).getByRole('button', { name: 'Voir les 4 autres photos' }))
      expect(plein.querySelectorAll('.ch-fin__photo')).toHaveLength(9)
    })

    it('qui ne peut pas choisir et sans photo proposée : pas de bloc ; serveur muet : pas de bloc', async () => {
      installationsApi.getPhotosClient.mockResolvedValue(photosClient({ peut_choisir: false,
        photos: photosClient().data.photos.map((p) => ({ ...p, etat: null })) }))
      render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      await waitFor(() => expect(installationsApi.getPhotosClient).toHaveBeenCalled())
      expect(screen.queryByRole('region', { name: 'Photos pour le client' })).not.toBeInTheDocument()
    })
  })

  it.each([
    ['Technicien', 'écriture acceptée', { lien_rapport: true }, 0],
    ['Directeur', 'écriture acceptée', { lien_rapport: true }, 1],
    ['Directeur', 'clé non servie', undefined, 1],
    ['Directeur', 'écriture refusée', { lien_rapport: false }, 0],
    ['Technicien', 'super-administrateur', { lien_rapport: true }, 1, { is_superuser: true }],
  ])('%s, %s, journée terminée : le lien du compte rendu reste au bureau', async (role, _cas, ecritures, attendu, user = {}) => {
    const store = { getState: () => ({ auth: { role_nom: role, user } }), subscribe: () => () => {}, dispatch: () => {} }
    render(<ReactReduxContext.Provider value={{ store }}><FinDeJournee stop={{ ...arret('exemple'), ecritures }} date={DATE} onRetour={() => {}} /></ReactReduxContext.Provider>)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    await waitFor(() => expect(installationsApi.retourDepotMuet).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('button', { name: /Terminer la journée/ })).not.toBeInTheDocument())
    expect(screen.queryAllByRole('button', { name: /Envoyer le compte rendu/ })).toHaveLength(attendu)
  })

  describe('tour 2 téléphone — la page tient dans 844 px, et dit vrai', () => {
    const feuille = async () => {
      const { readFileSync } = await import('node:fs')
      const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/69-fin-de-journee.css`, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
      return (selecteur) => css.split('}').find((r) => r.trim().split('{')[0].trim() === selecteur) ?? ''
    }
    const RESEAU = { message: 'Network Error' }
    const terminee = () => ({ ...arret('exemple'), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' })
    const rendu = async (photos) => {
      installationsApi.getPhotosClient.mockResolvedValue(photosClient(photos ? { photos } : {}))
      const vue = render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      return { ...vue, bloc: await screen.findByRole('region', { name: 'Photos pour le client' }) }
    }
    const pied = (container) => container.querySelector('.ch-fin__pied .ch-fin__aide')

    it('C1 — « Un mot pour demain » : 12 + 20 + 8 + 60 + 12 = 112 px', async () => {
      const regle = await feuille()
      expect(regle('.chantiers-v2 .ch-fin__mot')).toMatch(/gap: 8px; padding: 12px 16px/)
    })

    it('FID6-10 — sécurité non signée : la carte se resserre de la ligne ajoutée, « Un mot pour demain » reste entier', async () => {
      const regle = await feuille()
      expect(regle('.chantiers-v2 .ch-fin__carte:has(.ch-fin__nettoye + span)')).toMatch(/gap: 7px; padding: 12px 16px 9px/)
      expect(regle('.chantiers-v2 .ch-fin__nettoye + span')).toMatch(/line-height: 16px/)
      installationsApi.getSafety.mockResolvedValueOnce({ data: { signe: false, items: [] } })
      const s = arret('exemple')
      const { container } = render(<FinDeJournee date={DATE} onRetour={() => {}}
        stop={{ ...s, bilan_du_jour: { ...s.bilan_du_jour, chantier_nettoye: false } }} />)
      await screen.findByText('Photo possible une fois la sécurité signée.')
      expect(container.querySelectorAll('.ch-fin__carte:has(.ch-fin__nettoye + span)')).toHaveLength(1)
    })

    it('FID6-10 — « retour demain » seulement quand le serveur dit que ce chantier est aussi celui de demain', async () => {
      installationsApi.getPhotosClient.mockResolvedValue(photosClient())
      const s = { ...arret('exemple'), installation: 73, jour_chantier: { n: 2, total: 4 } }
      const dit = async (stop, demain) => {
        const { container, unmount } = render(<FinDeJournee stop={stop} demain={demain} date={DATE} onRetour={() => {}} />)
        await waitFor(() => expect(pied(container)).toHaveTextContent(/^Le client/))
        const texte = pied(container).textContent
        unmount()
        return texte
      }
      const seul = 'Le client verra : étape, 2 photos relues par le bureau.'
      expect(await dit(s, { installation: 73, installations: [73] }))
        .toBe('Le client verra : étape, 2 photos relues par le bureau, retour demain.')
      expect(await dit(s, { installation: 12, installations: [12, 73] })).toMatch(/, retour demain\.$/)
      expect(await dit(s, { installation: 12, installations: [12] })).toBe(seul)
      expect(await dit(s, null)).toBe(seul)
      expect(await dit({ ...s, jour_chantier: { n: 4, total: 4 } }, { installation: 73 })).toBe(seul)
    })

    it('C2 — « Dicter » : rond beige de 60 px, le libellé posé dedans sans prendre l’appui', async () => {
      const regle = await feuille()
      const rond = regle('.chantiers-v2 .ch-fin__dicter')
      expect(rond).toMatch(/width: 60px; height: 60px/)
      expect(rond).toMatch(/border: 0; border-radius: 30px; background: var\(--ch-fond\)/)
      expect(regle('.chantiers-v2 .ch-fin__dicter svg')).toMatch(/width: 20px; height: 20px/)
      expect(regle('.chantiers-v2 .ch-fin__dictee-libelle')).toMatch(/position: absolute;[^}]*pointer-events: none/)
      expect(regle('.chantiers-v2 .ch-fin__dictee p')).toMatch(/font-size: 13px/)
    })

    it('C3 — sans photo retenue, le pied ne parle pas du client', async () => {
      const libres = photosClient().data.photos.map((p) => ({ ...p, etat: null }))
      const { container } = await rendu(libres)
      expect(pied(container)).toHaveTextContent('Enregistre votre retour au dépôt et le mot pour demain.')
      expect(container).not.toHaveTextContent('Le client verra')
    })

    it('C3 — avec une photo retenue : une seule phrase, sur ce que le client verra', async () => {
      const { container } = await rendu()
      await waitFor(() => expect(pied(container)).toHaveTextContent(
        'Le client verra : étape, 2 photos relues par le bureau.'))
      expect(container.querySelectorAll('.ch-fin__pied .ch-fin__aide')).toHaveLength(1)
    })

    it('C4 — la photo du chantier nettoyé tient sur la ligne, avec 44 px d’appui', async () => {
      const regle = await feuille()
      const bouton = regle('.chantiers-v2 .ch-fin__photo-nettoye')
      expect(bouton).toMatch(/height: 20px/)
      expect(bouton).toMatch(/min-height: 0;/)
      expect(regle('.chantiers-v2 .ch-fin__photo-nettoye::before')).toMatch(/inset: -12px -4px/)
    })

    it('la photo du chantier nettoyé, fermée, ne ressemble plus à un lien à toucher', async () => {
      const regle = await feuille()
      const ferme = regle('.chantiers-v2 .ch-fin__photo-nettoye:disabled')
      expect(ferme).toContain('color: var(--ch-texte-3)')
      expect(ferme).toContain('text-decoration: none')
      expect(ferme).toContain('cursor: not-allowed')
    })

    it('tour 4 — mot pour demain sans réseau : gardé dans la file, sans alerte', async () => {
      installationsApi.noterMuet.mockRejectedValueOnce(RESEAU)
      render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      await userEvent.type(screen.getByLabelText("Note pour l'équipe de demain"), 'Rangée nord')
      await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
      await waitFor(() => expect(filerMot).toHaveBeenCalledWith(expect.objectContaining({
        chantier: 12, corps: 'Un mot pour demain : Rangée nord', cle: installationsApi.noterMuet.mock.lastCall[2] })))
      expect(installationsApi.noterMuet.mock.lastCall[2]).toEqual(expect.any(String))
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('C5 — lien du compte rendu sans réseau : même vérité', async () => {
      installationsApi.getLienRapportIntervention.mockRejectedValue(RESEAU)
      render(<FinDeJournee stop={duBureau(terminee())} date={DATE} onRetour={() => {}} />)
      await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Compte rendu : lien non disponible (pas de réseau, ou serveur injoignable).')
    })

    it('C6 — sept photos : cinq vignettes, la sixième case déplie les 2 autres', async () => {
      const sept = Array.from({ length: 7 }, (_, i) => ({ id: 100 + i, url: `/p/${i}`, creneau: '', etat: null }))
      const { bloc } = await rendu(sept)
      expect(within(bloc).getByRole('button', { name: 'Voir les 2 autres photos' })).toHaveClass('ch-fin__autres')
    })

    it('C7 — le refus prend la place de la consigne, et s’efface au choix réussi suivant', async () => {
      installationsApi.choisirPhotosClient.mockResolvedValue(photosClient())
      const trois = photosClient().data.photos.map((p) => (p.id === 9102 ? { ...p, etat: 'choisie' } : p))
      const { bloc } = await rendu(trois)
      await userEvent.click(within(bloc).getByRole('button', { name: 'Photo Coffret, pas choisie' }))
      const refus = within(bloc).getByRole('alert')
      expect(refus).toHaveClass('ch-fin__consigne')
      expect(refus.querySelector('svg')).not.toBeNull()
      expect(bloc.querySelectorAll('p')).toHaveLength(1)
      expect(bloc).not.toHaveTextContent('Choisissez 3 photos')
      await userEvent.click(within(bloc).getByRole('button', { name: 'Photo Panneaux en pose, choisie en premier' }))
      await waitFor(() => expect(within(bloc).queryByRole('alert')).not.toBeInTheDocument())
      expect(bloc).toHaveTextContent('Choisissez 3 photos')
      const regle = await feuille()
      expect(regle('.chantiers-v2 .ch-fin__consigne')).toMatch(/min-height: 36px/)
    })
  })

  describe('lot 3 (ACHT1517) — bilan servi : panneaux posés et « Chantier nettoyé, photo prise »', () => {
    const avecBilan = (plus) => { const s = arret('exemple'); return { ...s, bilan_du_jour: { ...s.bilan_du_jour, ...plus } } }
    it('servis : « 52 panneaux posés » et la ligne cochée « Chantier nettoyé, photo prise »', () => {
      render(<FinDeJournee stop={avecBilan({ panneaux_poses: 52, chantier_nettoye: true, series_jour: 52 })} date={DATE} onRetour={() => {}} />)
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      expect(within(auj).getByText('52').nextElementSibling).toHaveTextContent('panneaux posés')
      expect(within(auj).queryByText('à renseigner')).not.toBeInTheDocument()
      const ligne = within(auj).getByText('Chantier nettoyé, photo prise').closest('li')
      expect(ligne).toHaveAttribute('data-fait', 'true')
      expect(within(auj).queryByRole('button', { name: /prendre la photo/i })).not.toBeInTheDocument()
      // Le relevé du jour ne se répète pas sous le grand chiffre : la ligne du total tient sur une ligne.
      expect(auj).not.toHaveTextContent(/· 52 aujourd'hui/)
    })
    it('un onduleur relevé en plus des panneaux : « séries » le dit, le relevé du jour n’ajoute pas de ligne', () => {
      render(<FinDeJournee stop={avecBilan({ panneaux_poses: 52, series_jour: 53 })} date={DATE} onRetour={() => {}} />)
      expect(screen.getByRole('region', { name: "Aujourd'hui" })).toHaveTextContent(/\d+ sur \d+, séries relevées(Chantier|$)/)
    })
    it('jour intermédiaire, avant « Terminer » : une seule phrase sous le bouton or', () => {
      const { container } = render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
      const aides = [...container.querySelectorAll('.ch-fin__pied .ch-fin__aide')]
      expect(aides).toHaveLength(1)
      expect(aides[0]).toHaveTextContent(/^Enregistre votre retour au dépôt et le mot pour demain\.$/)
    })
    it('photo pas encore prise : elle se prend ICI, au créneau « chantier_nettoye », puis la ligne se coche', async () => {
      const user = userEvent.setup()
      const stop = avecBilan({ chantier_nettoye: false })
      render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      // Une seule ligne : le bouton est la fin de la phrase.
      const bouton = within(auj).getByRole('button', { name: 'prendre la photo' })
      expect(bouton.closest('li')).toHaveTextContent(/^Chantier nettoyé : prendre la photo$/)
      expect(bouton.querySelector('svg')).toHaveClass('size-4')
      const photo = new File(['x'], 'propre.jpg', { type: 'image/jpeg' })
      await user.upload(within(auj).getByLabelText('Photo du chantier nettoyé'), photo)
      expect(envoyerPhoto).toHaveBeenCalledWith(stop.id, photo, 'chantier_nettoye', { apresEnvoi: expect.any(Function) })
      expect(await within(auj).findByText('Chantier nettoyé, photo prise')).toBeInTheDocument()
    })
    it('D-CHL5-75 — sécurité non signée : la photo du nettoyage attend et dit pourquoi', async () => {
      installationsApi.getSafety.mockResolvedValueOnce({ data: { signe: false, items: [] } })
      render(<FinDeJournee stop={avecBilan({ chantier_nettoye: false })} date={DATE} onRetour={() => {}} />)
      expect(await screen.findByText('Photo possible une fois la sécurité signée.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'prendre la photo' })).toBeDisabled()
    })
    it('photo ni envoyée ni mise en file : la ligne ne se coche pas, la photo reste à prendre', async () => {
      envoyerPhoto.mockResolvedValueOnce(false)
      render(<FinDeJournee stop={avecBilan({ chantier_nettoye: false })} date={DATE} onRetour={() => {}} />)
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      await userEvent.upload(within(auj).getByLabelText('Photo du chantier nettoyé'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }))
      await waitFor(() => expect(within(auj).getByRole('button', { name: 'prendre la photo' })).toBeEnabled())
      expect(within(auj).queryByText('Chantier nettoyé, photo prise')).not.toBeInTheDocument()
    })
    it('ajout de photo refusé par le serveur : la ligne à faire disparaît, la photo déjà prise se lit', () => {
      const { unmount } = render(<FinDeJournee stop={avecEcritures(avecBilan({ chantier_nettoye: false }), { ajouter_photo: false })} date={DATE} onRetour={() => {}} />)
      expect(screen.queryByRole('button', { name: 'prendre la photo' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Photo du chantier nettoyé')).not.toBeInTheDocument()
      unmount()
      render(<FinDeJournee stop={avecEcritures(avecBilan({ chantier_nettoye: true }), { ajouter_photo: false })} date={DATE} onRetour={() => {}} />)
      expect(screen.getByText('Chantier nettoyé, photo prise')).toBeInTheDocument()
    })
    it('clé non servie (ancien serveur) : aucune ligne « Chantier nettoyé », rien d’inventé', () => {
      render(<FinDeJournee stop={avecBilan({ chantier_nettoye: undefined })} date={DATE} onRetour={() => {}} />)
      expect(screen.getByRole('region', { name: "Aujourd'hui" })).not.toHaveTextContent(/Chantier nettoyé/)
    })
  })

  it('ACHT1408 A — après « Terminer », le constat a le rôle status, aucun bouton ne dit « envoyée »', async () => {
    etatFile.courant = { online: true, pending: 0, pendingPhotos: 0, failed: [], flushing: false }
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    const constat = await screen.findByText('Journée terminée, envoyée. L’intervention reste ouverte.')
    expect(constat).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('button', { name: /envoyée/ })).not.toBeInTheDocument()
  })

  it('ACHT1408 — rouverte une fois terminée (retour servi, statut « terminee ») : bouton éteint, aucun second retour', async () => {
    const stop = { ...arret('exemple'), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    const bouton = screen.getByRole('button', { name: /Journée terminée/ })
    expect(bouton).toBeDisabled()
    await userEvent.click(bouton)
    expect(installationsApi.retourDepotMuet).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Terminer la journée/ })).not.toBeInTheDocument()
  })

  describe('rejeu P4-1 (défaut 2) — rouverte après « Terminer » : le mot enregistré est relu dans l’historique du chantier', () => {
    const rouverte = () => ({ ...arret('exemple'), installation: 12, retour_depot_le: '2026-12-18T17:30:00Z', journee_terminee_le: '2026-12-18T17:30:00Z' })
    const mot = (id, created_at, body) => ({ id, kind: 'note', body, user_nom: 'Hamza Alami', created_at })
    it('le dernier mot du jour s’affiche ; ni celui de la veille, ni une note ordinaire', async () => {
      installationsApi.getHistoriqueMuet.mockResolvedValueOnce({ data: [
        mot(4, '2026-12-18T17:40:00Z', 'Clés rendues au gardien.'),
        mot(2, '2026-12-18T17:10:00Z', 'Un mot pour demain : Brouillon.'),
        mot(3, '2026-12-18T17:29:00Z', 'Un mot pour demain : Reste la rangée nord.'),
        mot(1, '2026-12-17T17:29:00Z', 'Un mot pour demain : La veille.')] })
      render(<FinDeJournee stop={rouverte()} date={DATE} onRetour={() => {}} />)
      expect(await screen.findByText('Mot laissé pour demain : « Reste la rangée nord. »')).toBeInTheDocument()
      expect(installationsApi.getHistoriqueMuet).toHaveBeenCalledWith(12)
      expect(screen.queryByText(/Aucun mot laissé/)).not.toBeInTheDocument()
    })
    it('historique relu sans mot : « Aucun mot laissé » ; relecture impossible : on ne l’affirme pas', async () => {
      const vide = render(<FinDeJournee stop={rouverte()} date={DATE} onRetour={() => {}} />)
      expect(await screen.findByText('Aucun mot laissé pour demain.')).toBeInTheDocument()
      vide.unmount()
      installationsApi.getHistoriqueMuet.mockRejectedValueOnce(new Error('réseau'))
      render(<FinDeJournee stop={rouverte()} date={DATE} onRetour={() => {}} />)
      expect(await screen.findByText(/n’a pas pu être relu/)).toBeInTheDocument()
      expect(screen.queryByText(/Aucun mot laissé/)).not.toBeInTheDocument()
    })
    it('réseau muet : le mot déjà relu ici reste affiché, sans attendre ; la réponse tardive le remplace', async () => {
      const ouvrir = () => render(<FinDeJournee stop={rouverte()} date={DATE} onRetour={() => {}} />)
      const lignes = (texte) => ({ data: [mot(3, '2026-12-18T17:29:00Z', `Un mot pour demain : ${texte}`)] })
      installationsApi.getHistoriqueMuet.mockResolvedValueOnce(lignes('Rangée nord.'))
      const vue = ouvrir()
      await screen.findByText('Mot laissé pour demain : « Rangée nord. »')
      vue.unmount()
      let repondre
      installationsApi.getHistoriqueMuet.mockReturnValueOnce(new Promise((ok) => { repondre = ok }))
      ouvrir()
      expect(await screen.findByText('Mot laissé pour demain : « Rangée nord. »', {}, { timeout: 3000 })).toBeInTheDocument()
      await act(async () => { repondre(lignes('Rangée sud.')) })
      expect(await screen.findByText('Mot laissé pour demain : « Rangée sud. »')).toBeInTheDocument()
    })
  })

  it('fix-tel S2 — « 148 séries relevées · total à renseigner » (total null)', () => {
    const base = arret('exemple')
    const stop = { ...base, series: { ...base.series, total: null } }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`${stop.bilan_du_jour.series_total} séries relevées · total à renseigner`)
    expect(auj.textContent).not.toMatch(/relevées sur/)
  })

  it('le compte rendu part au client en deux gestes (lien public + WhatsApp)', async () => {
    installationsApi.getLienRapportIntervention.mockResolvedValue({ data: { url: 'https://x.ma/intervention-rapport/abc', wa_url: 'https://wa.me/212661000000?text=intervention-rapport' } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<FinDeJournee stop={duBureau(arret('exemple'))} date={DATE} onRetour={() => {}} />)
    // Action secondaire : proposée une fois la journée terminée.
    expect(screen.queryByRole('button', { name: /Envoyer le compte rendu/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Envoyer le compte rendu/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/212661000000\?text=.*intervention-rapport/), '_blank', 'noopener')
    ouvrir.mockRestore()
  })

  it('client opposé : le motif servi est dit, aucun geste d’envoi', () => {
    const refuse = reponseContrat('installations', 'ma_tournee_journee', 'exemple_contact_refuse').data
    const stop = { ...duBureau(arret('exemple')), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' }
    const { rerender } = render(<FinDeJournee stop={{ ...stop, contact_site: refuse, contact_site_telephone: null }} date={DATE} onRetour={() => {}} />)
    expect(screen.getByText(`Pas d’envoi au client. ${refuse.motif}.`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Envoyer le compte rendu/ })).not.toBeInTheDocument()
    // Sans droit d'envoi, rien n'est proposé : rien n'est à expliquer.
    rerender(<FinDeJournee stop={{ ...avecEcritures(stop, { lien_rapport: false }), contact_site: refuse }} date={DATE} onRetour={() => {}} />)
    expect(screen.queryByText(/Pas d’envoi au client/)).not.toBeInTheDocument()
  })

  it.each([
    ['numéro reconnu par le serveur', { wa_url: 'https://wa.me/212661000000?text=x', motif: null }, 'Au client, par WhatsApp. Rien ne part sans vous.', true],
    ['aucun numéro', { wa_url: null, motif: 'Aucun numéro de contact sur la fiche' }, 'Aucun numéro de contact sur la fiche. Copiez le lien pour le lui transmettre.', false],
  ])('aperçu du compte rendu, %s : la phrase vient de la réponse du serveur, jamais « choisissez le contact »', async (_cas, rep, phrase, ouvrable) => {
    installationsApi.getLienRapportIntervention.mockResolvedValue({ data: { url: 'https://x.ma/intervention-rapport/abc', ...rep } })
    const stop = { ...duBureau(arret('exemple')), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={{ ...stop, contact_site_telephone: ouvrable ? null : '0661000000' }} date={DATE} onRetour={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent(phrase)
    expect(document.body).not.toHaveTextContent(/Choisissez le contact/)
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }).disabled).toBe(!ouvrable)
  })

  it.each([
    ['lien absent', { data: {} }, /Le lien du compte rendu n’est pas disponible/],
    ['403', { reject: { response: { status: 403, data: { detail: 'Forbidden' } } } }, /Vous n’avez pas le droit d’envoyer ce compte rendu/],
  ])('fix-tel S2 — compte rendu %s : message clair, jamais « undefined »', async (_cas, rep, attendu) => {
    if (rep.reject) installationsApi.getLienRapportIntervention.mockRejectedValue(rep.reject)
    else installationsApi.getLienRapportIntervention.mockResolvedValue(rep)
    const stop = { ...duBureau(arret('exemple')), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(attendu)
    expect(document.body.textContent).not.toMatch(/undefined/)
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
  })
})

// Les blocs suivants règlent eux-mêmes chaque doublure avant chaque cas.
const SANS_ENVOI = { failed: [], pending: 0, pendingPhotos: 0, online: false }

describe('Fin de journée — terminer, rouvrir et recharger, file qui se vide', () => {
  const MAINTENANT = new Date('2026-03-10T14:00:00Z')
  const JOUR = '2026-03-10'
  const base = reponseContrat('installations', 'ma_tournee_journee', 'exemple').data.stops[0]
  // Jour intermédiaire (2 sur 4) sans retour servi : le cas « retour encore en file ».
  const arret = (extra = {}) => ({
    ...base, installation: 12, statut: 'sur_site', retour_depot_le: null, depart_depot_le: null, arrivee_site_le: null,
    jour_chantier: { n: 2, total: 4 }, bilan_du_jour: { ...base.bilan_du_jour, duree_sur_site_min: null }, ...extra,
  })
  const confirmer = vi.fn()
  const ouvrir = (stop, props = {}) => rendreSeul(
    <ConfirmContext.Provider value={confirmer}>
      <FinDeJournee stop={stop} date={JOUR} onRetour={() => {}} {...props} />
    </ConfirmContext.Provider>,
  )
  const champ = () => screen.queryByLabelText("Note pour l'équipe de demain")
  const terminer = () => userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
  const vider = () => act(async () => { file.ops = []; file.photos = []; notifyOfflineOutboxChange() })
  const enFile = (stop) => async () => {
    file.ops = [{ op_type: 'intervention.retour', payload: { intervention: stop.id } }]
    return { queued: true }
  }

  beforeEach(async () => {
    envoyerPhoto.mockImplementation(async (id, f, s, { apresEnvoi }) => { apresEnvoi(); return true })
    await readCache.vider()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(MAINTENANT)
    vi.clearAllMocks()
    localStorage.clear()
    Object.assign(file, { ops: [], photos: [] })
    etatFile.courant = SANS_ENVOI
    confirmer.mockResolvedValue(true)
    withOfflineFallback.mockImplementation((appel) => appel().then((data) => ({ queued: false, data })))
    installationsApi.noterMuet.mockResolvedValue({ data: {} })
    installationsApi.retourDepotMuet.mockResolvedValue({ data: {} })
    for (const nom of ['getPhotosClient', 'getPhotos']) installationsApi[nom].mockRejectedValue(new Error('non servi'))
    installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [] })
  })
  afterEach(() => { vi.useRealTimers() })

  describe('FinDeJournee — tour 2', () => {
    it('la journée terminée est notée sur le téléphone, avec le mot parti', async () => {
      const stop = arret()
      ouvrir(stop)
      await userEvent.type(champ(), 'Prévoir 2 rails.')
      await terminer()
      await waitFor(() => expect(journeeTermineeIci(stop)).toMatchObject({ mot: 'Prévoir 2 rails.' }))
    })

    it('retour refusé : rien n’est noté', async () => {
      withOfflineFallback.mockRejectedValue({ response: { status: 409, data: { detail: 'Refusé.' } } })
      const stop = arret()
      ouvrir(stop)
      await terminer()
      expect(await screen.findByText(/Retour au dépôt non enregistré/)).toBeInTheDocument()
      expect(journeeTermineeIci(stop)).toBeNull()
    })

    it('retour refusé sur un champ : la phrase du serveur, sans le nom technique', async () => {
      withOfflineFallback.mockRejectedValue({ response: { status: 400, data: { retour_depot_le: ['L’heure est dans le futur.'] } } })
      ouvrir(arret())
      await terminer()
      expect(await screen.findByText('Retour au dépôt non enregistré : L’heure est dans le futur.')).toBeInTheDocument()
    })

    it('confirmation annulée : ni mot, ni retour ; le texte dit ce qui se passe', async () => {
      confirmer.mockResolvedValue(false)
      ouvrir(arret())
      await userEvent.type(champ(), 'Reste la toiture.')
      await terminer()
      const { description } = confirmer.mock.calls[0][0]
      expect(description).toMatch(/retour au dépôt est noté.*position n’est plus relevée.*mot pour demain part avec/)
      expect(installationsApi.noterMuet).not.toHaveBeenCalled()
      expect(installationsApi.retourDepotMuet).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: /Terminer la journée/ })).toBeEnabled()
    })

    it('réouverture, retour encore en file : terminée « en attente », le mot relu ; file vidée : « envoyée »', async () => {
      const stop = arret()
      withOfflineFallback.mockImplementation(enFile(stop))
      const premier = ouvrir(stop)
      await userEvent.type(champ(), 'Voir le coffret.')
      await terminer()
      await screen.findByText(/Journée terminée.*Gardé sur le téléphone/)
      premier.unmount()

      ouvrir(stop)
      expect(screen.getByRole('button', { name: /Journée terminée/ })).toBeDisabled()
      expect(await screen.findByText(/Journée terminée à \d\d:\d\d\. Gardé sur le téléphone/)).toBeInTheDocument()
      expect(screen.getByText(/Mot laissé pour demain/)).toHaveTextContent('Voir le coffret.')
      await vider()
      expect(await screen.findByText(/Journée terminée, envoyée/)).toBeInTheDocument()
    })

    it('file vidée sur le même écran : la photo partie est relue et « pas Terminée » est dit (C10)', async () => {
      const stop = arret({ jour_chantier: { n: 4, total: 4 } })
      const lot = (photos) => ({ data: { intervention: stop.id, max: 3, peut_choisir: true, photos } })
      installationsApi.getPhotosClient.mockResolvedValue(lot([]))
      file.photos = [{ client_op_id: 'p1', op_type: 'intervention.photo', meta: { intervention: stop.id, slot: 'coffret' } }]
      withOfflineFallback.mockImplementation(enFile(stop))
      const ecran = ouvrir(stop)
      await terminer()
      await screen.findByText(/Journée terminée.*Gardé sur le téléphone/)
      expect(screen.getByText(/Aucune photo prise aujourd’hui/)).toBeInTheDocument()

      installationsApi.getPhotosClient.mockResolvedValue(lot([{ id: 1, url: '/p/1', creneau: 'coffret', etat: null }]))
      await vider()
      // La journée relue par le serveur : le retour y est, le statut n'a pas bougé.
      ecran.rerender(
        <ConfirmContext.Provider value={confirmer}>
          <FinDeJournee stop={{ ...stop, retour_depot_le: MAINTENANT.toISOString() }} date={JOUR} onRetour={() => {}} />
        </ConfirmContext.Provider>,
      )
      expect(await screen.findByRole('alert')).toHaveTextContent('L’intervention n’est pas passée à « Terminée »')
      expect(screen.queryByText(/Journée terminée, envoyée/)).not.toBeInTheDocument()
      await waitFor(() => expect(screen.queryByText(/Aucune photo prise aujourd’hui/)).not.toBeInTheDocument())
    })

    it('brouillon : Retour ou rechargement le rend, un autre jour non', async () => {
      const stop = arret()
      ouvrir(stop).unmount()
      const premier = ouvrir(stop)
      await userEvent.type(champ(), 'Échelle à rapporter.')
      premier.unmount()
      const second = ouvrir(stop)
      expect(champ()).toHaveValue('Échelle à rapporter.')
      second.unmount()
      ouvrir(stop, { date: '2026-03-11' })
      expect(champ()).toHaveValue('')
    })

    it('mot refusé par le serveur : le brouillon reste, l’écran le dit, le geste l’envoie même journée finie', async () => {
      const stop = arret()
      installationsApi.noterMuet.mockRejectedValue({ response: { status: 503, data: {} } })
      withOfflineFallback.mockImplementation(enFile(stop))
      const premier = ouvrir(stop)
      await userEvent.type(champ(), 'Manque un connecteur.')
      await terminer()
      await screen.findByText(/Mot gardé sur ce téléphone, pas encore envoyé/)
      premier.unmount()

      ouvrir(stop)
      expect(champ()).toHaveValue('Manque un connecteur.')
      installationsApi.noterMuet.mockResolvedValue({ data: {} })
      await userEvent.click(screen.getByRole('button', { name: 'Envoyer le mot' }))
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Envoyer le mot' })).not.toBeInTheDocument())
      expect(installationsApi.noterMuet).toHaveBeenLastCalledWith(12, 'Un mot pour demain : Manque un connecteur.', expect.any(String))
      // Le même texte réessayé garde sa clé : un premier essai déjà écrit n'est pas doublé.
      expect(new Set(installationsApi.noterMuet.mock.calls.map((c) => c[2])).size).toBe(1)
      expect(localStorage.getItem(`taqinor.fin-mot.${stop.id}`)).toBeNull()
      expect(journeeTermineeIci(stop)).toMatchObject({ mot: 'Manque un connecteur.' })
    })

    it('un mot envoyé d’ici remplace la copie du mot relu avant lui : rouverte sans réseau, c’est lui qui s’affiche', async () => {
      const stop = arret()
      await readCache.put('mot-demain', 'chantier-12', [{ id: 1, body: 'Un mot pour demain : Ancien mot.', created_at: `${DATE}T08:00:00Z` }])
      installationsApi.noterMuet.mockResolvedValue({ data: {} })
      withOfflineFallback.mockImplementation(enFile(stop))
      const premier = ouvrir(stop)
      await userEvent.type(champ(), 'Mot récent.')
      await terminer()
      await waitFor(async () => expect((await readCache.get('mot-demain', 'chantier-12')).data).toEqual([]))
      premier.unmount()
      installationsApi.getHistoriqueMuet.mockRejectedValueOnce(new Error('réseau'))
      ouvrir(stop)
      expect(await screen.findByText('Mot laissé pour demain : « Mot récent. »')).toBeInTheDocument()
      await waitFor(() => expect(installationsApi.getHistoriqueMuet).toHaveBeenCalled())
      await act(async () => {})
      expect(screen.queryByText(/Ancien mot/)).not.toBeInTheDocument()
    })

    it('l’ordre des photos choisies survit au rechargement, sans rappeler une photo retirée du choix', async () => {
      const lot = (choisies) => ({ data: {
        max: 3, peut_choisir: true,
        photos: [3, 2, 1].map((id) => ({ id, url: '', creneau: `vue_${id}`, etat: choisies.includes(id) ? 'choisie' : null })),
      } })
      installationsApi.getPhotosClient.mockResolvedValue(lot([]))
      installationsApi.choisirPhotosClient.mockResolvedValue({ data: {} })
      const premier = ouvrir(arret())
      for (const [n, rang] of [[1, 'en premier'], [3, 'en deuxième'], [2, 'en troisième']]) {
        await userEvent.click(await screen.findByRole('button', { name: `Photo Vue ${n}, pas choisie` }))
        await screen.findByRole('button', { name: `Photo Vue ${n}, choisie ${rang}` })
      }
      premier.unmount()
      // Le serveur rend le choix sans ordre, et la photo 3 n'y est plus.
      installationsApi.getPhotosClient.mockResolvedValue(lot([2, 1]))
      ouvrir(arret())
      expect(await screen.findByRole('button', { name: 'Photo Vue 1, choisie en premier' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Photo Vue 2, choisie en deuxième' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Photo Vue 3, pas choisie' })).toBeInTheDocument()
    })

    it('le compte de photos suit la file, et la journée est relue quand elle se vide', async () => {
      const stop = arret()
      file.photos = [{ op_type: 'intervention.photo', meta: { intervention: stop.id, slot: 'cablage' } }]
      const onTerminee = vi.fn()
      ouvrir(stop, { onTerminee })
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      expect(await within(auj).findByText(String(stop.bilan_du_jour.photos + 1))).toBeInTheDocument()
      await vider()
      await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(null))
    })

    it('photo du chantier nettoyé prise ici : la journée est relue', async () => {
      const onTerminee = vi.fn()
      const stop = arret()
      ouvrir({ ...stop, bilan_du_jour: { ...stop.bilan_du_jour, chantier_nettoye: false } }, { onTerminee })
      fireEvent.change(screen.getByLabelText('Photo du chantier nettoyé'), { target: { files: [new File(['x'], 'p.jpg')] } })
      await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(null))
    })

    it('D-CHL5-76 — « Terminer la journée ? » nomme les chantiers du jour sans signature, et laisse terminer', async () => {
      const ici = arret({ client_nom: 'Usine Atlas Plast' })
      const autres = [
        { id: 901, client_nom: 'Villa Idrissi', arrivee_site_le: '2026-03-10T08:00:00Z' },
        { id: 902, client_nom: 'Riad Fassi', arrivee_site_le: '2026-03-10T10:00:00Z' },
        { id: 903, client_nom: 'Jamais visité', arrivee_site_le: null },
      ]
      installationsApi.getSafety.mockImplementation((id) => Promise.resolve({ data: { signe: id === 902, items: [] } }))
      const confirmer = vi.fn(() => Promise.resolve(true))
      installationsApi.retourDepotMuet.mockClear()
      rendreSeul(
        <ConfirmContext.Provider value={confirmer}>
          <FinDeJournee stop={ici} arretsDuJour={[ici, ...autres]} date={DATE} onRetour={() => {}} />
        </ConfirmContext.Provider>)
      await waitFor(() => expect(installationsApi.getSafety).toHaveBeenCalledWith(902, expect.anything()))
      await act(async () => {})
      await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
      expect(confirmer.mock.calls[0][0].description).toMatch(/^Sécurité non signée : Usine Atlas Plast, Villa Idrissi\. /)
      await waitFor(() => expect(installationsApi.retourDepotMuet).toHaveBeenCalledWith(ici.id))
      installationsApi.getSafety.mockImplementation(() => Promise.reject(new Error('non servi')))
    })

    it('journée terminée sans la photo du nettoyage : elle se prend encore, le serveur l’accepte et la compte', async () => {
      const stop = arret({ statut: 'terminee', retour_depot_le: '2026-03-10T13:30:00Z' })
      ouvrir({ ...stop, bilan_du_jour: { ...stop.bilan_du_jour, chantier_nettoye: false } })
      await waitFor(() => expect(screen.getByRole('button', { name: 'prendre la photo' })).toBeEnabled())
      fireEvent.change(screen.getByLabelText('Photo du chantier nettoyé'), { target: { files: [new File(['x'], 'p.jpg')] } })
      expect(await screen.findByText('Chantier nettoyé, photo prise')).toBeInTheDocument()
    })

    it.each([
      ['arrivée il y a 90 min', '2026-03-10T12:30:00Z', true],
      ['arrivée la veille', '2026-03-09T12:30:00Z', false],
      ['arrivée dans le futur', '2026-03-10T15:00:00Z', false],
      ['aucune arrivée', null, false],
    ])('durée avant le retour, %s', (_, arrivee, dite) => {
      ouvrir(arret({ arrivee_site_le: arrivee }))
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      if (dite) expect(within(auj).getByText('sur site').parentElement).toHaveTextContent('1 h 30')
      else expect(within(auj).queryByText('sur site')).not.toBeInTheDocument()
    })

    it.each([[1, 0, false, '1 photo partira dès'], [3, 0, false, "3 photos partiront dès qu'il y a du réseau."], [3, 0, true, '3 photos en attente.'],
      [2, 1, false, '3 envois partiront dès']])('%i photo(s) et %i saisie(s) en file, réseau %s : « %s »', (pendingPhotos, pending, online, texte) => {
      etatFile.courant = { ...SANS_ENVOI, pendingPhotos, pending, online }
      ouvrir(arret())
      expect(screen.getByRole('status')).toHaveTextContent(texte)
    })

    it.each([[1, '1 envoi partira dès'], [2, '2 envois partiront dès']])('%i en file : %s', (n, texte) => {
      etatFile.courant = { ...SANS_ENVOI, ...{ pending: n } }
      ouvrir(arret())
      expect(screen.getByRole('status')).toHaveTextContent(texte)
    })

    it('noms de photos : « nettoyé » garde son accent, « avant » reste entier et le nom complet est dit', async () => {
      installationsApi.getPhotosClient.mockResolvedValue({ data: {
        peut_choisir: true, photos: ['chantier_nettoye', 'tableau_electrique_avant'].map((creneau, id) => ({ id, url: '', creneau })),
      } })
      ouvrir(arret())
      expect(await screen.findByRole('button', { name: 'Photo Chantier nettoyé, pas choisie' })).toBeInTheDocument()
      const longue = screen.getByRole('button', { name: 'Photo Tableau electrique avant, pas choisie' })
      expect(longue.querySelector('.ch-fin__moment')).toHaveTextContent(/^avant$/)
    })

    it('la pastille du nom tient sur une ligne de 22 px', () => {
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      const regle = /\.ch-fin__photo-nom \{([^}]*)\}/.exec(css)[1]
      expect(regle).toContain('height: 22px')
      expect(regle).toContain('white-space: nowrap')
      expect(css).not.toContain('data-long') // plus de variante sur deux lignes
    })
  })
})

describe('Fin de journée — photos, mot et pied sans réseau', () => {
  const JOUR = '2026-03-10'
  const base = reponseContrat('installations', 'ma_tournee_journee', 'exemple').data.stops[0]
  const arret = (extra = {}) => ({
    ...base, installation: 12, statut: 'sur_site', retour_depot_le: null, depart_depot_le: null, arrivee_site_le: null,
    jour_chantier: { n: 2, total: 4 }, bilan_du_jour: { ...base.bilan_du_jour, duree_sur_site_min: null }, ...extra,
  })
  const lot = (choisies = [], creneaux = ['coffret', 'cablage', 'compteur', 'toiture_avant']) => ({
    max: 3, peut_choisir: true,
    photos: creneaux.map((creneau, i) => ({ id: i + 1, url: `/p/${i + 1}`, creneau, etat: choisies.includes(i + 1) ? 'choisie' : null })),
  })
  const confirmer = vi.fn()
  const ouvrir = (stop = arret()) => rendreSeul(
    <ConfirmContext.Provider value={confirmer}>
      <FinDeJournee stop={stop} date={JOUR} onRetour={() => {}} />
    </ConfirmContext.Provider>,
  )
  const reseau = () => Object.assign(new Error('Network Error'), { response: undefined })
  const bloc = () => screen.findByRole('region', { name: 'Photos pour le client' })
  const bandeau = () => document.querySelector('.ch-fin__etat')
  const pied = () => document.querySelector('.ch-fin__pied')
  const champ = () => screen.getByLabelText("Note pour l'équipe de demain")
  const appuyer = async (nom) => userEvent.click(await screen.findByRole('button', { name: nom }))
  const changerFile = () => act(async () => { notifyOfflineOutboxChange() })
  const enFileChoix = (stop, ids) => ({ client_op_id: 'c1', op_type: 'intervention.photos_client', meta: { intervention: stop.id, photos: ids } })

  beforeEach(async () => {
    envoyerPhoto.mockResolvedValue(true)
    await readCache.vider()
    vi.clearAllMocks()
    localStorage.clear()
    Object.assign(file, { ops: [], photos: [] })
    etatFile.courant = SANS_ENVOI
    confirmer.mockResolvedValue(true)
    withOfflineFallback.mockImplementation((appel) => appel().then((data) => ({ queued: false, data })))
    installationsApi.getPhotosClient.mockResolvedValue({ data: lot() })
    installationsApi.getPhotos.mockRejectedValue(reseau())
    installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [] })
    installationsApi.retourDepotMuet.mockResolvedValue({ data: {} })
    filerChoixPhotos.mockImplementation(async (id, ids) => { file.photos = [enFileChoix({ id }, ids)]; notifyOfflineOutboxChange() })
    oublierChoixPhotos.mockResolvedValue()
  })
  afterEach(() => vi.useRealTimers())

  describe('M1 — choix des photos sans réseau', () => {
    it('sans réponse du serveur, le choix est gardé : compte et rangs avancent, aucune erreur', async () => {
      installationsApi.choisirPhotosClient.mockRejectedValue(reseau())
      etatFile.courant = { ...SANS_ENVOI, ...{ pending: 1 } }
      const stop = arret()
      ouvrir(stop)
      await appuyer('Photo Compteur, pas choisie')
      await appuyer('Photo Coffret, pas choisie')
      const b = await bloc()
      expect(filerChoixPhotos).toHaveBeenLastCalledWith(stop.id, [3, 1])
      expect(within(b).getByText('2 sur 3 choisies')).toBeInTheDocument()
      expect(within(b).getByRole('button', { name: 'Photo Coffret, choisie en deuxième' })).toBeInTheDocument()
      expect(within(b).queryByRole('alert')).not.toBeInTheDocument()
      expect(JSON.parse(localStorage.getItem(`taqinor.fin-ordre-photos.${stop.id}`))).toEqual([3, 1])
      await waitFor(() => expect(bandeau()).toHaveTextContent('Votre choix de 2 photos partira'))
    })

    it('refus du serveur : dit, et le choix d’avant revient ; rien n’est mis en file', async () => {
      installationsApi.choisirPhotosClient.mockRejectedValue(Object.assign(new Error('400'), { response: { status: 400, data: { detail: 'Choix fermé.' } } }))
      ouvrir()
      await appuyer('Photo Coffret, pas choisie')
      const b = await bloc()
      expect(await within(b).findByRole('alert')).toHaveTextContent('Choix non enregistré : Choix fermé.')
      expect(within(b).getByText('0 sur 3 choisies')).toBeInTheDocument()
      expect(filerChoixPhotos).not.toHaveBeenCalled()
    })

    it('file saturée : le refus est dit et le choix d’avant remis', async () => {
      installationsApi.choisirPhotosClient.mockRejectedValue(reseau())
      filerChoixPhotos.mockRejectedValue(new Error('Mémoire du téléphone pleine.'))
      ouvrir()
      await appuyer('Photo Coffret, pas choisie')
      const b = await bloc()
      expect(await within(b).findByRole('alert')).toHaveTextContent('Choix non enregistré : Mémoire du téléphone pleine.')
      expect(within(b).getByText('0 sur 3 choisies')).toBeInTheDocument()
    })

    it('accepté en ligne : le choix gardé plus ancien est oublié, et « Envoi en cours… » pendant l’appel', async () => {
      let finir
      etatFile.courant = { ...SANS_ENVOI, ...{ online: true } }
      installationsApi.choisirPhotosClient.mockImplementation(() => new Promise((ok) => { finir = ok }))
      const stop = arret()
      ouvrir(stop)
      await appuyer('Photo Coffret, pas choisie')
      expect(bandeau()).toHaveTextContent('Envoi en cours…')
      await act(async () => finir({ data: lot([1]) }))
      expect(oublierChoixPhotos).toHaveBeenCalledWith(stop.id)
      expect(bandeau()).toHaveTextContent('Tout est envoyé.')
    })

    it('à l’ouverture le choix en file prime ; la file vidée, le serveur est relu', async () => {
      const stop = arret()
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot([4]) })
      file.photos = [enFileChoix(stop, [2, 1])]
      etatFile.courant = { ...SANS_ENVOI, ...{ pending: 1 } }
      ouvrir(stop)
      expect(await screen.findByRole('button', { name: 'Photo Cablage, choisie en premier' })).toBeInTheDocument()
      expect(within(await bloc()).getByText('2 sur 3 choisies')).toBeInTheDocument()
      expect(bandeau()).toHaveTextContent('Votre choix de 2 photos partira dès qu\'il y a du réseau. Rien n’est perdu.')
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot([1, 2]) })
      file.photos = []
      etatFile.courant = { ...SANS_ENVOI, ...{} }
      await changerFile()
      await waitFor(() => expect(installationsApi.getPhotosClient).toHaveBeenCalledTimes(2))
      expect(await screen.findByRole('button', { name: 'Photo Coffret, choisie en premier' })).toBeInTheDocument()
    })

    it('un autre envoi attend aussi : le bandeau compte des envois', async () => {
      const stop = arret()
      file.photos = [enFileChoix(stop, [2, 1])]
      etatFile.courant = { ...SANS_ENVOI, ...{ pending: 2 } }
      ouvrir(stop)
      await bloc()
      expect(bandeau()).toHaveTextContent('2 envois partiront')
    })
  })

  describe('M2 — la carte des photos sans réseau', () => {
    it('rouverte sans réseau : la dernière copie est montrée', async () => {
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot([1]) })
      const premier = ouvrir()
      await bloc()
      premier.unmount()
      installationsApi.getPhotosClient.mockRejectedValue(reseau())
      ouvrir()
      expect(within(await bloc()).getByText('1 sur 3 choisies')).toBeInTheDocument()
    })

    it('ni réponse ni copie : la carte reste et le dit, puis se relit au retour du réseau', async () => {
      installationsApi.getPhotosClient.mockRejectedValue(reseau())
      ouvrir()
      expect(await bloc()).toHaveTextContent(
        'Photos non chargées : pas de réseau, ou serveur injoignable. Elles reviendront avec le réseau.')
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot() })
      await act(async () => { window.dispatchEvent(new Event('online')) })
      expect(await screen.findByRole('button', { name: 'Photo Coffret, pas choisie' })).toBeInTheDocument()
    })

    it('refus 403 : pas de carte', async () => {
      installationsApi.getPhotosClient.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }))
      ouvrir()
      await waitFor(() => expect(installationsApi.getPhotosClient).toHaveBeenCalled())
      await act(async () => {})
      expect(screen.queryByRole('region', { name: 'Photos pour le client' })).not.toBeInTheDocument()
    })
  })

  describe('bandeau, fenêtre et pied', () => {
    it('mot écrit non parti : jamais « Tout est envoyé. », et le pied ne le tait pas avec des photos choisies', async () => {
      etatFile.courant = { ...SANS_ENVOI, ...{ online: true } }
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot([1]) })
      ouvrir()
      await bloc()
      expect(bandeau()).toHaveTextContent('Tout est envoyé.')
      await userEvent.type(champ(), 'Voir le coffret.')
      expect(bandeau()).toHaveTextContent('Le mot pour demain partira avec « Terminer la journée ».')
      expect(bandeau()).toHaveAttribute('data-etat', 'attente')
      expect(pied()).toHaveTextContent('Le client verra : étape, 1 photo relue par le bureau.')
      expect(pied()).not.toHaveTextContent('Le mot part aussi')
    })

    it('journée finie, mot non parti : « n’est pas encore envoyé »', async () => {
      etatFile.courant = { ...SANS_ENVOI, ...{ online: true } }
      localStorage.setItem(`taqinor.fin-mot.${base.id}`, JSON.stringify({ jour: JOUR, texte: 'Voir le coffret.' }))
      ouvrir(arret({ statut: 'terminee', retour_depot_le: '2026-03-10T17:00:00Z' }))
      expect(bandeau()).toHaveTextContent('Le mot pour demain n’est pas encore envoyé.')
    })

    it('un envoi en ligne sans réponse : « Envoi en cours… »', async () => {
      etatFile.courant = { ...SANS_ENVOI, ...{ online: true } }
      ouvrir()
      let finir
      act(() => { suivreEnvoi(() => new Promise((ok) => { finir = ok })) })
      expect(bandeau()).toHaveTextContent('Envoi en cours…')
      await act(async () => finir())
      expect(bandeau()).toHaveTextContent('Tout est envoyé.')
    })

    it('un retour déjà noté : la fenêtre dit qu’il sera remplacé', async () => {
      confirmer.mockResolvedValue(false)
      ouvrir(arret({ retour_depot_le: '2026-03-10T16:42:00Z', depart_depot_le: '2026-03-10T17:10:00Z' }))
      await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
      expect(confirmer.mock.calls[0][0].description).toMatch(/^Un retour est déjà noté à \d\d:42 : il sera remplacé\. /)
    })

    it('retour en file : le pied garde l’heure du geste', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-03-10T16:42:00Z'))
      const stop = arret()
      withOfflineFallback.mockImplementation(async () => {
        file.ops = [{ op_type: 'intervention.retour', payload: { intervention: stop.id } }]
        return { queued: true }
      })
      ouvrir(stop)
      await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
      expect(await screen.findByText(/Journée terminée à \d\d:42\. Gardé sur le téléphone/)).toBeInTheDocument()
    })
  })

  describe('forme', () => {
    it('un message passager se pose sous l’en-tête, jamais sur le nom du chantier', () => {
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      const [, haut] = /body:has\(\.ch-fin\) \[data-sonner-toaster\]\[data-y-position='top'\] \{ top: (\d+)px/.exec(css)
      expect(Number(haut)).toBeGreaterThanOrEqual(10 + 56) // marge du cadre + en-tête
    })

    it('« Au total » : une seule phrase, « séries », sans le relevé du jour', () => {
      ouvrir(arret({ bilan_du_jour: { ...base.bilan_du_jour, panneaux_poses: 97, series_jour: 98, series_total: 98 }, series: { total: 222, faits: 98, jour: 98 } }))
      const ligne = screen.getByText(/^Au total/).closest('li')
      expect(ligne.textContent).toBe('Au total : 98 sur 222, séries relevées')
    })

    it.each([
      [11, 11, 11, "Check-list du jour : 11 sur 11"],
      [8, 11, 3, "Check-list : 8 sur 11, dont 3 aujourd'hui"],
      [8, 11, 1, "Check-list : 8 sur 11, dont 1 aujourd'hui"],
      [8, 11, 0, "Check-list : 8 sur 11, rien aujourd'hui"],
      [0, 11, 0, "Check-list : 0 sur 11"],
    ])('check-list %i sur %i, %i du jour : le même nombre ne se dit pas deux fois', (faits, total, jour, attendu) => {
      ouvrir(arret({ checklist: { ...base.checklist, faits, total }, bilan_du_jour: { ...base.bilan_du_jour, checklist_jour: { faits: jour, total } } }))
      expect(screen.getByText(/^Check-list/).closest('li').textContent).toBe(attendu)
    })

    it.each([
      [0, '0 panneau posé', '0 photo', 'Au total : 0 sur 216, série relevée'],
      [1, '1 panneau posé', '1 photo', 'Au total : 1 sur 216, série relevée'],
      [2, '2 panneaux posés', '2 photos', 'Au total : 2 sur 216, séries relevées'],
    ])('%i : le libellé s’accorde au nombre', (n, panneaux, photos, total) => {
      ouvrir(arret({ bilan_du_jour: { ...base.bilan_du_jour, panneaux_poses: n, photos: n, series_total: n }, series: { ...base.series, total: 216 } }))
      const chiffres = [...document.querySelectorAll('.ch-fin__chiffre')].map((c) => [...c.children].map((e) => e.textContent).join(' '))
      expect(chiffres.slice(0, 2)).toEqual([panneaux, photos])
      expect(screen.getByText(/^Au total/).closest('li').textContent).toBe(total)
    })

    it('noms de photo courts : un ou deux mots, sans coupe, le nom complet dit', async () => {
      const creneaux = ['vue_ensemble', 'pose', 'onduleur', 'tableau', 'toiture']
      const libelles = ["Vue d'ensemble de l'installation", 'Pose des panneaux', 'Onduleur installé et raccordé',
        'Tableau électrique (après)', 'Toiture avant pose']
      installationsApi.getPhotosClient.mockResolvedValue({ data: lot([], creneaux) })
      installationsApi.getPhotos.mockResolvedValue({ data: { groupes: { a: creneaux.map((cle, i) => ({ cle, libelle: libelles[i] })) } } })
      ouvrir()
      expect(await screen.findByRole('button', { name: `Photo ${libelles[0]}, pas choisie` })).toBeInTheDocument()
      expect([...document.querySelectorAll('.ch-fin__photo-nom')].map((n) => [...n.children].map((c) => c.textContent).join(' ')))
        .toEqual(['Ensemble', 'Panneaux', 'Onduleur', 'Tableau après', 'Toiture avant'])
    })

    it('la dictée : « Dicter » hors écoute, « Arrêter » pendant, basculés par la feuille', () => {
      window.SpeechRecognition = class { start() {} stop() {} }
      ouvrir()
      expect([...document.querySelectorAll('.ch-fin__dictee-libelle')].map((e) => [e.dataset.ecoute, e.textContent]))
        .toEqual([['non', 'Dicter'], ['oui', 'Arrêter']])
      delete window.SpeechRecognition
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      expect(css).toContain(".ch-fin__dictee:has(button[aria-pressed='true']) .ch-fin__dictee-libelle[data-ecoute='oui'] { display: block; }")
      expect(css).toContain(".ch-fin__dictee-libelle[data-ecoute='oui'] { display: none; }")
    })

    it('photo du nettoyage pas prise : la ligne garde 26 px au toucher, l’appui de 44 px déborde sans la grandir', () => {
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      const regle = (nom) => css.split(`.chantiers-v2 ${nom} {`)[1].split('}')[0]
      expect(regle('.ch-fin__photo-nettoye')).toMatch(/[^-]height: 20px; min-height: 0;/) // l'ERP pose 44 px sur tout bouton au toucher
      expect(regle('.ch-fin__photo-nettoye::before')).toContain('inset: -12px -4px')
      expect(regle('.ch-fin__ligne')).toContain('min-height: 26px')
    })

    it('le bandeau d’envoi ne recouvre jamais une carte : le corps défile entre l’en-tête et lui', () => {
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      expect(css).toMatch(/\.chantiers-v2\.ch-fin \{[^}]*[^-]height: 100dvh;/)
      expect(css).not.toContain('sticky') // un bas collé passerait sur les cartes d'un écran très court
      expect(css).toMatch(/\.ch-fin__corps \{[^}]*flex: 1 1 0; min-height: 120px; overflow-y: auto;/)
      ouvrir()
      const corps = document.querySelector('.ch-fin__corps')
      expect(corps).toContainElement(screen.getByRole('region', { name: 'Un mot pour demain' }))
      expect(corps).not.toContainElement(document.querySelector('.ch-fin__etat'))
    })

    it('le nom du client tient sur deux lignes avant d’être coupé, ici et sur le chantier (C03)', () => {
      const lire = (f) => readFileSync(`src/styles/chantiers/${f}`, 'utf8')
      const regle = (css, selecteur) => css.split('}').find((r) => r.trim().split('{')[0].trim().endsWith(selecteur)) ?? ''
      for (const bloc of [regle(lire('69-fin-de-journee.css'), '.chantiers-v2 .ch-fin__sous'),
        regle(lire('68-sur-le-toit.css'), '.chantiers-v2 .ch-toit__titre strong')]) {
        expect(bloc).toMatch(/-webkit-line-clamp: 2;/)
        expect(bloc).not.toMatch(/nowrap/)
      }
      expect(regle(lire('68-sur-le-toit.css'), '.chantiers-v2 .ch-toit__titre small')).toMatch(/text-wrap: balance;/)
      // À quatre lignes, le bandeau garde un air : le titre ne touche pas le bord de l’écran.
      expect(regle(lire('68-sur-le-toit.css'), '.chantiers-v2 .ch-toit__tete')).toMatch(/padding: 4px 12px 4px 4px;/)
    })
    it('la feuille : titre à x 70, corps à y 78, phrase du pied centrée sur 36 px', () => {
      const css = readFileSync('src/styles/chantiers/69-fin-de-journee.css', 'utf8')
      expect(css).toMatch(/\.ch-fin__entete \{\s*display: flex; align-items: center; gap: 6px/)
      expect(css).toMatch(/\.ch-fin__corps \{[^}]*margin: 0 -12px; padding: 4px 16px 0;/)
      // Les trois chiffres : 30 px de nombre et 18 px de libellé, collés, dans un bloc de 50 px.
      expect(css).toMatch(/\.ch-fin__chiffres \{ display: flex; min-height: 50px; \}/)
      expect(css).not.toMatch(/\.ch-fin__chiffre \{[^}]*gap/)
      expect(css).toMatch(/\.ch-fin__aide \{\s*display: flex; align-items: center; justify-content: center; min-height: 36px;/)
    })
  })

  describe('Tour 4 — le mot pour demain sans réseau', () => {
    const garde = (stop, serverError) => ({ client_op_id: 'm1', op_type: 'intervention.mot_demain', serverError,
      meta: { intervention: stop.id, chantier: 12, corps: 'Un mot pour demain : Rangée nord' } })
    it('il rejoint la file, et l’écran dit « gardé », pas « envoyé » ; sorti de la file, la mention part', async () => {
      const stop = arret()
      installationsApi.noterMuet.mockRejectedValue(reseau())
      filerMot.mockImplementation(async () => { file.photos = [garde(stop)] })
      ouvrir(stop)
      await userEvent.type(champ(), 'Rangée nord')
      await appuyer(/Terminer la journée/)
      await waitFor(() => expect(filerMot).toHaveBeenCalledTimes(1))
      await changerFile()
      const carte = screen.getByRole('region', { name: 'Un mot pour demain' })
      expect(carte).toHaveTextContent('Rangée nord')
      expect(within(carte).getByText('Gardé sur le téléphone, envoyé au retour du réseau.')).toBeInTheDocument()
      file.photos = []
      await changerFile()
      expect(within(carte).queryByText(/Gardé sur le téléphone/)).not.toBeInTheDocument()
    })
    it('refusé à l’envoi : la raison est dite, le mot reste lu', async () => {
      const stop = arret()
      file.photos = [garde(stop, 'Chantier archivé.')]
      ouvrir(stop)
      expect(await screen.findByText(/Mot refusé par le serveur \(Chantier archivé\)\. Il reste sur le téléphone\./)).toBeInTheDocument()
    })
  })

  describe('mot pour demain que le serveur refusera à ce compte', () => {
    const carte = () => screen.queryByRole('region', { name: 'Un mot pour demain' })
    const saisie = () => screen.queryByLabelText("Note pour l'équipe de demain")
    it.each([
      ['accepté', { chantier_noter: true }, {}, true],
      ['clé non servie', undefined, {}, true],
      ['refusé', { chantier_noter: false }, {}, false],
      ['refusé au chantier, arrêt sans chantier', { chantier_noter: false, noter: true }, { installation: null }, true],
      ['refusé à l’intervention, arrêt sans chantier', { noter: false }, { installation: null }, false],
    ])('%s : le champ et la carte', (_nom, ecritures, extra, ouvert) => {
      ouvrir(arret({ ...extra, ecritures }))
      expect(!!saisie()).toBe(ouvert)
      expect(!!carte()).toBe(ouvert)
      expect(!!screen.queryByText(/et le mot pour demain\./)).toBe(ouvert)
    })

    it('un ancien brouillon n’est ni envoyé ni annoncé, et reste sur le téléphone', async () => {
      const stop = arret({ ecritures: { chantier_noter: false } })
      const garde = JSON.stringify({ jour: JOUR, texte: 'Rangée nord', essai: null })
      localStorage.setItem(`taqinor.fin-mot.${stop.id}`, garde)
      ouvrir(stop)
      expect(screen.queryByText(/Le mot pour demain partira/)).toBeNull()
      await appuyer(/Terminer la journée/)
      await waitFor(() => expect(installationsApi.retourDepotMuet).toHaveBeenCalledTimes(1))
      expect(confirmer.mock.calls[0][0].description).not.toMatch(/mot pour demain/)
      expect(installationsApi.noterMuet).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Envoyer le mot' })).toBeNull()
      expect(localStorage.getItem(`taqinor.fin-mot.${stop.id}`)).toBe(garde)
    })

    it('un mot déjà laissé reste lu, sans champ', async () => {
      const stop = arret({ ecritures: { chantier_noter: false } })
      file.photos = [{ client_op_id: 'm1', op_type: 'intervention.mot_demain',
        meta: { intervention: stop.id, chantier: 12, corps: 'Un mot pour demain : Rangée nord' } }]
      ouvrir(stop)
      expect(await screen.findByText(/Rangée nord/)).toBeInTheDocument()
      expect(saisie()).toBeNull()
    })
  })

  describe('fin de journée que le serveur refusera à ce compte', () => {
    const bouton = (name) => screen.queryByRole('button', { name })
    it.each([
      ['accepté', { retour: true }, true],
      ['clé non servie', undefined, true],
      ['refusé', { retour: false }, false],
    ])('retour %s : « Terminer la journée » et sa phrase', (_nom, ecritures, ouvert) => {
      ouvrir(arret({ ecritures }))
      expect(!!bouton(/Terminer la journée/)).toBe(ouvert)
      expect(!!screen.queryByText(/Enregistre votre retour au dépôt/)).toBe(ouvert)
    })

    it('retour refusé, mot accepté : le mot part par son propre bouton', async () => {
      ouvrir(arret({ ecritures: { retour: false, chantier_noter: true } }))
      await userEvent.type(champ(), 'Rangée nord')
      expect(screen.queryByText(/partira avec « Terminer la journée »/)).toBeNull()
      await appuyer('Envoyer le mot')
      await waitFor(() => expect(installationsApi.noterMuet).toHaveBeenCalledTimes(1))
      expect(installationsApi.retourDepotMuet).not.toHaveBeenCalled()
    })

    it('retour déjà noté puis refusé : la journée finie reste dite', () => {
      ouvrir(arret({ statut: 'terminee', retour_depot_le: `${JOUR}T17:30:00Z`, ecritures: { retour: false } }))
      expect(bouton(/Journée terminée/)).toBeDisabled()
      expect(screen.getByText(/Retour au dépôt enregistré à/)).toBeInTheDocument()
    })

    it.each([
      ['accepté', { statut: true }, true],
      ['clé non servie', undefined, true],
      ['refusé', { statut: false }, false],
    ])('statut %s : « Terminer l’intervention »', (_nom, ecritures, ouvert) => {
      ouvrir(arret({ jour_chantier: { n: 4, total: 4 }, retour_depot_le: `${JOUR}T17:30:00Z`, journee_terminee_le: `${JOUR}T17:30:00Z`, ecritures }))
      expect(screen.getByRole('alert')).toHaveTextContent('L’intervention n’est pas passée à « Terminée »')
      expect(!!bouton('Terminer l’intervention')).toBe(ouvert)
      expect(!!screen.queryByText(/le statut part quand le serveur/)).toBe(ouvert)
    })
  })

  describe('Tour 5 — Fin de journée', () => {
    it('T4-FIN-5 — la place de « Pour le client » est tenue pendant la lecture', async () => {
      let repondre
      installationsApi.getPhotosClient.mockImplementation(() => new Promise((ok) => { repondre = ok }))
      const { container } = ouvrir()
      expect(container.querySelector('.ch-fin__attente')).toBeInTheDocument()
      await act(async () => repondre({ data: lot() }))
      await bloc()
      expect(container.querySelector('.ch-fin__attente')).toBeNull()
    })
    it('T4-FIN-6 — la dernière photo retirée : « Votre choix de photos partira »', async () => {
      const stop = arret()
      file.photos = [enFileChoix(stop, [])]
      etatFile.courant = { ...SANS_ENVOI, ...{ pending: 1 } }
      ouvrir(stop)
      await waitFor(() => expect(bandeau()).toHaveTextContent('Votre choix de photos partira dès qu\'il y a du réseau.'))
    })
    it('T4-FIN-7 — mot non relu sans réseau : relu quand le réseau revient', async () => {
      installationsApi.getHistoriqueMuet.mockRejectedValue(reseau())
      ouvrir(arret({ statut: 'terminee', retour_depot_le: `${JOUR}T17:00:00Z` }))
      expect(await screen.findByText(/n’a pas pu être relu/)).toBeInTheDocument()
      installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [{ body: 'Un mot pour demain : Rangée nord', created_at: `${JOUR}T17:00:00Z` }] })
      await act(async () => { window.dispatchEvent(new Event('online')) })
      expect(await screen.findByText(/Mot laissé pour demain.*Rangée nord/)).toBeInTheDocument()
    })
    it('T5-FIN-1 et T4-FIN-3 — un seul point ; refus et bandeau restent au-dessus du pied', async () => {
      withOfflineFallback.mockRejectedValue({ response: { status: 500, data: { detail: 'Prévenez-nous si cela persiste.' } } })
      ouvrir()
      await appuyer(/Terminer la journée/)
      const refus = await screen.findByRole('alert')
      expect(refus.textContent).toMatch(/[^.]\.$/)
      const bas = document.querySelector('.ch-fin__bas')
      for (const e of [refus, bandeau(), pied()]) expect(bas).toContainElement(e)
    })
  })

  describe('Tour 6 — Fin de journée', () => {
    const FINI = { statut: 'terminee', retour_depot_le: `${JOUR}T17:00:00Z` }
    const ligne = (id, body, heure) => ({ id, body, created_at: `${JOUR}T${heure}:00Z` })
    const PRECEDENT = ligne(4, 'Un mot pour demain : Rangée nord', '09:00')
    const MASQUEE = ligne(9, '[montant réservé au bureau]', '17:00')
    const carte = () => screen.findByRole('region', { name: 'Un mot pour demain' })

    it('T5-FIN-1 — le refus du mot se lit dans sa carte, pas dans le bas collé', async () => {
      installationsApi.noterMuet.mockRejectedValue({ response: { status: 500, data: { detail: 'Refus du serveur.' } } })
      ouvrir()
      await userEvent.type(champ(), 'Rangée sud')
      await appuyer(/Terminer la journée/)
      const refus = await screen.findByText(/note non enregistrée/)
      expect(await carte()).toContainElement(refus)
      expect(document.querySelector('.ch-fin__bas')).not.toContainElement(refus)
      expect(champ()).toHaveValue('Rangée sud')
    })
    it('T6-FIN-1 — ligne masquée en entier, reconnue par son identifiant : jamais le mot précédent', async () => {
      const stop = arret(FINI)
      noterMotEnvoye(stop.id, 9)
      installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [PRECEDENT, MASQUEE] })
      ouvrir(stop)
      expect(await screen.findByText(/Votre mot est enregistré\. Il contient un montant réservé au bureau/)).toBeInTheDocument()
      expect(await carte()).not.toHaveTextContent('Rangée nord')
    })
    it('T6-FIN-1 — ligne masquée non reconnue : « n’a pas pu être relu », jamais le mot précédent', async () => {
      installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [MASQUEE, PRECEDENT] })
      ouvrir(arret(FINI))
      expect(await screen.findByText(/n’a pas pu être relu/)).toBeInTheDocument()
      expect(await carte()).not.toHaveTextContent('Rangée nord')
    })
    it('T6-FIN-1 — seule l’expression est masquée : le mot se relit, le reste intact', async () => {
      installationsApi.getHistoriqueMuet.mockResolvedValue({ data: [PRECEDENT, ligne(9, 'Un mot pour demain : prévoir [montant réservé au bureau] et la nacelle', '17:00')] })
      ouvrir(arret(FINI))
      expect(await screen.findByText(/prévoir \[montant réservé au bureau\] et la nacelle/)).toBeInTheDocument()
    })
  })
})

describe('Journée finie ou non — la même réponse sur chaque écran', () => {
  const RETOUR = '2026-12-18T17:30:00'
  afterEach(() => localStorage.clear())
  describe('etatJournee — une seule réponse pour tous les écrans du téléphone (rejeu P4-1, défaut 8)', () => {
    it.each([
      ['en cours', { statut: 'sur_site' }, null],
      ['retour, jour 2 sur 4', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: { n: 2, total: 4 } }, 'finie'],
      ['retour, dernier jour non terminé', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: { n: 4, total: 4 } }, 'retour'],
      ['retour, sans rang', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: null }, 'retour'],
      ['terminée', { statut: 'terminee' }, 'finie'],
      ['aucun arrêt', null, null],
    ])('%s : même réponse que Ma journée', (_cas, stop, attendu) => {
      expect(etatJournee(stop)).toBe(attendu)
      expect(deMaJournee(stop)).toBe(attendu)
    })
    it('statut absent ou inconnu : jamais « finie » (les gestes de travail restent)', () => {
      expect(etatJournee({ jour_chantier: { n: 2, total: 4 } })).toBeNull()
      expect(etatJournee({ statut: 'inconnu' })).toBeNull()
    })
    it('état servi par arrêt : il décide seul, quelles que soient les heures notées', () => {
      const servi = { id: 4, statut: 'sur_site', depart_depot_le: '2026-12-18T07:30:00Z', arrivee_site_le: '2026-12-18T08:12:00Z', jour_chantier: { n: 2, total: 4 } }
      const fin = '2026-12-18T02:37:00Z'
      const finie = { ...servi, retour_depot_le: fin, journee_terminee_le: fin }
      expect(etatJournee(finie)).toBe('finie')
      expect(finDeJourneeLe(finie)).toBe(fin)
      expect(etatJournee({ ...finie, jour_chantier: { n: 4, total: 4 } })).toBe('retour')
      // Reportée après un retour de la veille : le serveur la dit ouverte.
      const reprise = { ...servi, retour_depot_le: '2026-12-17T17:00:00Z', journee_terminee_le: null }
      expect(etatJournee(reprise)).toBeNull()
      expect(finDeJourneeLe(reprise)).toBeNull()
    })
    it('reparti du dépôt après le retour : la journée a repris', () => {
      expect(etatJournee({ statut: 'en_route', retour_depot_le: RETOUR, depart_depot_le: '2026-12-19T07:30:00', jour_chantier: { n: 2, total: 4 } })).toBeNull()
    })

    // Verdict du tour 2 — la note prise sur le téléphone à « Terminer la journée ».
    it('terminée ici, départ horodaté après le retour (horloges décalées) : reste finie', () => {
      const stop = { id: 4, statut: 'sur_site', retour_depot_le: RETOUR, depart_depot_le: '2026-12-18T18:00:00', jour_chantier: { n: 2, total: 4 } }
      expect(etatJournee(stop)).toBeNull()
      noterJourneeTerminee(stop, 'Finir la rangée nord')
      expect(etatJournee(stop)).toBe('finie')
      expect(journeeTermineeIci(stop).mot).toBe('Finir la rangée nord')
    })
    it('terminée ici sans réseau (retour pas encore connu du serveur) : finie ; un nouveau départ la rouvre', () => {
      const stop = { id: 4, statut: 'sur_site', retour_depot_le: null, depart_depot_le: '2026-12-18T07:30:00', jour_chantier: { n: 2, total: 4 } }
      noterJourneeTerminee(stop)
      expect(etatJournee(stop)).toBe('finie')
      expect(etatJournee({ ...stop, id: 5 })).toBeNull()
      // L'heure de fin : celle notée ici, qu'un mot renvoyé plus tard ne déplace pas ; le retour du serveur ensuite.
      const fin = finDeJourneeLe(stop)
      expect(fin).toBe(journeeTermineeIci(stop).fin)
      noterJourneeTerminee(stop, 'un mot de plus')
      expect(finDeJourneeLe(stop)).toBe(fin)
      expect(finDeJourneeLe({ ...stop, retour_depot_le: RETOUR })).toBe(RETOUR)
      expect(finDeJourneeLe({ ...stop, id: 5 })).toBeNull()
      expect(etatJournee({ ...stop, depart_depot_le: '2026-12-19T07:30:00' })).toBeNull()
    })
  })

  describe('tour 3 — un autre téléphone, sans la note locale', () => {
    beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-24T05:30:00Z')) })
    afterEach(() => vi.useRealTimers())
    const arret = { id: 4, statut: 'sur_site', jour_chantier: { n: 2, total: 4 }, retour_depot_le: '2026-12-24T05:20:00Z' }
    it('un départ encore à venir ne rouvre pas la journée', () => {
      expect(etatJournee({ ...arret, depart_depot_le: '2026-12-24T07:40:00Z' })).toBe('finie')
    })
    it('un vrai départ après le retour la rouvre', () => {
      expect(etatJournee({ ...arret, depart_depot_le: '2026-12-24T05:25:00Z' })).toBeNull()
    })
  })
})
