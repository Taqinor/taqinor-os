// Nouveau fichier car : vue neuve (ACHT1361 — téléphone « Fin de journée »).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FinDeJournee from './FinDeJournee'

vi.mock('../../../api/installationsApi', () => ({
  default: {
    noter: vi.fn(() => Promise.resolve({ data: {} })),
    noterIntervention: vi.fn(() => Promise.resolve({ data: {} })),
    retourDepot: vi.fn(() => Promise.resolve({ data: {} })),
    getLienRapportIntervention: vi.fn(),
  },
}))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour' },
  withOfflineFallback: vi.fn((appel) => appel().then((data) => ({ queued: false, data }))),
}))
// C8 — la liste de préparation existante s'ouvre sur place (ses appels sont testés chez elle).
vi.mock('../InterventionFieldExecution', () => ({
  PreparationPanel: ({ intervention }) => <section aria-label="Liste de préparation">préparation {intervention.id}</section>,
}))
const fileHorsLigne = { online: false, pending: 2, pendingPhotos: 1, failed: [], flushing: false }
const etatFile = vi.hoisted(() => ({ courant: null }))
vi.mock('../offline/useFieldOutbox', () => ({
  useFieldOutbox: () => ({ ...etatFile.courant, flush: vi.fn() }),
}))

import installationsApi from '../../../api/installationsApi'
import { withOfflineFallback } from '../offline/fieldOutbox'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const arret = (variante) => ({
  ...reponseContrat('installations', 'ma_tournee_journee', variante).data.stops[0],
  installation: 12, client_nom: 'Usine Atlas Plast', statut: 'sur_site', contact_site_telephone: '0661000000',
})
const DATE = reponseContrat('installations', 'ma_tournee_journee').data.date
// NEUF-C — le DERNIER jour de pose (ou un arrêt d'un jour) tente « Terminée ».
const dernierJour = (stop) => ({ ...stop, jour_chantier: { n: stop.jour_chantier.total, total: stop.jour_chantier.total } })

beforeEach(() => {
  vi.clearAllMocks()
  etatFile.courant = fileHorsLigne
  delete window.SpeechRecognition
})

