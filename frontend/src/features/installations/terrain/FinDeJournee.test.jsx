// Nouveau fichier car : vue neuve (ACHT1361 — téléphone « Fin de journée »).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render as rendreSeul, screen, within, waitFor, fireEvent } from '@testing-library/react'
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
  },
}))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour' },
  BINARY_OPS: { CHOIX_PHOTOS_CLIENT: 'intervention.photos_client', MOT_POUR_DEMAIN: 'intervention.mot_demain' },
  laisserMot: async ({ chantier, corps, cle }) => (await import('../../../api/installationsApi')).default.noterMuet(chantier, corps, cle),
  filerMot: vi.fn(() => Promise.resolve()),
  filerChoixPhotos: vi.fn(() => Promise.resolve()),
  oublierChoixPhotos: vi.fn(() => Promise.resolve()),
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
vi.mock('../offline/useFieldOutbox', () => ({
  useFieldOutbox: () => ({ ...etatFile.courant, flush: vi.fn() }),
}))

import installationsApi from '../../../api/installationsApi'
import { readCache } from '../../offlinesync/readCache'
import { filerMot, withOfflineFallback } from '../offline/fieldOutbox'
import { envoyerPhoto } from '../InterventionFieldExecution'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const arret = (variante) => ({
  ...reponseContrat('installations', 'ma_tournee_journee', variante).data.stops[0],
  installation: 12, client_nom: 'Usine Atlas Plast', statut: 'sur_site', contact_site_telephone: '0661000000',
})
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
      `Check-list : ${stop.checklist.faits} sur ${stop.checklist.total} · ${b.checklist_jour.faits} cochés aujourd'hui`)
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
    const stop = { ...dernierJour(arret('exemple')), statut: 'a_preparer', retour_depot_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Retour au dépôt noté à \d\d:\d\d\. L’intervention n’est pas passée à « Terminée » : elle est encore « À préparer »\./)
    expect(screen.queryByRole('button', { name: /Journée terminée/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Terminer l’intervention/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Ouvrir la liste de préparation' })).toBeInTheDocument()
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

  it('NEUF-C — jour intermédiaire rouvert après le retour : rien ne dit « pas passée à Terminée »', () => {
    const stop = { ...arret('exemple'), retour_depot_le: '2026-12-18T17:30:00Z' }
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

  it('ACHT1414 / ACHT1408 C — total servi : « Au total : 148 sur 216 séries relevées », un constat coché', () => {
    const stop = arret('exemple')
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`Au total : ${stop.bilan_du_jour.series_total} sur ${stop.series.total} appareils relevés`)
    // Maquette TelPhotos : la ligne du total est un relevé fait (coche), pas un rond vide.
    const ligne = within(auj).getByText(/appareils relevés/).closest('li')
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
    const ligne = within(screen.getByRole('region', { name: "Aujourd'hui" })).getByText(/appareils relevés/).closest('li')
    expect(ligne).toHaveTextContent('Au total : 0 sur 17 appareils relevés')
    expect(ligne).not.toHaveAttribute('data-fait')
    expect(within(ligne).getByRole('img', { name: 'aucun appareil relevé' })).toHaveClass('lucide-minus')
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
      expect(bloc).toHaveTextContent('Choisissez 3 photos. Le bureau les relit avant de les montrer au client.')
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

  it.each([['Technicien', 0], ['Directeur', 1]])('lot 3 (ACHT1906, D-CHL5-15) — %s, journée terminée : le lien du compte rendu reste au bureau', async (role, attendu) => {
    const store = { getState: () => ({ auth: { role_nom: role } }), subscribe: () => () => {}, dispatch: () => {} }
    render(<ReactReduxContext.Provider value={{ store }}><FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} /></ReactReduxContext.Provider>)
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
        'Le client verra les photos relues par le bureau.'))
      expect(container.querySelectorAll('.ch-fin__pied .ch-fin__aide')).toHaveLength(1)
    })

    it('C4 — la photo du chantier nettoyé tient sur la ligne, avec 44 px d’appui', async () => {
      const regle = await feuille()
      const bouton = regle('.chantiers-v2 .ch-fin__photo-nettoye')
      expect(bouton).toMatch(/height: 20px/)
      expect(bouton).not.toMatch(/min-height/)
      expect(regle('.chantiers-v2 .ch-fin__photo-nettoye::before')).toMatch(/inset: -12px -4px/)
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
      render(<FinDeJournee stop={terminee()} date={DATE} onRetour={() => {}} />)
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
    it('un onduleur relevé en plus des panneaux : « appareils » le dit, le relevé du jour n’ajoute pas de ligne', () => {
      render(<FinDeJournee stop={avecBilan({ panneaux_poses: 52, series_jour: 53 })} date={DATE} onRetour={() => {}} />)
      expect(screen.getByRole('region', { name: "Aujourd'hui" })).toHaveTextContent(/sur \d+ appareils relevésChantier|sur \d+ appareils relevés$/)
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
    it('photo ni envoyée ni mise en file : la ligne ne se coche pas, la photo reste à prendre', async () => {
      envoyerPhoto.mockResolvedValueOnce(false)
      render(<FinDeJournee stop={avecBilan({ chantier_nettoye: false })} date={DATE} onRetour={() => {}} />)
      const auj = screen.getByRole('region', { name: "Aujourd'hui" })
      await userEvent.upload(within(auj).getByLabelText('Photo du chantier nettoyé'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }))
      await waitFor(() => expect(within(auj).getByRole('button', { name: 'prendre la photo' })).toBeEnabled())
      expect(within(auj).queryByText('Chantier nettoyé, photo prise')).not.toBeInTheDocument()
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
    const rouverte = () => ({ ...arret('exemple'), installation: 12, retour_depot_le: '2026-12-18T17:30:00Z' })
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
  })

  it('fix-tel S2 — « 148 séries relevées · total à renseigner » (total null)', () => {
    const base = arret('exemple')
    const stop = { ...base, series: { ...base.series, total: null } }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`${stop.bilan_du_jour.series_total} appareils relevés · total à renseigner`)
    expect(auj.textContent).not.toMatch(/relevées sur/)
  })

  it('le compte rendu part au client en deux gestes (lien public + WhatsApp)', async () => {
    installationsApi.getLienRapportIntervention.mockResolvedValue({ data: { url: 'https://x.ma/intervention-rapport/abc', wa_url: 'https://wa.me/212661000000?text=intervention-rapport' } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    // Action secondaire : proposée une fois la journée terminée.
    expect(screen.queryByRole('button', { name: /Envoyer le compte rendu/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Envoyer le compte rendu/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/212661000000\?text=.*intervention-rapport/), '_blank', 'noopener')
    ouvrir.mockRestore()
  })

  it.each([
    ['lien absent', { data: {} }, /Le lien du compte rendu n’est pas disponible/],
    ['403', { reject: { response: { status: 403, data: { detail: 'Forbidden' } } } }, /Vous n’avez pas le droit d’envoyer ce compte rendu/],
  ])('fix-tel S2 — compte rendu %s : message clair, jamais « undefined »', async (_cas, rep, attendu) => {
    if (rep.reject) installationsApi.getLienRapportIntervention.mockRejectedValue(rep.reject)
    else installationsApi.getLienRapportIntervention.mockResolvedValue(rep)
    const stop = { ...arret('exemple'), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00Z' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(attendu)
    expect(document.body.textContent).not.toMatch(/undefined/)
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
  })
})
