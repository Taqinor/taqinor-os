import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdminOrResponsable: vi.fn(() => true) }))

import api from '../../../api/axios'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import LienDossierClient from '../admin/LienDossierClient'
import DossierClientPage from './DossierClientPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const ouvrir = () => render(
  <MemoryRouter initialEntries={['/dossier/tok']}>
    <Routes><Route path="/dossier/:token" element={<DossierClientPage />} /></Routes>
  </MemoryRouter>)

describe('PT-24 — « Votre dossier »', () => {
  it('une facture payée en partie : total, reçu, reste, PDF, et le virement s’annonce par le lien', async () => {
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    ouvrir()
    const facture = (await screen.findByText('FAC-2026-12-0041', { selector: 'p' })).closest('li')
    const dit = facture.textContent.replace(/[\u202f\u00a0]/g, ' ')
    expect(dit).toMatch(/Total.*84 000/)
    expect(dit).toMatch(/Reçu le 12\/12\/2026 \(virement\).*50 000/)
    expect(dit).toMatch(/Reste à payer.*34 000/)
    expect(within(facture).getByRole('link', { name: /Ouvrir le PDF/ }))
      .toHaveAttribute('href', '/api/django/public/portail/dossier/tok/factures/41/pdf/')
    fireEvent.click(within(facture).getByRole('button', { name: 'Payer par virement' }))
    expect(facture).toHaveTextContent('000 000 0000000000000000 00')

    api.post.mockResolvedValueOnce(reponseContrat('portail', 'mes_factures_virement'))
    fireEvent.click(within(facture).getByRole('button', { name: /^J’ai effectué le virement de la facture / }))
    fireEvent.click(within(facture).getByRole('button', { name: 'Prévenir le bureau' }))
    expect(await within(facture).findByText('Virement en vérification')).toBeInTheDocument()
    expect(api.post.mock.calls[0][0]).toBe('/public/portail/dossier/tok/factures/41/virement-effectue/')
    // Plus rien n'invite à payer une deuxième fois, ni ici ni dans « À faire ».
    expect(within(facture).getAllByRole('button').map((b) => b.textContent)).toEqual(['Corriger mon annonce de la facture FAC-2026-12-0041'])
    expect(screen.queryByRole('link', { name: /Régler la facture/ })).toBeNull()
    expect(within(facture).queryByText('À régler')).toBeNull()
    expect(within(screen.getByText('FAC-2026-11-0030').closest('li')).queryByRole('button')).toBeNull()
  })

  it('PT-28 : ce qui attend le client est en premier ; sinon la page dit qu’il n’y a rien', async () => {
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    ouvrir()
    const taches = await screen.findByRole('region', { name: 'À faire de votre côté' })
    expect(within(taches).getByRole('link', { name: /signer le devis DEV-2026-12-0012/ }))
      .toHaveAttribute('href', 'https://exemple.test/proposition/jeton')
    expect(within(taches).getByRole('link', { name: /Régler la facture/ })).toHaveAttribute('href', '#facture-41')
    cleanup()
    api.get.mockResolvedValueOnce({ data: { ...exempleContrat('portail', 'dossier_client'), a_faire: [] } })
    ouvrir()
    expect(await screen.findByText(/aucune action à faire/)).toBeInTheDocument()
  })

  it('PAR-4 : la page mène au suivi du chantier, et dit où signaler une panne', async () => {
    const corps = exempleContrat('portail', 'dossier_client')
    const avec = (chantiers) => api.get.mockResolvedValueOnce({ data: { ...corps, chantiers } })
    avec([...corps.chantiers, { id: 5, lieu: 'Rabat', suivi: '/intervention/autre', panne_signalable: false }])
    ouvrir()
    const zone = await screen.findByRole('region', { name: 'Votre installation' })
    expect(within(zone).getByRole('link', { name: 'Suivre ou signaler une panne' })).toHaveAttribute('href', corps.chantiers[0].suivi)
    expect(within(zone).getByRole('link', { name: 'Suivre votre chantier Chantier Rabat' })).toHaveAttribute('href', '/intervention/autre')
    cleanup()
    avec([])
    ouvrir()
    await screen.findByText('Votre dossier')
    expect(screen.queryByRole('region', { name: 'Votre installation' })).toBeNull()
  })

  it('PAR-1 : « visite d’abord » se dit, et la visite à demander passe devant', async () => {
    const corps = exempleContrat('portail', 'dossier_client')
    const { tache, visite } = exempleContrat('portail', 'dossier_client', 'exemple_visite')
    const avec = (a_faire, v) => api.get.mockResolvedValueOnce({
      data: { ...corps, a_faire, devis: [{ ...corps.devis[0], a_signer: false, visite: v }] } })
    avec([tache], { etat: 'a_demander', date_prevue: null, heure_debut: null })
    ouvrir()
    expect(await screen.findByRole('link', { name: 'Demander votre visite gratuite' })).toHaveAttribute('href', tache.url)
    expect(screen.getByText(/devis final, après une visite technique gratuite/)).toBeInTheDocument()
    cleanup()
    avec([], visite)
    ouvrir()
    expect(await screen.findByText('Visite technique prévue le 12/01/2027 à 09:30.')).toBeInTheDocument()
  })

  it('PT-30 : devis signé, reçu et attestation rangés sous un nom clair, avec les garanties', async () => {
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    ouvrir()
    const docs = await screen.findByRole('region', { name: 'Vos documents' })
    const base = '/api/django/public/portail/dossier/tok/documents'
    expect(within(docs).getAllByRole('link').map((a) => a.getAttribute('href')))
      .toEqual([`${base}/devis-signe/9/`, `${base}/recu/88/`, `${base}/partage/77/`])
    expect(docs).toHaveTextContent('Attestation de conformité')
    // PAR-3 — une référence ne se coupe jamais au tiret.
    expect(within(docs).getByText('DEV-2026-10-0009')).toHaveClass('whitespace-nowrap')
    expect(docs).toHaveTextContent('Garantie de pose : 2 ans')
  })

  it('PT-33 : demander une modification, ou refuser avec une raison', async () => {
    api.get.mockResolvedValue(reponseContrat('portail', 'dossier_client'))
    ouvrir()
    const devis = await screen.findByRole('region', { name: 'Votre devis' })
    fireEvent.click(within(devis).getByRole('button', { name: 'Demander une modification' }))
    api.post.mockRejectedValueOnce({ response: { status: 400, data: { texte: ['Dites-nous ce que vous voulez changer.'] } } })
    fireEvent.click(within(devis).getByRole('button', { name: 'Envoyer ma demande' }))
    expect(await within(devis).findByRole('alert')).toHaveTextContent('ce que vous voulez changer')
    fireEvent.change(within(devis).getByRole('textbox'), { target: { value: 'Six panneaux, pas huit' } })
    expect(within(devis).queryByRole('alert')).toBeNull() // C16 — corrigé : le rouge s'en va
    api.post.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client', 'exemple_reponse_devis'))
    await new Promise((r) => { setTimeout(r, 450) })
    fireEvent.click(within(devis).getByRole('button', { name: 'Envoyer ma demande' }))
    expect(await within(devis).findByText(/demandé une modification le 02\/01\/2027/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /signer le devis/ })).toBeNull()
    expect(api.post).toHaveBeenLastCalledWith('/public/portail/dossier/tok/devis/12/reponse/',
      { type: 'modifier', motif: '', texte: 'Six panneaux, pas huit' }, expect.anything())

    fireEvent.click(within(devis).getByRole('button', { name: 'Refuser' }))
    fireEvent.click(within(devis).getByRole('radio', { name: 'Le prix' }))
    api.post.mockResolvedValueOnce({ data: { reponse: { type: 'refuser', le: '2027-01-02' } } })
    fireEvent.click(within(devis).getByRole('button', { name: 'Refuser ce devis' }))
    expect(await within(devis).findByText(/refusé ce devis le/)).toBeInTheDocument()
    expect(api.post.mock.calls.at(-1)[1]).toEqual({ type: 'refuser', motif: 'prix', texte: '' })
  })

  it('CAS-1 : client à deux chantiers, la facture et le devis signé disent pour lequel', async () => {
    const d = exempleContrat('portail', 'dossier_client')
    api.get.mockResolvedValueOnce({ data: { ...d,
      factures: [{ ...d.factures[0], lieu: 'Tanger' }], documents: [{ ...d.documents[0], lieu: 'Rabat' }] } })
    ouvrir()
    expect((await screen.findByText('FAC-2026-12-0041', { selector: 'p' })).closest('li')).toHaveTextContent('Chantier Tanger')
    expect(screen.getByRole('link', { name: /Devis signé DEV-2026-10-0009/ })).toHaveTextContent('Chantier Rabat')
  })

  it('un devis sans lien ouvert dit comment le lire', async () => {
    const dossier = exempleContrat('portail', 'dossier_client')
    api.get.mockResolvedValueOnce({ data: { ...dossier, devis: dossier.devis.map((d) => ({ ...d, url: null, pdf: false })) } })
    ouvrir()
    expect(await screen.findByText('Pour le lire, demandez-nous son lien.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Lire le devis' })).toBeNull()
  })

  it('D-PP-24 (W) : sans lien ouvert, le client lit le devis officiel tout de suite', async () => {
    const dossier = exempleContrat('portail', 'dossier_client')
    api.get.mockResolvedValueOnce({ data: { ...dossier, devis: dossier.devis.map((d) => ({ ...d, url: null })) } })
    ouvrir()
    expect((await screen.findByRole('link', { name: 'Lire le devis' })).getAttribute('href'))
      .toMatch(new RegExp(`/documents/devis/${dossier.devis[0].id}/$`))
    expect(screen.queryByText('Pour le lire, demandez-nous son lien.')).toBeNull()
  })

  it('PT-38 : réseau coupé, rien n’est perdu et « Réessayer » renvoie ; trop de visites ne tue pas le lien', async () => {
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    ouvrir()
    const devis = await screen.findByRole('region', { name: 'Votre devis' })
    fireEvent.click(within(devis).getByRole('button', { name: 'Demander une modification' }))
    fireEvent.change(within(devis).getByRole('textbox'), { target: { value: 'Moins cher' } })
    api.post.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(within(devis).getByRole('button', { name: 'Envoyer ma demande' }))
    expect(await within(devis).findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(within(devis).getByRole('textbox')).toHaveValue('Moins cher')
    const facture = screen.getByText('FAC-2026-12-0041', { selector: 'p' }).closest('li')
    fireEvent.click(within(facture).getByRole('button', { name: /^J’ai effectué le virement de la facture / }))
    fireEvent.change(within(facture).getByLabelText(/Montant viré/), { target: { value: '123' } })
    api.post.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(within(facture).getByRole('button', { name: 'Prévenir le bureau' }))
    expect(await within(facture).findByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(within(facture).getByLabelText(/Montant viré/)).toHaveValue('123')
    cleanup()
    api.get.mockRejectedValueOnce({ response: { status: 429 } })
    ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Votre lien reste valable')
    // RES-7 — sans réponse du tout, la page parle de la connexion, pas d'un souci chez nous.
    cleanup()
    api.get.mockRejectedValueOnce(new Error('Network Error'))
    ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Vérifiez votre connexion internet.*Votre lien reste valable\./)
    expect(screen.queryByText('Un souci de notre côté')).toBeNull()
  })

  it('MAQ-1 : un lien mort propose d’en demander un nouveau, sans rien révéler', async () => {
    api.get.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.' } } })
    ouvrir()
    expect(await screen.findByRole('heading', { level: 1, name: "Ce lien n'est plus valide" })).toBeInTheDocument()
    api.post.mockRejectedValueOnce(new Error('Network Error'))
    fireEvent.click(screen.getByRole('button', { name: 'Demander un nouveau lien' }))
    expect(await screen.findByText(/ne compter/)).toBeInTheDocument() // sans réponse : on ne sait pas
    api.post.mockRejectedValueOnce({ response: { status: 503 } })
    fireEvent.click(screen.getByRole('button', { name: 'Demander un nouveau lien' }))
    expect(await screen.findByText(/n'est pas partie/)).toBeInTheDocument()
    api.post.mockResolvedValueOnce({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Demander un nouveau lien' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Si ce lien est reconnu')
    expect(api.post.mock.calls.at(-1)[0]).toBe('/public/portail/dossier/tok/nouveau-lien/')
  })

  it('MAQ-2, MAQ-3 : un seul bouton doré, le reste dû en grand, le RIB copié d’un appui, qui appeler', async () => {
    const ecrire = vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new Error('refusé'))
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: ecrire } })
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    const { container } = ouvrir()
    const facture = (await screen.findByText('FAC-2026-12-0041', { selector: 'p' })).closest('li')
    expect(container.querySelectorAll('.ch-suivi__confirmer')).toHaveLength(1)
    expect(within(facture).getAllByText('Reste à payer')).toHaveLength(1)
    fireEvent.click(within(facture).getByRole('button', { name: 'Payer par virement' }))
    fireEvent.click(within(facture).getByRole('button', { name: 'Copier RIB' }))
    expect(await within(facture).findByRole('button', { name: 'Copié RIB' })).toBeInTheDocument()
    expect(ecrire).toHaveBeenCalledWith('000000000000000000000000')
    fireEvent.click(within(facture).getByRole('button', { name: 'Copier Montant à virer' }))
    expect(await within(facture).findByRole('button', { name: 'Copie impossible Montant à virer' })).toBeInTheDocument()
    expect(ecrire).toHaveBeenLastCalledWith('34000,00')
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:+212522000000')
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212522000000')
    vi.unstubAllGlobals()
  })

  it('au bureau : un responsable crée puis ferme le lien ; les autres ne le voient pas', async () => {
    api.get.mockResolvedValue({ data: { url: null, expire_le: null } })
    render(<LienDossierClient clientId={7} />)
    api.post.mockResolvedValueOnce({ data: exempleContrat('portail', 'dossier_client', 'exemple_lien') })
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le lien' }))
    expect(await screen.findByLabelText('Lien à envoyer au client')).toHaveValue('https://exemple.test/dossier/jeton')
    // MSG-1 — ce qui part au client a un mot et un nom, pas une adresse nue.
    const ecrire = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: ecrire } })
    fireEvent.click(screen.getByRole('button', { name: 'Copier le message' }))
    expect(ecrire).toHaveBeenCalledWith(expect.stringMatching(/^Bonjour Nadia Alaoui, .*https:\/\/exemple\.test\/dossier\/jeton$/))
    vi.unstubAllGlobals()
    api.delete.mockResolvedValueOnce({})
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le lien' }))
    expect(await screen.findByRole('button', { name: 'Créer le lien' })).toBeInTheDocument()
    cleanup()
    useIsAdminOrResponsable.mockReturnValueOnce(false)
    const { container } = render(<LienDossierClient clientId={7} />)
    expect(container).toBeEmptyDOMElement()
  })
})