describe('FinDeJournee (ACHT1361)', () => {
  it('le bilan servi se remplit seul ; null se lit « à renseigner » ; un seul bouton or', () => {
    const stop = arret('exemple')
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
    expect(within(auj).getByText(String(b.series_jour))).toBeInTheDocument()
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
    expect(installationsApi.noter).toHaveBeenCalledWith(12, 'Un mot pour demain : Reste la rangée nord.')
    expect(withOfflineFallback).toHaveBeenCalledWith(expect.any(Function), 'intervention.retour', { intervention: stop.id })
    expect(installationsApi.retourDepot).toHaveBeenCalledWith(stop.id)
    // fin-tel — confirmation visible, qui n'a pas l'air d'un bouton ; le mot parti reste en écho.
    const confirme = await screen.findByText('Journée terminée, envoyée.')
    expect(confirme.closest('button')).toBeNull()
    expect(confirme.closest('.ch-fin__confirme').querySelector('svg')).not.toBeNull()
    expect(screen.getByText('Votre mot pour demain : « Reste la rangée nord. »')).toBeInTheDocument()
    expect(screen.queryByLabelText("Note pour l'équipe de demain")).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Journée terminée/ })).toBeDisabled()
    // Un second appui n'envoie rien : UN noter, UN retour.
    await userEvent.click(screen.getByRole('button', { name: /Journée terminée/ }))
    expect(installationsApi.noter).toHaveBeenCalledTimes(1)
    expect(installationsApi.retourDepot).toHaveBeenCalledTimes(1)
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

  it('fix-tel S2 — un double appui n’envoie qu’UN retour ; hors ligne : « en attente d’envoi »', async () => {
    let finir
    installationsApi.retourDepot.mockImplementationOnce(() => new Promise((ok) => { finir = ok }))
    withOfflineFallback.mockImplementationOnce((appel) => appel().then(() => ({ queued: true })))
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    const bouton = screen.getByRole('button', { name: /Terminer la journée/ })
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    await userEvent.click(bouton)
    finir({ data: {} })
    expect(await screen.findByText(/Journée terminée, en attente d’envoi/)).toBeInTheDocument()
    expect(installationsApi.retourDepot).toHaveBeenCalledTimes(1)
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
    expect(installationsApi.retourDepot).toHaveBeenCalledTimes(1)
  })

  it('C8 — rouverte après un refus (retour noté, statut encore « À préparer ») : rien ne dit « terminée »', () => {
    const stop = { ...dernierJour(arret('exemple')), statut: 'a_preparer', retour_depot_le: '2026-12-18T17:30:00' }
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
    expect(await screen.findByText('Journée terminée, envoyée.')).toBeInTheDocument()
    expect(installationsApi.retourDepot).toHaveBeenCalledWith(stop.id)
    // La journée est relue (null), aucune dérivation vers « Terminée ».
    expect(onTerminee).toHaveBeenCalledWith(null)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(`Jour ${n} sur ${total} : l’intervention reste ouverte ; elle passe à « Terminée » le dernier jour de pose.`)).toBeInTheDocument()
  })

  it('NEUF-C — jour intermédiaire rouvert après le retour : rien ne dit « pas passée à Terminée »', () => {
    const stop = { ...arret('exemple'), retour_depot_le: '2026-12-18T17:30:00' }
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
    installationsApi.noter.mockRejectedValueOnce(new Error('réseau'))
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    await userEvent.type(screen.getByLabelText("Note pour l'équipe de demain"), 'Rangée nord')
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Le texte reste ici.')
    expect(screen.getByLabelText("Note pour l'équipe de demain")).toHaveValue('Rangée nord')
  })

  it('ACHT1414 / ACHT1408 C — total servi : « Au total : 148 sur 216 numéros relevés », un constat coché', () => {
    const stop = arret('exemple')
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`Au total : ${stop.bilan_du_jour.series_total} sur ${stop.series.total} numéros relevés`)
    // Maquette TelPhotos : la ligne du total est un relevé fait (coche), pas un rond vide.
    const ligne = within(auj).getByText(/numéros relevés/).closest('li')
    expect(ligne).toHaveAttribute('data-fait', 'true')
    expect(within(ligne).getByRole('img', { name: 'fait' })).toBeInTheDocument()
  })

  it('lot 3 (ACHT1408 écart 5) — aucun rond vide : 0 relevé aujourd’hui se dit sur la ligne du total, sans ligne à part', () => {
    const base = arret('exemple')
    const stop = { ...base, bilan_du_jour: { ...base.bilan_du_jour, series_jour: 0, checklist_jour: { faits: 0, total: 11 } } }
    const { container } = render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj).not.toHaveTextContent(/Numéros de série relevés aujourd/)
    expect(auj.textContent).toContain(`numéros relevés · 0 aujourd'hui`)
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

  it('ACHT1408 A — après « Terminer », le constat a le rôle status, aucun bouton ne dit « envoyée »', async () => {
    etatFile.courant = { online: true, pending: 0, pendingPhotos: 0, failed: [], flushing: false }
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    const constat = await screen.findByText('Journée terminée, envoyée.')
    expect(constat).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('button', { name: /envoyée/ })).not.toBeInTheDocument()
  })

  it('ACHT1408 — rouverte une fois terminée (retour servi, statut « terminee ») : bouton éteint, aucun second retour', async () => {
    const stop = { ...arret('exemple'), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={vi.fn()} />)
    const bouton = screen.getByRole('button', { name: /Journée terminée/ })
    expect(bouton).toBeDisabled()
    await userEvent.click(bouton)
    expect(installationsApi.retourDepot).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Terminer la journée/ })).not.toBeInTheDocument()
  })

  it('fix-tel S2 — « 148 numéros relevés · total à renseigner » (total null)', () => {
    const base = arret('exemple')
    const stop = { ...base, series: { ...base.series, total: null } }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(auj.textContent).toContain(`${stop.bilan_du_jour.series_total} numéros relevés · total à renseigner`)
    expect(auj.textContent).not.toMatch(/relevés sur/)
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
    const stop = { ...arret('exemple'), statut: 'terminee', retour_depot_le: '2026-12-18T17:30:00' }
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(attendu)
    expect(document.body.textContent).not.toMatch(/undefined/)
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
  })
})
