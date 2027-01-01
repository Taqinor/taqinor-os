import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import { AxiosError } from 'axios'
import api from '../../../api/axios'
import { ENTETE_PASSE_OUTRE } from '../../../lib/passeOutre'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import recordsApi from '../../../api/recordsApi'
import ReceptionChantier from './ReceptionChantier'
import { PIECE_ACCES_ABSENT, PV_EMIS, PV_SIGNE_PAR_OMAR, chantier, dossier, dossierAvecPv, preparer } from './aidesDeTest'
import { binaryOutbox } from '../offline/fieldOutbox'
import { notifyOfflineOutboxChange } from '../../../lib/offlineOutbox'

/* ACHT1380 — écran « Réception avec le client ». Les réponses viennent des
   exemples de contrat COMMITTÉS (jamais une charge inventée). Deux gardes :
   la signature est refusée en mots clairs sur un chantier annulé, et aucun solde
   n'est inventé (seul `argent.reste_ttc` servi s'affiche, rien sinon). */

vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getRecettePompage: vi.fn(),
    getReservesChantier: vi.fn(), ajouterReserveChantier: vi.fn(), leverReserveChantier: vi.fn(),
    retirerReserveChantier: vi.fn(), modifierReserveChantier: vi.fn(), noterRemiseClient: vi.fn(), creerAccesClient: vi.fn(), joindrePhotoReserveChantier: vi.fn(),
    getPackRemise: vi.fn(), genererPackRemise: vi.fn(), getChantierArgent: vi.fn(), getChantierReception: vi.fn(),
    deposerAsBuilt: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({
  default: {
    dossierContrats: vi.fn(), emettreActe: vi.fn(), signerActe: vi.fn(), acte: vi.fn(),
    pdfActe: vi.fn(), whatsappActe: vi.fn(),
  },
}))
vi.mock('../../../api/recordsApi', () => ({ default: { uploadAttachment: vi.fn() } }))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: vi.fn() }))
// File hors ligne du terminal : état piloté par le test (jamais IndexedDB).
const file = vi.hoisted(() => ({ etat: { online: true, pending: 0, pendingPhotos: 0 } }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => file.etat }))

// « Lever » et « Retirer » sont dans la fenêtre « Modifier » de la réserve.
const gesteDansModifier = async (reserve, geste) => {
  fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${reserve.description}` }))
  fireEvent.click(within(await screen.findByRole('group', { name: 'Autres gestes sur cette réserve' })).getByRole('button', { name: geste }))
}
const monter = (auth = null) => {
  const ecran = <MemoryRouter initialEntries={['/chantiers/reception?id=101']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>
  if (!auth) return render(ecran)
  const store = { getState: () => ({ auth }), subscribe: () => () => {}, dispatch: () => {} }
  return render(<Provider store={store}>{ecran}</Provider>)
}

// Feuille de l'écran : la géométrie (px) ne se lit pas dans jsdom, la RÈGLE si.
const feuille = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/71-reception.css`, 'utf8')
const tablette = feuille.slice(feuille.indexOf('@media (min-width: 961px) and (min-height: 640px)'), feuille.indexOf('@media (max-width: 960px)'))
const regle = (bloc, selecteur) => {
  const debut = bloc.indexOf(`${selecteur} {`)
  return debut === -1 ? '' : bloc.slice(debut, bloc.indexOf('}', debut))
}

describe('ACHT1380 — Réception avec le client', () => {
  beforeEach(() => { vi.clearAllMocks(); file.etat = { online: true, pending: 0, pendingPhotos: 0 } })

  it('ACHT1405 · bandeau sans référence interne ; plus de lien « Tout le détail du chantier »', async () => {
    preparer()
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-bandeau').textContent).not.toMatch(/CHT-\d/)
    expect(screen.getByRole('link', { name: 'Retour à la fiche du chantier' })).toHaveAttribute('href', '/chantiers?id=101')
    expect(screen.queryByRole('link', { name: 'Tout le détail du chantier' })).toBeNull()
  })

  it('AU4-17 : flèche et Échap ramènent à l’écran d’origine ; un champ en saisie garde Échap ; une origine hors module est ignorée', async () => {
    const Ou = () => { const l = useLocation(); return <output data-testid="ou">{l.pathname}{l.search}</output> }
    const venirDe = async (retour) => {
      preparer()
      const vue = render(<MemoryRouter initialEntries={[{ pathname: '/chantiers/reception', search: '?id=101', state: { retour } }]}><ReceptionChantier /><Ou /></MemoryRouter>)
      await screen.findByRole('button', { name: 'Faire signer la réception' })
      return vue
    }
    const vue = await venirDe('/chantiers/aujourdhui')
    expect(screen.getByRole('link', { name: 'Retour à Aujourd’hui' })).toHaveAttribute('href', '/chantiers/aujourdhui')
    const champ = document.createElement('input')
    document.body.append(champ)
    fireEvent.keyDown(champ, { key: 'Escape' })
    champ.remove()
    expect(screen.getByTestId('ou').textContent).toBe('/chantiers/reception?id=101')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.getByTestId('ou').textContent).toBe('/chantiers/aujourdhui')
    vue.unmount()
    await venirDe('https://ailleurs.example')
    expect(screen.getByRole('link', { name: 'Retour à la fiche du chantier' })).toHaveAttribute('href', '/chantiers?id=101')
  })

  it('rejeu 5 — profil sans droit de lire les ventes : argent jamais demandé', async () => {
    preparer()
    monter({ role: 'user', role_nom: 'Technicien', permissions: ['installation_voir'] })
    await waitFor(() => expect(installationsApi.getInstallation).toHaveBeenCalled())
    await waitFor(() => expect(documentsApi.dossierContrats).toHaveBeenCalled())
    expect(installationsApi.getChantierArgent).not.toHaveBeenCalled()
  })

  it('rejeu lot 2 V6 — chantier hors de portée (404) : seul « introuvable », aucune lecture dépendante ne part', async () => {
    preparer()
    installationsApi.getInstallation.mockRejectedValue({ response: { status: 404 } })
    monter()
    expect(await screen.findByText("Ce chantier est introuvable ou vous n'y avez pas accès.")).toBeInTheDocument()
    expect(installationsApi.getReservesChantier).not.toHaveBeenCalled()
    expect(installationsApi.getPackRemise).not.toHaveBeenCalled()
    expect(installationsApi.getChantierArgent).not.toHaveBeenCalled()
    expect(documentsApi.dossierContrats).not.toHaveBeenCalled()
    // Rejeu 2 N2 — la page garde une sortie : retour aux chantiers et retour arrière.
    expect(screen.getByRole('link', { name: 'Retour aux chantiers' })).toHaveAttribute('href', '/chantiers')
    expect(screen.getByRole('button', { name: 'Revenir en arrière' })).toBeInTheDocument()
  })

  it.each([
    ['délai dépassé', { code: 'ECONNABORTED' }],
    ['serveur en panne', { response: { status: 503 } }],
  ])('première lecture sans réponse utile (%s) : jamais « introuvable », « Réessayer » ouvre la réception', async (_, panne) => {
    preparer()
    installationsApi.getInstallation.mockRejectedValueOnce(panne)
    monter()
    expect(await screen.findByText(/Le serveur n'a pas répondu/)).toBeInTheDocument()
    expect(screen.queryByText(/introuvable/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Retour aux chantiers' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Faire signer la réception' })).toBeInTheDocument()
    expect(screen.queryByText(/n'a pas répondu/)).toBeNull()
  })

  it('affiche le reste à régler SERVI par argent, tel quel', async () => {
    preparer()
    monter()
    const ligne = await screen.findByText(/Reste à régler sur la vente/)
    expect(ligne.textContent).toMatch(/43\s?400 DH/)
    // Les essais se lisent en grille, mesure et verdict EN MOTS (jamais la seule couleur).
    const grille = screen.getByRole('heading', { name: /Ce que nous avons vérifié ensemble/ }).closest('section') ?? document.body
    // ACHT1405 « vocabulaire de technicien » — le client lit des mots de tous les jours ; la valeur et son unité restent à côté.
    expect(grille.textContent).toMatch(/Mise à la terre mesurée/)
    expect(grille.textContent).toMatch(/8,4 Ω/)
    expect(grille.textContent).toMatch(/Mesure relevée/)
    expect(grille.textContent).not.toMatch(/mesurés|sans verdict|Courbes I-V|Polarité|isolement|Thermographie|Découplage/i)
    // Une seule source pour les réserves : jamais « avec réserves » à côté de « Aucune réserve ouverte ».
    expect(document.body.textContent).not.toMatch(/Conforme avec réserves/)
  })

  it("un seul geste : « Faire signer » émet (même confirmation que Contrats) puis ouvre la signature", async () => {
    preparer()
    const relu = dossierAvecPv(PV_EMIS)
    documentsApi.emettreActe.mockResolvedValue({ data: {} })
    documentsApi.acte.mockImplementation(async (id) => ({ data: relu.data.actes.find((a) => a.id === id) }))
    monter()
    const bouton = await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(bouton).toBeEnabled()
    expect(screen.getByText(/le procès-verbal de réception est préparé, puis le client le signe ici/)).toBeInTheDocument()
    documentsApi.dossierContrats.mockResolvedValue(relu)
    fireEvent.click(bouton)
    // fin-ecrans T2-2 — une phrase pour le client, « 1 sur 2 », aucun jargon de bureau
    expect(await screen.findByText('Faire signer la réception · 1 sur 2')).toBeInTheDocument()
    expect(screen.getByText(/juste après, le client le signe sur cet écran/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/fige le texte|version suivante/)
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    const acte = dossier().data.actes.find((a) => a.type === 'pv_reception')
    await vi.waitFor(() => expect(documentsApi.emettreActe).toHaveBeenCalledWith(acte.id))
    expect(await screen.findByRole('dialog', { name: /sign/i })).toBeInTheDocument()
    expect(documentsApi.signerActe).not.toHaveBeenCalled()
  })

  // Jumeau de l'onglet Contrats — l'émission peut réussir AVEC un avertissement du serveur : il se lit à l'écran et reste.
  it('émission du PV avec `avertissements_geste` : la phrase du serveur est affichée, jamais jetée', async () => {
    preparer()
    documentsApi.emettreActe.mockResolvedValue({ data: { avertissements_geste: ["Le PDF du procès-verbal n'a pas pu être rangé dans les documents du chantier."] } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer la réception' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    const phrase = await screen.findByText("Le PDF du procès-verbal n'a pas pu être rangé dans les documents du chantier.")
    expect(phrase.closest('[role="alert"]')).not.toBeNull()
    expect(phrase.closest('.ch-reception__signature')).not.toBeNull()
  })

  // Réponse perdue : l'acte est peut-être émis — l'écran relit et dit de vérifier, jamais « réessayez ».
  it('émission du PV, réponse perdue : le dossier est relu et l’écran dit de vérifier l’acte', async () => {
    preparer()
    documentsApi.emettreActe.mockRejectedValue(new Error('Network Error'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer la réception' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    const phrase = await screen.findByText(/vérifiez l’état de l’acte avant de recommencer/)
    expect(phrase).toHaveAttribute('role', 'alert')
    expect(document.body.textContent).not.toMatch(/Réessayez|réessayez/)
  })

  it('réception signée : « Signée le … par … » à la place de la zone et du bouton doré', async () => {
    preparer({ dos: dossierAvecPv(PV_SIGNE_PAR_OMAR) })
    monter()
    const etat = await screen.findByText('Réception signée')
    expect(etat.closest('[role="status"]').textContent).toMatch(/Signée le 23 décembre 2026 par Omar Chraibi/)
    expect(screen.queryByRole('button', { name: 'Faire signer la réception' })).toBeNull()
    expect(screen.queryByText('Signer ici')).toBeNull()
  })

  it("lever une réserve se confirme (Annuler n'écrit rien) et efface « Réserve notée »", async () => {
    preparer()
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    installationsApi.getReservesChantier.mockResolvedValue({ data: [existante] })
    monter()
    expect(await screen.findByText(existante.description)).toBeInTheDocument()
    const ajoutee = { ...existante, id: existante.id + 1, description: 'Goulotte du garage à refixer', date_echeance: null, responsable: '' }
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: ajoutee })
    installationsApi.getReservesChantier.mockResolvedValue({ data: [existante, ajoutee] })
    fireEvent.change(screen.getByLabelText('Ajouter une réserve'), { target: { value: ajoutee.description } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByText(/Réserve notée : « Goulotte du garage à refixer »/)).toBeInTheDocument()
    await gesteDansModifier(ajoutee, 'Lever')
    expect(await screen.findByRole('alertdialog', { name: 'Lever cette réserve ?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(installationsApi.leverReserveChantier).not.toHaveBeenCalled()
    installationsApi.leverReserveChantier.mockResolvedValue({ data: { ...ajoutee, statut: 'levee' } })
    installationsApi.getReservesChantier.mockResolvedValue({ data: [existante, { ...ajoutee, statut: 'levee', levee_le: '2026-12-24T10:00:00+00:00' }] })
    await gesteDansModifier(ajoutee, 'Lever')
    fireEvent.click(await screen.findByRole('button', { name: 'Lever la réserve' }))
    await vi.waitFor(() => expect(installationsApi.leverReserveChantier).toHaveBeenCalledWith(101, ajoutee.id))
    // écart 5 — une réserve levée reste lisible derrière « N levée(s) » (rien n'est retiré).
    fireEvent.click(await screen.findByRole('button', { name: '1 levée' }))
    expect(await screen.findByText('Levée le 24 déc.')).toBeInTheDocument()
    expect(screen.queryByText(/Réserve notée/)).toBeNull()
  })

  it("sans essai saisi : le dit en clair et mène à la saisie existante", async () => {
    preparer()
    installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci', 'exemple_vide'))
    monter()
    // Rejeu G4 — le lien ouvre la fiche et ne promet plus d'ouvrir l'onglet : la phrase dit où saisir.
    expect(await screen.findByText(/Aucun essai n'est encore saisi pour ce chantier\. Les essais se saisissent dans la fiche du chantier, onglet Jalons\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir la fiche du chantier' })).toHaveAttribute('href', '/chantiers?id=101&onglet=jalons')
    expect(screen.queryByRole('link', { name: /Saisir les essais/ })).toBeNull()
    expect(screen.queryByRole('list', { name: /essais/i })).toBeNull()
  })

  it('ACHT1405 écart 6 · remis au client : garanties avec leur durée, carte « Identifiants de l\'application », pack toujours joignable', async () => {
    // Aucun exemple de contrat pour pack-remise : pièces aux libellés de
    // services.assemble_handover_pieces, forme { type, libelle, reference, present, obligatoire, detail }.
    preparer({ inst: chantier({ garantie_installation_mois: 36 }) })
    installationsApi.getPackRemise.mockResolvedValue({ data: { reference: null, complet: false, persiste: false, pieces: [
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: true, obligatoire: true, detail: '' },
      { type: 'datasheets', libelle: 'Fiches techniques des équipements', reference: null, present: false, obligatoire: false },
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: '2 produit(s) garanti(s) — dates posées à la réception', present: true, obligatoire: true, detail: null },
      PIECE_ACCES_ABSENT,
    ] } })
    const { unmount } = monter()
    const carte = (await screen.findByRole('heading', { name: "Remis au client aujourd'hui" })).closest('section')
    expect(carte.querySelector('.ch-reception__compte').textContent).toBe('4 sur 4')
    const sansCase = (li) => li.textContent.replace(/^[✓—]/, '')
    const visibles = [...carte.querySelectorAll('.ch-reception__vue > .ch-reception__pieces > li')].map(sansCase)
    // Durée de pose SERVIE par le chantier (36 mois) ; panneaux et onduleur : durée non servie.
    // Rejeu (2) puis G7 (tour 2) — UNE liste sans tiroir ; puis Y3 (tour 3) : puis RC4-6 (tour 4) : le compte suit les LIGNES obligatoires visibles (« 4 sur 4 » : trois garanties et le schéma), les facultatives sont dites à part.
    expect(visibles).toEqual(['Garantie des panneauxà renseigner', "Garantie de l'onduleurà renseigner", 'Garantie de pose3 ans', "Schéma de l'installation", 'Fiches techniques des équipementsfacultatif'])
    expect(carte.textContent).not.toMatch(/Manquant|Prêt\b/)
    // Les cases se LISENT (aucune route ne garde une coche) : pas de case à cocher morte.
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect([...carte.querySelectorAll('.ch-reception__vue > .ch-reception__pieces .ch-reception__case')].map((c) => c.textContent)).toEqual(['✓', '✓', '✓', '✓', '—'])
    // RC6-5 — un état lu : pastille ronde, jamais un dessin de case ni un curseur de main.
    expect(regle(feuille, '.chantiers-v2 .ch-reception__piece .ch-reception__case')).toMatch(/border-radius: 50%/)
    expect(regle(feuille, '.chantiers-v2 .ch-reception__piece')).toMatch(/cursor: default/)
    expect(carte.querySelector('.ch-reception__pieces input, .ch-reception__pieces button')).toBeNull()
    // La pièce « monitoring » absente devient la carte de la maquette, sans bouton mort.
    expect(carte.textContent).not.toMatch(/hors compte/)
    const identifiants = carte.querySelector('.ch-reception__identifiants')
    // Tour 3 (Y5) — la carte des identifiants est hors de la zone qui défile : toujours visible.
    expect(identifiants.closest('.ch-reception__defile')).toBeNull()
    expect(identifiants.textContent).toBe("Identifiants de l'applicationPas encore créés, à faire ailleurs.")
    expect(screen.queryByRole('button', { name: 'Créer maintenant' })).toBeNull()
    // Rien n'est retiré : les autres pièces et « Générer le pack de remise » restent joignables.
    // Rejeu G1 — plus de tiroir qui pousse le bouton doré hors de la fenêtre.
    expect(carte.querySelector('details')).toBeNull()
    expect(screen.queryByText('Autres pièces du dossier')).toBeNull()
    installationsApi.genererPackRemise.mockResolvedValue({ data: { pieces: [{ present: false }, { present: true }, { present: false }] } })
    fireEvent.click(screen.getByText('Générer le pack de remise'))
    await vi.waitFor(() => expect(installationsApi.genererPackRemise).toHaveBeenCalledWith(101))
    expect(await screen.findByText(/^Pack de remise généré : aucune pièce obligatoire ne manque\. Il s'ouvre dans la fiche du chantier, onglet Documents, bouton « Dossier de remise »/)).toHaveAttribute('role', 'status')
    unmount()

    // Sans durée servie : « à renseigner », case vide (jamais un chiffre inventé) ; accès présent : une ligne cochée.
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: false, obligatoire: true, detail: 'Garantie non renseignée : Panneau mono 550W' },
      { type: 'monitoring', libelle: 'Accès monitoring / application', reference: 'Compte créé', present: true, obligatoire: false },
    ] } })
    const { unmount: fermer } = monter()
    const seconde = (await screen.findByRole('heading', { name: "Remis au client aujourd'hui" })).closest('section')
    const lignes = [...seconde.querySelectorAll('.ch-reception__piece')]
    expect(lignes.map(sansCase)).toEqual(['Garantie des panneauxà renseigner', "Garantie de l'onduleurà renseigner", 'Garantie de poseà renseigner', "Identifiants de l'applicationfacultatifCompte créé"])
    expect(lignes.map((li) => li.dataset.present)).toEqual(['non', 'non', 'non', 'oui'])
    expect(seconde.querySelector('.ch-reception__detail').textContent).toBe('Garantie non renseignée : Panneau mono 550W')
    expect(seconde.querySelector('.ch-reception__identifiants')).toBeNull()
    expect(seconde.querySelector('details')).toBeNull()
    // D5 — le message compte ce que la liste marque : trois garanties obligatoires, la même absence dans l'étape.
    fermer()
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces: [
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: false, obligatoire: true, detail: '' },
    ] } })
    installationsApi.genererPackRemise.mockResolvedValue({ data: { pieces: [] } })
    monter()
    fireEvent.click(await screen.findByText('Générer le pack de remise'))
    expect(await screen.findByText(/^Pack de remise généré : 3 pièces obligatoires manquent encore, marquées dans la liste ci-dessus\./)).toHaveAttribute('role', 'status')
    expect(document.querySelector('[data-etape="documents"]').textContent).toMatch(/0 sur 3 · 3 manquent/)
  })

  it("réserves : celle qu'on ajoute s'affiche (relue du serveur), et « Aucune autre réserve » n'écrit rien", async () => {
    preparer()
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    installationsApi.getReservesChantier.mockResolvedValue({ data: [existante] })
    monter()
    expect(await screen.findByText(existante.description)).toBeInTheDocument()
    // FID6-5 : la réserve notée est amenée sous les yeux, sa phrase se lit au-dessus de la liste.
    const vues = []
    Element.prototype.scrollIntoView = function voir(choix) { vues.push([this.textContent, choix]) }
    const ajoutee = { ...existante, id: existante.id + 1, description: 'Goulotte du garage à refixer', date_echeance: null, responsable: '' }
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: ajoutee })
    installationsApi.getReservesChantier.mockResolvedValue({ data: [existante, ajoutee] })
    fireEvent.change(screen.getByLabelText('Ajouter une réserve'), { target: { value: ajoutee.description } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByText(ajoutee.description, { selector: 'strong' })).toBeInTheDocument()
    const notee = screen.getByText(/Réserve notée : « Goulotte du garage à refixer »/)
    expect(notee.compareDocumentPosition(document.querySelector('.ch-reception__liste')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => expect(vues).toEqual([[expect.stringContaining(ajoutee.description), { block: 'nearest' }]]))
    delete Element.prototype.scrollIntoView
    expect(document.body.textContent).toMatch(/2 réserves notées/)
    expect(screen.queryByRole('button', { name: /Dicter/ })).toBeNull()
    const appels = installationsApi.ajouterReserveChantier.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Aucune autre réserve' }))
    expect(installationsApi.ajouterReserveChantier.mock.calls.length).toBe(appels)
    expect(document.activeElement?.id).toBe('reception-documents')
  })

  it("n'invente aucun solde quand argent ne sert rien (sans devis) ni pour un rôle refusé", async () => {
    preparer({ argent: reponseContrat('installations', 'chantier_argent', 'exemple_sans_devis') })
    const { unmount } = monter()
    await screen.findByRole('heading', { name: 'Signature de la réception' })
    expect(screen.queryByText(/Reste à régler/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/\b0 DH|NaN/)
    unmount()

    const refus = Object.assign(new Error('403'), { response: { status: 403, data: reponseContrat('installations', 'chantier_argent', 'exemple_technicien_refus').data } })
    preparer({ argent: refus })
    monter()
    await screen.findByRole('heading', { name: 'Signature de la réception' })
    expect(screen.queryByText(/Reste à régler/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bDH\b/)
  })

  it('refuse la signature sur un chantier annulé, en mots clairs', async () => {
    preparer({ inst: chantier({ annule: true }), dos: dossier(true) })
    monter()
    expect(await screen.findByText('Ce chantier est annulé : la réception ne peut plus être signée.')).toBeInTheDocument()
    const bouton = screen.getByRole('button', { name: 'Faire signer la réception' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(documentsApi.signerActe).not.toHaveBeenCalled()
    expect(documentsApi.emettreActe).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toMatch(/Request failed|status code|\bErreur \d|annule\b|pv_reception/)
  })
  // Rejeu direct — réception ouverte sur un chantier encore « Signé » : l'écran
  // dit que ce n'est pas encore possible et pourquoi, sans bouton doré actif.
  it.each([['signe', 'Signé'], ['planifie', 'Planifié'], ['a_planifier', 'À planifier']])(
    'réception trop tôt (%s) : dite en clair, bouton doré inactif, aucun geste pour l\'équipe', async (statut, libelle) => {
      preparer({ inst: chantier({ statut }) })
      monter({ role: 'responsable', role_nom: 'Chef de chantier', permissions: ['installation_gerer'] })
      const refus = await screen.findByText(/La réception n'est pas encore possible/)
      expect(refus.textContent).toContain(`« ${libelle} »`)
      expect(refus.textContent).toMatch(/Installé/)
      expect(screen.getByRole('button', { name: 'Faire signer la réception' })).toBeDisabled()
      expect(screen.getByText('Signer ici').closest('button')).toBeDisabled()
      expect(screen.queryByRole('button', { name: /quand même/ })).toBeNull()
      expect(screen.queryByText(/le procès-verbal de réception est préparé, puis le client le signe ici/)).toBeNull()
    })

  // ACHT1428 (Reda 23/12/2026), comportement figé n° 37 — avant « Installé », le
  // geste n'est JAMAIS éteint pour le Directeur : la requête d'émission part, et
  // c'est le refus marqué du serveur qui ouvre le dialogue commun « Passer outre »
  // (intercepteur de `api/axios.js`, hors de cet écran).
  it('ACHT1428 — réception trop tôt, Directeur : bouton actif, la demande d\'émission part au serveur', async () => {
    preparer({ inst: chantier({ statut: 'signe' }) })
    documentsApi.emettreActe.mockResolvedValue({ data: {} })
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir'] })
    const bouton = await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(bouton).toBeEnabled()
    expect(screen.getByText('Signer ici').closest('button')).toBeEnabled()
    expect(document.getElementById('reception-trop-tot').textContent).toMatch(/« Signé ».*« Installé ».*confirmer/)
    expect(screen.queryByText(/n'est pas encore possible/)).toBeNull()
    fireEvent.click(bouton)
    // acte pas encore émis : la confirmation d'émission précède l'envoi, puis la requête part
    const dialogue = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialogue).getAllByRole('button').at(-1))
    await waitFor(() => expect(documentsApi.emettreActe).toHaveBeenCalledTimes(1))
  })

  // Jumeau de l'onglet Contrats (APOD12) — « Annuler » au dialogue du passe-outre : l'intercepteur rend le refus
  // encore marqué `passe_outre` ; c'est un choix, aucun refus ne reste à l'écran. Un vrai refus, lui, s'affiche.
  it('ACHT1428 — Directeur qui annule le passe-outre : aucun refus ne reste affiché ; un refus non franchissable s\'affiche', async () => {
    const detail = 'Le PV de réception ne peut pas encore être émis : le chantier est à l\'étape « Signé » et la pose n\'est pas terminée.'
    preparer({ inst: chantier({ statut: 'signe' }) })
    documentsApi.emettreActe.mockRejectedValue({ response: { status: 409, data: { detail, passe_outre: 'directeur' } }, config: {} })
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir'] })
    const bouton = await screen.findByRole('button', { name: 'Faire signer la réception' })
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    await waitFor(() => expect(documentsApi.emettreActe).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(screen.queryByText(/ne peut pas encore être émis/)).toBeNull()
    expect(document.querySelector('.ch-reception__signature [role="alert"]')).toBeNull()
    // Le même 409 SANS marque (rejeu refusé, ou autre profil) reste un refus affiché.
    documentsApi.emettreActe.mockRejectedValue({ response: { status: 409, data: { detail } }, config: {} })
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText(/ne peut pas encore être émis/)).toBeInTheDocument()
  })

  it('ACHT1428 — réception trop tôt, Responsable : bouton éteint, la phrase dit l\'étape qui manque', async () => {
    preparer({ inst: chantier({ statut: 'planifie' }) })
    monter({ role: 'responsable', role_nom: 'Responsable', permissions: ['installation_gerer', 'ventes_voir'] })
    const refus = await screen.findByText(/La réception n'est pas encore possible/)
    expect(refus.textContent).toMatch(/« Planifié ».*« Installé »/)
    const bouton = screen.getByRole('button', { name: 'Faire signer la réception' })
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAttribute('aria-describedby', refus.id)
    fireEvent.click(bouton)
    expect(documentsApi.emettreActe).not.toHaveBeenCalled()
    expect(documentsApi.signerActe).not.toHaveBeenCalled()
  })

  it('dès « Installé », la réception est ouverte (aucun refus)', async () => {
    preparer({ inst: chantier({ statut: 'installe' }) })
    monter()
    expect(await screen.findByRole('button', { name: 'Faire signer la réception' })).toBeEnabled()
    expect(screen.queryByText(/pas encore possible/)).toBeNull()
  })

  it('D-CHL5-18 — technicien : réception « Version sans montant », aperçu et envoi suivant les peut_* servis', async () => {
    const dos = reponseContrat('documents', 'dossier_contractuel', 'exemple_technicien')
    const pv = dos.data.actes.find((a) => a.type === 'pv_reception')
    documentsApi.pdfActe.mockResolvedValue({ data: new Blob(['x']) })
    documentsApi.whatsappActe.mockResolvedValue({ data: { message: 'Bonjour', url: 'https://x/acte/j', wa_url: 'https://wa.me/?text=x', signable: true } })
    preparer({ dos })
    monter({ role: 'user', role_nom: 'Technicien', permissions: ['installation_voir'] })
    expect(await screen.findByText(/Version sans montant/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Voir le procès-verbal' }))
    await waitFor(() => expect(documentsApi.pdfActe).toHaveBeenCalledWith(pv.id))
    fireEvent.click(screen.getByRole('button', { name: 'Faire signer par WhatsApp' }))
    await waitFor(() => expect(documentsApi.whatsappActe).toHaveBeenCalledWith(pv.id, 'fr'))
    expect(await screen.findByText(/Faire signer par WhatsApp —/)).toBeInTheDocument()
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  // Jumeau d'ACTR47 (D-ACTR-12) — client opposé : l'agent est AVERTI dans le dialogue, l'envoi reste possible et n'est jamais automatique.
  it('D-ACTR-12 — envoi WhatsApp du PV : avertissement si le client a demandé à ne plus être contacté, envoi encore possible', async () => {
    // La réponse est l'exemple du CONTRAT (`acte_contractuel.json`, `exemple_whatsapp`), jamais écrite à la main.
    const reponse = reponseContrat('documents', 'acte_contractuel', 'exemple_whatsapp').data
    documentsApi.whatsappActe.mockResolvedValue({ data: { ...reponse, client_oppose: true } })
    preparer({ dos: reponseContrat('documents', 'dossier_contractuel', 'exemple_technicien') })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { unmount } = monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer par WhatsApp' }))
    const alerte = await screen.findByText(/Ce client a demandé à ne plus être contacté : n’envoyez que ce document contractuel\./)
    expect(alerte).toHaveAttribute('role', 'alert')
    expect(ouvrir).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).toBeEnabled()
    unmount()
    // Sans opposition servie : aucun avertissement.
    documentsApi.whatsappActe.mockResolvedValue({ data: reponse })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer par WhatsApp' }))
    await screen.findByText(/Faire signer par WhatsApp —/)
    expect(screen.queryByText(/ne plus être contacté/)).toBeNull()
    ouvrir.mockRestore()
  })

  // Jumeau d'ACTR46 — le numéro du destinataire et la durée du lien viennent du serveur ; une clé absente est tue (plus de « 30 jours » écrit ici).
  it('ACTR46 — dialogue WhatsApp du PV : numéro et durée SERVIS ; sans clé servie, aucune durée affichée', async () => {
    // La réponse est l'exemple du CONTRAT (`acte_contractuel.json`, `exemple_whatsapp`), jamais écrite à la main.
    const reponse = reponseContrat('documents', 'acte_contractuel', 'exemple_whatsapp').data
    documentsApi.whatsappActe.mockResolvedValue({ data: reponse })
    preparer({ dos: reponseContrat('documents', 'dossier_contractuel', 'exemple_technicien') })
    const { unmount } = monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer par WhatsApp' }))
    expect(await screen.findByText(`Rien n’est encore envoyé : vérifiez le texte, puis ouvrez WhatsApp. À : ${reponse.phone}. Le lien ouvre le procès-verbal sans compte, pendant ${reponse.duree_jours} jours.`)).toBeInTheDocument()
    unmount()
    documentsApi.whatsappActe.mockResolvedValue({ data: Object.fromEntries(Object.entries(reponse).filter(([cle]) => !['phone', 'duree_jours'].includes(cle))) })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer par WhatsApp' }))
    const texte = await screen.findByText(/Le lien ouvre le procès-verbal sans compte\.$/)
    expect(texte.textContent).not.toMatch(/jours?|À :/)
  })

  it('D-CHL5-66 — PV émis au nom de l’ancien client : la raison du serveur, ni envoi ni signature', async () => {
    const raison = "Établi au nom de l'ancien client : à réémettre. Le client d'aujourd'hui le lit sur son portail ; il ne peut ni le recevoir par WhatsApp ni le signer."
    preparer({ dos: dossierAvecPv({ statut: 'emis', peut_emettre: false, peut_signer: false, peut_envoyer: false, avertissements: [raison] }, 'exemple_technicien') })
    monter()
    expect(await screen.findByText(raison)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Faire signer la réception' })).toBeDisabled()
  })

  it('D-CHL5-18 — acte non lisible ou sans peut_envoyer : ni aperçu ni envoi', async () => {
    preparer({ dos: dossierAvecPv({ peut_envoyer: false }, 'exemple_technicien') })
    monter()
    await screen.findByText(/Version sans montant/)
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    cleanup()
    preparer({ dos: dossierAvecPv({ lisible: false }, 'exemple_technicien') })
    monter()
    await waitFor(() => expect(documentsApi.dossierContrats).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('button', { name: /Voir le procès-verbal/ })).toBeNull()
  })

  // ACHT1405 écart 3 — à juger à l'écran ; la règle : la page est la fenêtre, hors du flux du document.
  it('ACHT1405 écart 3 · tablette : la page est posée sur la fenêtre (fixed, inset 0), sans hauteur propre', () => {
    const page = regle(tablette, '.chantiers-v2.ch-reception')
    expect(page).toMatch(/position: fixed; inset: 0;/)
    expect(page).toMatch(/overflow: hidden/)
    expect(page).not.toMatch(/100vh/)
  })

  // ACHT1405 écart 1 — la colonne de gauche ne défile plus : seule la LISTE des réserves défile,
  // « Ajouter une réserve » et « Aucune autre réserve » sont hors de la zone qui défile.
  it('ACHT1405 écart 1 · colonne de gauche sans défilement : le champ et « Aucune autre réserve » restent hors de la liste', async () => {
    preparer()
    monter()
    const carte = (await screen.findByRole('heading', { name: 'Réserves' })).closest('section')
    expect(carte.parentElement).toHaveClass('ch-reception__gauche')
    const enfants = [...carte.children].map((e) => e.className)
    expect(enfants).toEqual(expect.arrayContaining(['ch-reception__liste', 'ch-reception__ajout', 'ch-reception__pied']))
    expect(screen.getByLabelText('Ajouter une réserve').closest('.ch-reception__liste')).toBeNull()
    expect(screen.getByRole('button', { name: 'Aucune autre réserve' }).closest('.ch-reception__liste')).toBeNull()
    expect(regle(tablette, '.chantiers-v2 .ch-reception__gauche')).not.toMatch(/overflow/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__reserves > .ch-reception__liste')).toMatch(/overflow-y: auto/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__reserves')).toMatch(/flex: 1 1 0/)
  })

  // Rejeu sur la pile (verdict 1) — hauteur : la page fixe est ÉTIRÉE à la fenêtre (la règle de
  // base « flex-start » la laissait à 780 px, ou 898 px coupée). G1 : le bouton doré reste
  // toujours atteignable, la signature ne rétrécit pas et seule la liste des pièces défile.
  it('rejeu (1) et G1 · page étirée à la fenêtre ; la signature garde sa place, seule la liste des pièces défile', () => {
    const page = regle(tablette, '.chantiers-v2.ch-reception')
    expect(page).toMatch(/position: fixed; inset: 0/)
    expect(page).toMatch(/align-self: stretch/)
    // Tour 2 (E11, G6) — la section ne défile plus : seule la zone des lignes défile, le bouton du pack reste dessous.
    expect(regle(tablette, '.chantiers-v2 .ch-reception__docs')).toMatch(/flex: 1 1 auto; min-height: auto; overflow: visible/)
    // RC7-2 — la liste garde trois lignes au moins (elle était tombée à 0 px sous un bandeau).
    expect(regle(tablette, '.chantiers-v2 .ch-reception__docs > .ch-reception__defile')).toMatch(/min-height: 96px/)
    // RC7-7 — lignes de 48 px exactement : la vue tombe entre deux lignes.
    expect(regle(tablette, '.chantiers-v2 .ch-reception__pieces li')).toMatch(/height: 48px; min-height: 48px/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__pieces li .ch-reception__droit')).toMatch(/flex: none/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__docs > .ch-reception__defile')).toMatch(/flex: 1 1 96px; min-height: 96px;/)
    // RC5-4 — la vue qui défile s'arrête sur une ligne entière (multiple de 48 px).
    expect(regle(tablette, '.chantiers-v2 .ch-reception__vue')).toMatch(/overflow-y: auto/)
    expect(tablette).toMatch(/\.ch-reception__vue \{ max-height: round\(down, 100%, 48px\); \}/)
    // RC8-1 — la hauteur de la vue ne dépend PLUS d'une unité de conteneur : mesurée dans un navigateur,
    // `100cqh` valait 0 dès que la zone était à sa hauteur minimale (liste de 0 px, carte blanche).
    expect(feuille).not.toMatch(/cqh|container-type/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__pieces li')).toMatch(/min-height: 48px/)
    expect(tablette).toMatch(/\.ch-reception__separateur,\s*\.chantiers-v2 \.ch-reception__signature \{ flex: none; \}/)
    expect(feuille).not.toMatch(/ch-reception__autres/)
  })

  // Rejeu G2 — Technicien hors portée : `reserves/` ET `reception/` refusées. L'écran n'affirme rien.
  it('rejeu G2 · réserves refusées par le serveur : ni « aucune » ni « Fait », l\'écran dit qu\'il ne les a pas', async () => {
    preparer()
    installationsApi.getReservesChantier.mockRejectedValue({ response: { status: 404 } })
    installationsApi.getChantierReception.mockRejectedValue({ response: { status: 404 } })
    monter({ role: 'user', role_nom: 'Technicien', permissions: ['installation_voir'] })
    const note = await screen.findByText(/Les réserves de ce chantier ne sont pas disponibles pour votre compte/)
    expect(screen.queryByText(/Tout est enregistré/)).toBeNull()
    const temps = document.querySelector('[data-etape="reserves"]')
    expect(temps.querySelector('small').textContent).toBe('non disponibles')
    expect(temps.dataset.fait).toBe('non')
    expect(temps.dataset.courant).toBe('non')
    const carte = note.closest('section')
    expect(carte.textContent).not.toMatch(/Aucune réserve notée|n'empêche pas de signer|Aucune autre réserve/)
    expect(screen.queryByRole('textbox', { name: 'Ajouter une réserve' })).toBeNull()
  })

  // Tour 3 (M2, Y4) — téléphone. jsdom ne mesure pas : la RÈGLE se lit, la largeur réelle reste à rejouer à 390 px.
  it('tour 3 M2/Y4 · sous 480 px la carte de réserve met le texte à côté de la vignette et les boutons dessous ; en-tête replié sous 767 px', () => {
    const etroit = feuille.slice(feuille.indexOf('@media (max-width: 480px)'))
    expect(regle(etroit, '.chantiers-v2 .ch-reception__liste li')).toMatch(/flex-wrap: wrap; align-items: flex-start/)
    expect(regle(etroit, '.chantiers-v2 .ch-reception__liste li > span:not(.ch-reception__puce)')).toMatch(/flex: 1 1 calc\(100% - 68px\); min-width: 0/)
    expect(regle(etroit, '.chantiers-v2 .ch-reception__liste .ch-reception__photo')).toMatch(/width: 56px; height: 56px/)
    // RC4-11 — « facultatif », « non concerné » ne sont plus coupés au téléphone.
    expect(regle(etroit, '.chantiers-v2 .ch-reception__droit')).toMatch(/white-space: normal; overflow: visible/)
    const telephone = feuille.slice(feuille.indexOf('/* Tour 3 (Y4)'))
    expect(regle(telephone, '.chantiers-v2 .ch-reception__entete')).toMatch(/height: auto/)
    expect(telephone.slice(0, telephone.indexOf('/* Tour 3 (M2)'))).toMatch(/\.ch-bandeau__sous \{ white-space: normal; overflow: visible/)
  })

  // Tour 4, RC4-4 — réseau coupé : l'ajout échoue, l'en-tête ne dit plus « Tout est enregistré » et offre « Réessayer ».
  it('tour 4 RC4-4 · ajout d\'une réserve sans réseau : l\'en-tête dit l\'échec et « Réessayer » rejoue le geste', async () => {
    preparer()
    installationsApi.ajouterReserveChantier.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: { id: 31 } })
    monter()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Ajouter une réserve' }), { target: { value: 'Vis de rail à resserrer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    const entete = document.querySelector('.ch-reception__entete')
    await waitFor(() => expect(entete.querySelector('[data-etat="echec"]')).not.toBeNull())
    expect(entete.textContent).toMatch(/Le dernier geste n'est pas enregistré/)
    expect(entete.textContent).not.toMatch(/Tout est enregistré/)
    fireEvent.click(within(entete).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(installationsApi.ajouterReserveChantier).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(entete.textContent).toMatch(/Tout est enregistré/))
    cleanup()
    // Hors ligne (file d'envoi) : l'en-tête le dit aussi.
    file.etat = { online: false, pending: 0, pendingPhotos: 0 }
    preparer()
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-reception__entete [data-etat="hors-ligne"]').textContent).toBe("Hors ligne : rien ne part pour l'instant")
  })

  // Fidélité lot 5 — sans réseau, la réserve est GARDÉE sur la tablette (maquette « 2 à envoyer ») puis part seule.
  it('sans réseau : la réserve est mise en file, montrée « À envoyer », puis envoyée une seule fois au retour', async () => {
    preparer()
    installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: { id: 31 } })
    file.etat = { online: false, pending: 0, pendingPhotos: 0 }
    monter()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Ajouter une réserve' }), { target: { value: 'Vis de rail à resserrer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    const ligne = (await screen.findByText('Vis de rail à resserrer')).closest('li')
    expect(ligne.textContent).toMatch(/À envoyer/)
    expect(installationsApi.ajouterReserveChantier).not.toHaveBeenCalled()
    expect(document.querySelector('.ch-reception__entete [data-etat="echec"]')).toBeNull()
    await binaryOutbox.flush()
    notifyOfflineOutboxChange()
    await waitFor(() => expect(screen.queryByText('Vis de rail à resserrer')).toBeNull())
    expect(installationsApi.ajouterReserveChantier).toHaveBeenCalledTimes(1)
    expect(installationsApi.ajouterReserveChantier.mock.calls[0][1]).toMatchObject({ description: 'Vis de rail à resserrer', origine: 'recette' })
  })

  // Tour 4, RC4-3 — une réserve ajoutée ici peut porter son responsable et son délai (acceptés par le serveur à l'ajout).
  it('tour 4 RC4-3 · ajout d\'une réserve avec responsable et délai : les deux partent au serveur', async () => {
    preparer()
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: { id: 32 } })
    monter()
    const champ = await screen.findByRole('textbox', { name: 'Ajouter une réserve' })
    // Au repos, la ligne d'ajout est celle de la maquette : pas de champ en plus.
    expect(screen.queryByLabelText('Responsable')).toBeNull()
    fireEvent.change(champ, { target: { value: 'Goulotte à refixer' } })
    fireEvent.change(screen.getByLabelText('Responsable'), { target: { value: 'Équipe Youssef' } })
    fireEvent.change(screen.getByLabelText('À lever avant le'), { target: { value: '2027-01-08' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() => expect(installationsApi.ajouterReserveChantier).toHaveBeenCalledWith(101,
      { description: 'Goulotte à refixer', origine: 'recette', bloquante: false, date_echeance: '2027-01-08', responsable: 'Équipe Youssef' }))
  })

  // La liste ne coupe jamais en silence : ce qui ne tient pas est compté dessous, et le bouton y mène.
  it('pièces hors de vue : « Encore N pièces plus bas » les compte et y mène, puis ramène en haut ; tout tient : aucun bouton', async () => {
    const pieces = ['a', 'b', 'c', 'd', 'e', 'f'].map((type) => ({ type, libelle: `Pièce ${type}`, reference: null, present: true, obligatoire: true }))
    let place = 260 // la zone laisse 216 px à la vue une fois le pied posé : quatre lignes de 48 px
    let defile = 0
    const estVue = (el) => el.classList.contains('ch-reception__vue')
    const vueH = () => (6 * 48 > place ? 192 : 288)
    const poses = [
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function h() { return this.classList.contains('ch-reception__defile') ? place : estVue(this) ? vueH() : 0 }),
      vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function h() { return estVue(this) ? 288 : 0 }),
      vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function h() { return estVue(this) ? defile : 0 }),
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function r() {
        const rang = this.classList.contains('ch-reception__piece') ? [...this.parentElement.children].indexOf(this) : null
        return rang === null ? new DOMRect(0, 0, 340, estVue(this) ? vueH() : 0) : new DOMRect(0, rang * 48 - defile, 340, 48)
      }),
    ]
    const avant = Element.prototype.scrollTo
    Element.prototype.scrollTo = function aller({ top }) { defile = Math.min(top, 288 - vueH()) }
    try {
      preparer()
      installationsApi.getPackRemise.mockResolvedValue({ data: { complet: true, persiste: true, pieces } })
      const vue = monter()
      const bouton = await screen.findByRole('button', { name: 'Encore 2 pièces plus bas' })
      expect(bouton.closest('[role="group"]')).toBeNull()
      fireEvent.click(bouton)
      expect(defile).toBe(96)
      fireEvent.click(screen.getByRole('button', { name: 'Revenir en haut de la liste' }))
      expect(screen.getByRole('button', { name: 'Encore 2 pièces plus bas' })).toBeInTheDocument()
      vue.unmount()
      place = 300
      monter()
      await screen.findByRole('group', { name: 'Pièces remises' })
      expect(screen.queryByRole('button', { name: /plus bas|haut de la liste/ })).toBeNull()
    } finally {
      poses.forEach((p) => p.mockRestore())
      Element.prototype.scrollTo = avant
    }
  })

  // Le procès-verbal se lit là où le client le signe : dans le cadre de signature, puis sous « Réception signée ».
  it('« Voir le procès-verbal » est dans le cadre de signature ; « Générer le pack de remise » reste avec les documents', async () => {
    const dos = reponseContrat('documents', 'dossier_contractuel')
    preparer({ dos })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces: [] } })
    const vue = monter()
    const apercu = await screen.findByRole('button', { name: 'Voir le procès-verbal' })
    expect(apercu.closest('.ch-reception__cadre')).toBe(document.querySelector('.ch-reception__zone').parentElement)
    expect(apercu.closest('button.ch-reception__zone')).toBeNull()
    expect(screen.getByRole('button', { name: 'Générer le pack de remise' }).closest('#reception-documents')).not.toBeNull()
    fireEvent.click(apercu)
    await waitFor(() => expect(documentsApi.pdfActe).toHaveBeenCalledTimes(1))
    vue.unmount()
    const signe = { data: { ...dos.data, actes: dos.data.actes.map((a) => (a.type === 'pv_reception' ? { ...a, statut: 'signe', lisible: true } : a)) } }
    preparer({ dos: signe })
    monter()
    expect((await screen.findByRole('button', { name: 'Voir le procès-verbal' })).closest('.ch-reception__signee')).not.toBeNull()
  })

  // Tour 5, RC5-1 — « Lever » répond tout de suite (avant la réponse du serveur) ; un refus remet la réserve et dit pourquoi.
  it('tour 5 RC5-1 · « Lever » : la réserve quitte les ouvertes et « Réserve levée. » s\'affiche sans attendre ; refus : retour et phrase du serveur', async () => {
    preparer()
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    installationsApi.getReservesChantier.mockResolvedValue({ data: [{ ...existante, statut: 'ouverte' }] })
    let refuser
    installationsApi.leverReserveChantier.mockReturnValue(new Promise((_, non) => { refuser = non }))
    monter()
    await gesteDansModifier(existante, 'Lever')
    fireEvent.click(await screen.findByRole('button', { name: 'Lever la réserve' }))
    // Le serveur n'a PAS encore répondu : l'écran a déjà bougé.
    expect(await screen.findByText('Réserve levée.')).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('button', { name: /^Modifier la réserve/ })).toBeNull()
    expect(document.querySelector('[data-etape="reserves"] small').textContent).toMatch(/toutes levées/)
    refuser({ response: { status: 409, data: { detail: 'Cette réserve ne peut pas être levée : le procès-verbal est signé.' } }, config: {} })
    expect(await screen.findByText(/Cette réserve ne peut pas être levée : le procès-verbal est signé\./)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: `Modifier la réserve : ${existante.description}` })).toBeInTheDocument()
    expect(screen.queryByText('Réserve levée.')).toBeNull()
  })

  it('une réserve porte un seul bouton, « Modifier » ; sans ce droit, « Lever » reste visible ; un droit refusé ne paraît nulle part', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const ouverte = { id: 7, description: 'Goulotte à refixer', statut: 'ouverte', bloquante: false, retrait: null }
    const boutons = () => [...document.querySelectorAll('.ch-reception__reserve .ch-reception__bouton')].map((b) => b.textContent)
    const ouvrir = (droits, fiche) => {
      preparer({ inst: chantier(fiche) })
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, ...droits, reserves: [ouverte] } })
      return monter()
    }
    const complet = ouvrir({ peut_retirer_reserve: true }, { peut_remplir: true })
    await screen.findByText(ouverte.description)
    expect(boutons()).toEqual(['Modifier'])
    fireEvent.click(screen.getByRole('button', { name: `Modifier la réserve : ${ouverte.description}` }))
    const gestes = await screen.findByRole('group', { name: 'Autres gestes sur cette réserve' })
    expect(within(gestes).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lever', 'Retirer'])
    fireEvent.click(within(gestes).getByRole('button', { name: 'Lever' }))
    expect(await screen.findByRole('alertdialog', { name: 'Lever cette réserve ?' })).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog', { name: 'Modifier cette réserve' })).toBeNull()
    expect(installationsApi.modifierReserveChantier).not.toHaveBeenCalled()
    complet.unmount()
    const sansRetrait = ouvrir({ peut_retirer_reserve: false }, { peut_remplir: true })
    fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${ouverte.description}` }))
    expect(within(await screen.findByRole('group', { name: 'Autres gestes sur cette réserve' })).queryByRole('button', { name: 'Retirer' })).toBeNull()
    sansRetrait.unmount()
    ouvrir({ peut_retirer_reserve: false }, { peut_remplir: false })
    await screen.findByText(ouverte.description)
    expect(boutons()).toEqual(['Lever'])
  })

  it('tour 5 RC5-1 · « Retirer » : la réserve sort de la liste et « Réserve retirée. » s\'affiche sans attendre le serveur', async () => {
    preparer()
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const ouverte = recu.reserves.find((r) => !r.retrait && r.statut === 'ouverte') ?? { ...recu.reserves[0], retrait: null, statut: 'ouverte' }
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, peut_retirer_reserve: true, reserves: [ouverte] } })
    installationsApi.retirerReserveChantier.mockReturnValue(new Promise(() => {}))
    monter()
    await gesteDansModifier(ouverte, 'Retirer')
    fireEvent.change(await screen.findByLabelText('Motif du retrait'), { target: { value: 'saisie en double' } })
    const dialogue = screen.getByRole('alertdialog')
    fireEvent.click(within(dialogue).getAllByRole('button').at(-1))
    expect(await screen.findByText('Réserve retirée.')).toBeInTheDocument()
    expect(document.querySelectorAll('.ch-reception__reserve')).toHaveLength(0)
    expect(installationsApi.retirerReserveChantier).toHaveBeenCalledWith(101, ouverte.id, 'saisie en double')
  })

  // RC7-3 — « Modifier » une réserve ouverte : le texte et la gravité, droits de la création, route du contrat.
  it('RC7-3 · « Modifier » : texte et gravité partent au serveur, la réserve change sans attendre ; refus : retour et phrase', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const corps = reponseContrat('installations', 'chantier_reserve_modifier', 'corps').data
    const rendue = reponseContrat('installations', 'chantier_reserve_modifier').data
    const avant = { ...rendue, description: 'Rayure sur le cadre', bloquante: false, date_echeance: null, responsable: '' }
    const levee = { ...avant, id: 16, description: 'Trappe refermée', statut: 'resolue' }
    preparer({ inst: chantier({ peut_remplir: true }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [avant, levee] } })
    let refuser
    installationsApi.modifierReserveChantier.mockReturnValue(new Promise((_, non) => { refuser = non }))
    const vue = monter()
    const bouton = await screen.findByRole('button', { name: `Modifier la réserve : ${avant.description}` })
    // La place de la maquette : dernier élément à droite de la carte ; une réserve levée n'en a pas.
    expect(bouton.closest('li').lastElementChild).toBe(bouton)
    fireEvent.click(document.querySelector('[aria-expanded="false"]') ?? bouton)
    expect(screen.queryByRole('button', { name: `Modifier la réserve : ${levee.description}` })).toBeNull()

    fireEvent.click(bouton)
    const champ = await screen.findByLabelText('Texte de la réserve')
    expect(champ).toHaveValue(avant.description)
    // Vide : rien ne part, l'écran dit quoi faire.
    fireEvent.change(champ, { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/Écrivez ce qui reste à faire/)).toBeInTheDocument()
    expect(installationsApi.modifierReserveChantier).not.toHaveBeenCalled()
    fireEvent.change(champ, { target: { value: corps.description } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Bloquante/ }))
    const dialogue = within(champ.closest('[role="alertdialog"], [role="dialog"]'))
    fireEvent.change(dialogue.getByLabelText('Responsable'), { target: { value: corps.responsable } })
    fireEvent.change(dialogue.getByLabelText('À lever avant le'), { target: { value: corps.date_echeance } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Réserve modifiée.')).toBeInTheDocument()
    expect(screen.getByText(corps.description)).toBeInTheDocument()
    expect(screen.getByText(corps.responsable)).toBeInTheDocument()
    expect(screen.getByText(/à lever avant le 8 janv\./)).toBeInTheDocument()
    expect(installationsApi.modifierReserveChantier).toHaveBeenCalledWith(101, avant.id, corps)
    refuser({ response: { status: 409, data: { detail: 'Réserve levée le 24/12/2026 : elle ne se modifie plus.' } }, config: {} })
    expect(await screen.findByText(/elle ne se modifie plus/)).toBeInTheDocument()
    expect(await screen.findByText(avant.description)).toBeInTheDocument()
    expect(screen.queryByText('Réserve modifiée.')).toBeNull()

    // Le texte refusé est repris à la réouverture ; « Annuler » l'abandonne.
    installationsApi.modifierReserveChantier.mockClear()
    fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${avant.description}` }))
    const repris = await screen.findByLabelText('Texte de la réserve')
    expect(repris).toHaveValue(corps.description)
    const fenetre = within(repris.closest('[role="alertdialog"], [role="dialog"]'))
    expect(fenetre.getByLabelText('Responsable')).toHaveValue(corps.responsable)
    fireEvent.click(fenetre.getByRole('button', { name: 'Annuler' }))

    // Rien changé : rien ne part.
    fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${avant.description}` }))
    expect(await screen.findByLabelText('Texte de la réserve')).toHaveValue(avant.description)
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }))
    expect(installationsApi.modifierReserveChantier).not.toHaveBeenCalled()
    vue.unmount()

    // Qui ne remplit pas le chantier ne crée ni ne modifie : pas de bouton.
    preparer({ inst: chantier({ peut_remplir: false }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [avant] } })
    monter()
    await screen.findByText(avant.description)
    expect(screen.queryByRole('button', { name: /^Modifier la réserve/ })).toBeNull()
  })

  // Deux tablettes : la réserve levée ailleurs entre-temps. Le refus se lit ET la carte se remet à jour.
  it('« Modifier » refusé (409, levée ailleurs) : le refus se lit et la liste relue ne propose plus de la modifier', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const rendue = reponseContrat('installations', 'chantier_reserve_modifier').data
    const avant = { ...rendue, description: 'Rayure sur le cadre', bloquante: false, date_echeance: null, responsable: '' }
    preparer({ inst: chantier({ peut_remplir: true }) })
    installationsApi.getChantierReception
      .mockResolvedValueOnce({ data: { ...recu, reserves: [avant] } })
      .mockResolvedValue({ data: { ...recu, reserves: [{ ...avant, statut: 'resolue' }] } })
    installationsApi.modifierReserveChantier.mockRejectedValue({ response: { status: 409, data: { detail: 'Réserve levée le 24/12/2026 : elle ne se modifie plus.' } }, config: {} })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${avant.description}` }))
    fireEvent.change(await screen.findByLabelText('Texte de la réserve'), { target: { value: 'Rayure au panneau 4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('button', { name: '1 levée' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Modifier la réserve/ })).toBeNull()
    expect(await screen.findByText(/elle ne se modifie plus/)).toBeInTheDocument()
    expect(screen.queryByText('Réserve modifiée.')).toBeNull()
  })

  // Le serveur répond 200 mais garde un texte qui porte un montant réservé au bureau (`champs_ignores`).
  it('« Modifier » : texte gardé par le serveur, l\'écran ne dit pas « Réserve modifiée. » mais pourquoi', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const rendue = reponseContrat('installations', 'chantier_reserve_modifier').data
    preparer({ inst: chantier({ peut_remplir: true }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [rendue] } })
    installationsApi.modifierReserveChantier.mockResolvedValue({ data: { ...rendue, champs_ignores: [{ champ: 'description', motif: 'montant_reserve_au_bureau' }] } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: `Modifier la réserve : ${rendue.description}` }))
    fireEvent.change(await screen.findByLabelText('Texte de la réserve'), { target: { value: 'Rayure au panneau 5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/montant réservé au bureau : il n'a pas été modifié/)).toBeInTheDocument()
    expect(await screen.findByText(rendue.description)).toBeInTheDocument()
    expect(screen.queryByText('Réserve modifiée.')).toBeNull()
  })

  // E7 — une réserve close (levée ou retirée) : « Modifier » au Directeur seul, le serveur la garde de même.
  it.each([
    ['Directeur', ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'], true],
    ['Responsable', ['installation_gerer'], false],
  ])('E7 · réserve close, compte %s : « Modifier » offert = %s', async (roleNom, permissions, offert) => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const rendue = reponseContrat('installations', 'chantier_reserve_modifier').data
    const ouverte = { ...rendue, id: 15, description: 'Rayure sur le cadre', statut: 'ouverte', retrait: null }
    const levee = { ...ouverte, id: 16, description: 'Trappe refermée', statut: 'resolue' }
    const retiree = { ...ouverte, id: 17, description: 'Saisie en double', retrait: { le: '2026-12-24', par: 'Agent', motif: 'doublon' } }
    preparer({ inst: chantier({ peut_remplir: true }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [ouverte, levee, retiree] } })
    installationsApi.modifierReserveChantier.mockResolvedValue({ data: { ...levee, description: 'Trappe refermée et peinte' } })
    monter({ user: { id: 1 }, role: 'responsable', role_nom: roleNom, permissions })
    const modifier = (r) => screen.queryByRole('button', { name: `Modifier la réserve : ${r.description}` })
    await screen.findByText(ouverte.description)
    fireEvent.click(document.querySelector('.ch-reception__levees'))
    expect(await screen.findByText(levee.description)).toBeInTheDocument()
    expect(modifier(ouverte)).not.toBeNull() // l'ouverte reste modifiable par l'équipe
    expect(modifier(levee) !== null).toBe(offert)
    expect(modifier(retiree) !== null).toBe(offert)
    if (!offert) return
    fireEvent.click(modifier(levee))
    fireEvent.change(await screen.findByLabelText('Texte de la réserve'), { target: { value: 'Trappe refermée et peinte' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(installationsApi.modifierReserveChantier)
      .toHaveBeenCalledWith(101, 16, { description: 'Trappe refermée et peinte', bloquante: levee.bloquante }))
  })

  // Tour 5, RC5-2 — responsable et délai : avant les boutons (plus sous « Ajouter »), avec un cadre.
  it('tour 5 RC5-2 · les précisions d\'une réserve sont avant « Ajouter » et encadrées ; temps 3 courant : libellé court', async () => {
    preparer()
    monter()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Ajouter une réserve' }), { target: { value: 'Trappe à refermer' } })
    const responsable = screen.getByLabelText('Responsable')
    const ajouter = screen.getByRole('button', { name: 'Ajouter' })
    expect(responsable.compareDocumentPosition(ajouter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(regle(feuille, '.chantiers-v2 .ch-reception__ajout .ch-reception__precisions input')).toMatch(/border: 1px solid var\(--ch-filet-fort\)/)
    // Le temps 3 garde le libellé de la maquette (« N sur M · … »), jamais « En cours · … » qui le coupait à 1180.
    expect(document.querySelector('[data-etape="documents"] small').textContent).not.toMatch(/^En cours/)
  })

  /* RC7-5 — au téléphone, la page remontait en haut dès que la confirmation s'ouvrait. jsdom n'a pas de mise en
     page : on rejoue ce que mesure un vrai navigateur. Pendant la fenêtre, le verrou de défilement pose
     `overflow: hidden` sur <body> (haut d'un seul écran) : la page tombe à 0, SAUF si la feuille l'en empêche ;
     et `scrollTo` sans `behavior: 'instant'` est ANIMÉ (`html { scroll-behavior: smooth }`), donc sans effet immédiat. */
  it.each([
    ['Lever', 'Lever la réserve', 'Réserve levée.'],
    ['Retirer', 'Retirer la réserve', 'Réserve retirée.'],
  ])('RC7-5 · « %s » : la position ne bouge ni à l’annulation ni après confirmation, la page n’est pas remontée', async (geste, confirmer, phrase) => {
    preparer()
    const reception = reponseContrat('installations', 'chantier_reception').data
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    const ouverte = { ...existante, statut: 'ouverte', retrait: null }
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, peut_retirer_reserve: true, reserves: [ouverte] } })
    installationsApi.leverReserveChantier.mockResolvedValue({ data: {} })
    installationsApi.retirerReserveChantier.mockResolvedValue({ data: {} })
    let y = 640
    const verrou = regle(feuille, 'body[data-scroll-locked]:has(.chantiers-v2.ch-reception)')
    const tenue = /overflow: clip visible !important/.test(verrou)
    const verrouiller = new MutationObserver(() => { if (document.body.hasAttribute('data-scroll-locked') && !tenue) y = 0 })
    verrouiller.observe(document.body, { attributes: true, attributeFilter: ['data-scroll-locked'] })
    Object.defineProperty(window, 'scrollY', { get: () => y, configurable: true })
    const defiler = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const versVue = vi.fn()
    Element.prototype.scrollIntoView = versVue
    try {
      monter()
      const bouton = () => screen.findByRole('button', { name: geste === 'Lever' ? 'Lever' : /^Retirer la réserve :/ })
      fireEvent.click(await bouton())
      fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      const page = document.querySelector('main.ch-reception')
      const liste = document.querySelector('.ch-reception__liste')
      const lectures = installationsApi.getInstallation.mock.calls.length
      fireEvent.click(await bouton())
      if (geste === 'Retirer') fireEvent.change(await screen.findByLabelText(/Motif du retrait/), { target: { value: 'saisie en double' } })
      fireEvent.click(await screen.findByRole('button', { name: confirmer }))
      expect(await screen.findByText(phrase)).toHaveClass('ch-reception__annonce')
      expect(screen.queryByText('Chargement de la réception…')).toBeNull()
      await waitFor(() => expect(installationsApi.getInstallation.mock.calls.length).toBeGreaterThan(lectures))
      // Au-delà de la fermeture de la fenêtre et de la relecture : mêmes nœuds, même position, aucun défilement demandé.
      await new Promise((r) => setTimeout(r, 300))
      expect(document.querySelector('main.ch-reception')).toBe(page)
      expect(document.querySelector('.ch-reception__liste')).toBe(liste)
      expect(window.scrollY).toBe(640)
      expect(defiler).not.toHaveBeenCalled()
      expect(versVue).not.toHaveBeenCalled()
      // L'annonce se lit sans défiler : elle colle au bas de l'écran.
      expect(regle(feuille, '.chantiers-v2 .ch-reception__annonce')).toMatch(/position: sticky; bottom: 8px/)
    } finally {
      verrouiller.disconnect()
      defiler.mockRestore()
      delete Element.prototype.scrollIntoView
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true })
    }
  })

  // Tour 7, RC7-6 — seul le profil terrain (acte servi sans montant) est invité à demander au bureau.
  it('tour 7 RC7-6 · identifiants manquants : « demandez-les au bureau » seulement pour le profil terrain', async () => {
    preparer({ dos: reponseContrat('documents', 'dossier_contractuel', 'exemple_technicien') })
    installationsApi.getPackRemise.mockResolvedValue({ data: { reference: null, complet: false, persiste: false, pieces: [
      PIECE_ACCES_ABSENT,
    ] } })
    monter()
    await screen.findByText(/Version sans montant/)
    const carte = document.querySelector('.ch-reception__identifiants')
    expect(carte.textContent).toMatch(/demandez-les au bureau/)
  })

  // ACHT1405 « promesse après signature » — procès-verbal prêt à signer : la ligne sous le bouton ne porte aucun mot interne.
  it('ACHT1405 · procès-verbal prêt à signer : la note sous le bouton doré ne dit ni « figé » ni « onglet Contrats »', async () => {
    preparer({ dos: dossierAvecPv(PV_EMIS) })
    monter()
    const note = await screen.findByText('Après la signature : le procès-verbal signé est conservé dans le dossier du chantier.')
    expect(note.closest('.ch-reception__signature')).not.toBeNull()
    expect(note.closest('.ch-reception__signature').textContent).not.toMatch(/figé|onglet Contrats/)
  })

  // Tour 2, G3 — chantier déjà « Réceptionné » sans procès-verbal signé : dit en clair, avec ce que fera le bouton.
  it('tour 2 G3 · chantier « Réceptionné » sans PV signé : l\'écran le dit et dit ce que fait le bouton', async () => {
    preparer({ inst: chantier({ statut: 'receptionne' }) })
    monter()
    const mention = await screen.findByText(/Chantier marqué réceptionné sans procès-verbal signé \(étape « Réceptionné »\)\. Le bouton prépare le procès-verbal de réception, puis le client le signe ici\./)
    expect(mention).toHaveAttribute('role', 'status')
    expect(document.querySelector('[data-etape="signature"] small').textContent).toBe('Réceptionné sans PV')
    expect(screen.getByRole('button', { name: 'Faire signer la réception' })).toBeEnabled()
    cleanup()
    // À « Installé », aucune mention.
    preparer({ inst: chantier({ statut: 'installe' }) })
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(screen.queryByText(/réceptionné sans procès-verbal/)).toBeNull()
  })

  // Tour 2, G5 — le dialogue de signature annonce les réserves ouvertes, les pièces manquantes et l'absence d'essai.
  it('tour 2 G5 · avant de signer, le dialogue annonce réserves ouvertes, pièces manquantes et essais non saisis', async () => {
    const existante = { id: 7, description: 'Goulotte à refixer', statut: 'ouverte', bloquante: false, intervention: null }
    preparer()
    installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci', 'exemple_vide'))
    installationsApi.getReservesChantier.mockResolvedValue({ data: [{ ...existante, statut: 'ouverte' }, { ...existante, id: 99, statut: 'ouverte' }] })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: true, obligatoire: true },
      { type: 'datasheets', libelle: 'Fiches techniques des équipements', reference: null, present: false, obligatoire: false },
      { type: 'commissioning', libelle: 'Certificat de recette IEC 62446-1', reference: null, present: false, obligatoire: true },
    ] } })
    monter()
    // RC8-5 — la pièce se dit en mots du client, la norme en petit (jamais « IEC » dans le titre).
    const certificat = (await screen.findByText("Certificat des essais de l'installation")).closest('li')
    expect(certificat.querySelector('strong').textContent).not.toMatch(/IEC/)
    expect(certificat.querySelector('small').textContent).toBe('norme IEC 62446-1')
    // RC8-4 — au téléphone le compte des réserves passe à la ligne.
    expect(feuille).toMatch(/\.ch-reception__reserves \.ch-reception__tete \{ flex-wrap: wrap; row-gap: 4px; \}/)
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer la réception' }))
    const dialogue = await screen.findByRole('alertdialog')
    const lignes = [...dialogue.querySelectorAll('li')].map((li) => li.textContent)
    expect(lignes).toEqual(expect.arrayContaining([
      "Aucun essai n'est saisi pour ce chantier.",
      '2 réserves ouvertes : elles restent à lever après la signature.',
      '1 pièce obligatoire du dossier manque encore.',
    ]))
    expect(documentsApi.emettreActe).not.toHaveBeenCalled()
    cleanup()
    // PV déjà émis : le même rappel précède l'ouverture de la signature.
    preparer({ dos: dossierAvecPv(PV_EMIS) })
    installationsApi.getReservesChantier.mockResolvedValue({ data: [{ ...existante, statut: 'ouverte' }] })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Faire signer la réception' }))
    const avant = await screen.findByRole('alertdialog')
    expect(within(avant).getByText('Avant de faire signer')).toBeInTheDocument()
    expect(within(avant).getByText('1 réserve ouverte : elle reste à lever après la signature.')).toBeInTheDocument()
    fireEvent.click(within(avant).getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByRole('dialog', { name: /sign/i })).toBeInTheDocument()
  })

  // Tour 2, G7 — « Non concerné » n'est ni remis ni manquant : lu sans coche, hors du compte (pièces servies).
  it('tour 2 G7 · une pièce « Non concerné » sort du compte et ne porte pas de coche', async () => {
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: false, obligatoire: true },
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: false, obligatoire: true, detail: null },
      { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: 'Non concerné', present: true, obligatoire: false },
    ] } })
    monter()
    const carte = (await screen.findByRole('heading', { name: "Remis au client aujourd'hui" })).closest('section')
    expect(carte.querySelector('.ch-reception__compte').textContent).toBe('0 sur 4')
    const ligne = [...carte.querySelectorAll('.ch-reception__piece')].find((li) => li.textContent.includes('Dossier administratif'))
    expect(ligne.dataset.present).toBe('sans')
    expect(ligne.textContent).toBe("—Dossier administratif de l'installationnon concerné")
    expect(document.querySelector('[data-etape="documents"] small').textContent).toMatch(/^0 sur 4 · 4 manquent$/)
  })

  // Relecture de sortie, défaut C — « Aucune autre réserve » n'enregistre rien : le temps 2 ne dit donc pas « Fait »
  // (le rechargement le contredisait) ; le geste fait seulement passer à la suite, aux documents remis.
  it('défaut C · « Aucune autre réserve » passe aux documents sans affirmer « Fait » : même compte avant et après', async () => {
    preparer()
    monter()
    const bouton = await screen.findByRole('button', { name: 'Aucune autre réserve' })
    const temps = document.querySelector('[data-etape="reserves"]')
    expect(temps.dataset.fait).toBe('non')
    expect(temps.querySelector('small').textContent).toMatch(/aucune notée$/)
    fireEvent.click(bouton)
    expect(temps.dataset.fait).toBe('non')
    expect(temps.querySelector('small').textContent).toMatch(/aucune notée$/)
    expect(temps.textContent).not.toContain('Fait')
    expect(document.querySelector('[data-etape="verifier"]').dataset.courant).toBe('non')
    expect(document.querySelector('[data-etape="documents"]').dataset.courant).toBe('oui')
  })

  // Rejeu G5 — « Aucune autre réserve » a un effet visible : la colonne de droite est marquée et la phrase le dit.
  it('rejeu G5 · « Aucune autre réserve » marque la colonne de droite et le dit', async () => {
    preparer()
    monter()
    const bouton = await screen.findByRole('button', { name: 'Aucune autre réserve' })
    fireEvent.click(bouton)
    expect(document.querySelector('.ch-reception__droite').dataset.courant).toBe('oui')
    expect(screen.getByText('Aucune autre réserve : la suite, ce sont les documents remis, puis la signature.')).toBeInTheDocument()
  })

  // ACHT1405 écart 2 — la colonne de droite ne défile plus : la signature et son paragraphe sont
  // hors de la zone qui défile (les pièces remises), donc jamais coupés. À juger à l'écran.
  it('ACHT1405 écart 2 · colonne de droite sans défilement : la note et le bouton doré sont hors de la liste des pièces', async () => {
    preparer()
    monter()
    const note = await screen.findByText(/le procès-verbal de réception est préparé, puis le client le signe ici/)
    expect(note.closest('.ch-reception__docs')).toBeNull()
    expect(note.closest('.ch-reception__signature')).not.toBeNull()
    // Un seul paragraphe : ce qui se passe à la signature, puis le reste à régler servi.
    expect(note.querySelector('[data-solde]').textContent).toMatch(/Reste à régler sur la vente : 43\s?400 DH/)
    expect(screen.getByRole('button', { name: 'Faire signer la réception' }).closest('.ch-reception__docs')).toBeNull()
    expect(regle(tablette, '.chantiers-v2 .ch-reception__droite')).toMatch(/overflow-x: hidden; overflow-y: auto/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__vue')).toMatch(/overflow-y: auto/)
  })

  it('ACHT1405 écart 4 · en-tête : un seul tiret, « Tout est enregistré sur la tablette », « N à envoyer » seulement s\'il en reste', async () => {
    preparer({ inst: chantier({ entete: { client: 'Omar Chraibi', ville: 'Rabat', type_libelle: 'Résidentiel', resume_materiel: '14 panneaux · 8,1 kWc' }, retard: { en_retard: false, jours: 0 } }) })
    file.etat = { online: true, pending: 1, pendingPhotos: 1 }
    const { unmount } = monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    const entete = document.querySelector('.ch-reception__entete')
    expect(entete.querySelector('.ch-bandeau__titre').textContent).toBe('Réception — Omar Chraibi, Rabat')
    expect(entete.querySelector('.ch-bandeau__sous').textContent).toBe('14 panneaux · 8,1 kWc · pose et équipe : non disponibles')
    expect(entete.textContent).toMatch(/Tout est enregistré sur la tablette/)
    // G12 — « sur la tablette » n'est montré que sur un écran tactile.
    expect(feuille).toMatch(/\.ch-reception__sur-tablette \{ display: none; \}\s*@media \(pointer: coarse\)/)
    expect(entete.textContent).toMatch(/2 à envoyer/)
    expect(entete.textContent).not.toMatch(/À l'heure|Résidentiel/)
    unmount()
    file.etat = { online: true, pending: 0, pendingPhotos: 0 }
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-reception__entete').textContent).not.toMatch(/à envoyer/)
  })

  it('ACHT1405 écart 5 · réserves : pastille « en cours », la phrase, une carte par réserve ouverte, aucune suppression', async () => {
    preparer()
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    const ouverte = { ...existante, id: 1, statut: 'ouverte', bloquante: false, description: 'Goulotte du garage à refixer', responsable: 'Équipe Karim', date_echeance: '2026-12-25' }
    const levee = { ...existante, id: 2, statut: 'levee', description: 'Étiquette du tableau' }
    installationsApi.getReservesChantier.mockResolvedValue({ data: [ouverte, levee] })
    const { unmount } = monter()
    const carte = (await screen.findByRole('heading', { name: 'Réserves' })).closest('section')
    expect(carte.querySelector('.ch-reception__pastille').textContent).toBe('en cours')
    expect(carte.textContent).toMatch(/2 réserves notées/)
    expect(screen.getByText("Une réserve n'empêche pas de signer.")).toBeInTheDocument()
    const lignes = carte.querySelectorAll('.ch-reception__reserve')
    expect(lignes).toHaveLength(1)
    expect(lignes[0].textContent).toMatch(/Goulotte du garage à refixerResponsable : Équipe KarimOuverte · à lever avant le 25 déc\./)
    expect(lignes[0].querySelector('.ch-reception__statut svg')).not.toBeNull()
    expect(screen.queryByText('Étiquette du tableau')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '1 levée' }))
    expect(screen.getByText('Étiquette du tableau')).toBeInTheDocument()
    // Non tranché par Reda : aucune suppression de réserve à l'écran.
    expect(screen.queryByRole('button', { name: /Supprimer|Retirer|Effacer/ })).toBeNull()
    unmount()
    // Une réserve bloquante ouverte : la phrase n'est pas dite ; réserves levées seulement : plus de pastille.
    installationsApi.getReservesChantier.mockResolvedValue({ data: [{ ...ouverte, bloquante: true }] })
    const second = monter()
    await screen.findByText('Goulotte du garage à refixer')
    expect(screen.queryByText("Une réserve n'empêche pas de signer.")).toBeNull()
    second.unmount()
    installationsApi.getReservesChantier.mockResolvedValue({ data: [levee] })
    monter()
    await screen.findByRole('button', { name: '1 levée' })
    expect(document.querySelector('.ch-reception__pastille')).toBeNull()
  })

  it('ACHT1405 écart 7 · les quatre temps tiennent chacun sur une ligne : mots courts, jamais de retour à la ligne', async () => {
    preparer()
    installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci', 'exemple_vide'))
    const [existante] = reponseContrat('installations', 'recette_ci').data.reserves
    installationsApi.getReservesChantier.mockResolvedValue({ data: [{ ...existante, statut: 'ouverte' }] })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: true, obligatoire: true },
      { type: 'datasheets', libelle: 'Fiches techniques des équipements', reference: null, present: false, obligatoire: false },
      { type: 'commissioning', libelle: 'Certificat de recette IEC 62446-1', reference: null, present: false, obligatoire: true },
    ] } })
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    const temps = [...document.querySelectorAll('.ch-reception__etapes li')].map((li) => [li.querySelector('strong').textContent, li.querySelector('small').textContent])
    expect(temps).toEqual([
      ['1 Vérifier ensemble', 'En cours · aucun essai'],
      ['2 Réserves', '1 notée'],
      ['3 Documents remis', '1 sur 2 · 1 manque'],
      ['4 Signature', 'À faire avec le client'],
    ])
    // Aucun état ne dépasse la longueur de la maquette (« À faire avec le client », 22 signes).
    for (const [, etat] of temps) expect(etat.length).toBeLessThanOrEqual(22)
    expect(document.querySelector('[data-etape="documents"] .ch-reception__barre').style.getPropertyValue('--reception-part')).toBe('50%')
    const une = feuille.slice(feuille.indexOf('.chantiers-v2 .ch-reception__etapes strong,'))
    expect(une.slice(0, une.indexOf('}'))).toMatch(/white-space: nowrap; overflow: hidden; text-overflow: ellipsis/)
  })

  it('lot 4 · « Remis au client » : les cases se cochent, les numéros de série relevés comptent, aucune notice ; refus : la case revient et le dit', async () => {
    const lue = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const { remise } = reponseContrat('installations', 'chantier_reception').data
    preparer({ inst: chantier({ garantie_installation_mois: 36 }) })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: true, obligatoire: true },
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: false, obligatoire: true },
    ] } })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...lue, remise } })
    monter()
    const pose = await screen.findByRole('checkbox', { name: 'Garantie de pose : remis au client' })
    const carte = pose.closest('section')
    const compte = () => carte.querySelector('.ch-reception__compte').textContent
    // Une seule garantie notée remise par le contrat ; le schéma manque : pas de case, « manque ».
    expect(compte()).toBe('1 sur 5')
    expect(document.querySelector('[data-etape="documents"] small').textContent).toBe('1 sur 5 · 1 manque')
    expect(screen.getByRole('checkbox', { name: 'Garantie des panneaux : remis au client' })).toBeChecked()
    expect(pose).not.toBeChecked()
    // Qui a coché, et quand, lus du serveur ; rien sous une case vide.
    const geste = 'cochée le 23 déc. par Youssef Alami'
    const ligne = (nom) => screen.getByRole('checkbox', { name: `${nom} : remis au client` }).closest('li')
    expect(ligne('Garantie des panneaux').textContent).toContain(geste)
    expect(ligne('Garantie de pose').textContent).not.toMatch(/cochée/)
    expect(screen.queryByRole('checkbox', { name: /Schéma/ })).toBeNull()
    expect(carte.textContent).toContain('Numéros de série15 sur 15 relevés')
    expect(carte.textContent).not.toContain('Notice')

    // Refus du serveur : sa phrase s'affiche, la case revient.
    installationsApi.noterRemiseClient.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Chantier annulé.' } } })
    fireEvent.click(pose)
    expect(installationsApi.noterRemiseClient).toHaveBeenCalledWith(101, 'garantie-pose', true)
    expect(await screen.findByText('Chantier annulé.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Garantie de pose : remis au client' })).not.toBeChecked())

    // Accepté : la case reste, relue du serveur, et le compte suit.
    installationsApi.noterRemiseClient.mockResolvedValue(reponseContrat('installations', 'chantier_remise_client'))
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...lue, remise: { ...remise, remis: { ...remise.remis, 'garantie-pose': remise.remis['garantie-panneaux'] } } } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Garantie de pose : remis au client' }))
    await waitFor(() => expect(compte()).toBe('2 sur 5'))
    await waitFor(() => expect(ligne('Garantie de pose').textContent).toContain(geste))
    cleanup()

    // Sans le droit : les cases se lisent, éteintes ; sans série servie : aucune ligne de séries.
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...lue, remise: { ...lue.remise, peut_cocher: false } } })
    monter()
    expect(await screen.findByRole('checkbox', { name: 'Garantie de pose : remis au client' })).toBeDisabled()
    expect(screen.queryByText('Numéros de série')).toBeNull()
  })

  it('PV déjà signé et aucune coche : l\'ancien compte (pièces au dossier), jamais « 0 sur N » ; les cases s\'ouvrent d\'un geste ; une coche posée fait foi', async () => {
    const lue = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    preparer({ inst: chantier({ garantie_installation_mois: 36 }) })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: true, obligatoire: true },
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: false, obligatoire: true },
    ] } })
    const servir = (remise) => installationsApi.getChantierReception.mockResolvedValue({ data: { ...lue, remise: { ...lue.remise, ...remise } } })
    const compte = () => document.querySelector('.ch-reception__compte').textContent
    servir({ compte_presentes: true })
    monter()
    const ouvrir = await screen.findByRole('button', { name: 'Noter les pièces remises une à une' })
    expect(compte()).toBe('3 sur 4')
    expect(screen.queryByRole('checkbox', { name: /remis au client/ })).toBeNull()
    fireEvent.click(ouvrir)
    expect(screen.getByRole('checkbox', { name: 'Garantie de pose : remis au client' })).not.toBeChecked()
    cleanup()
    const { remis } = reponseContrat('installations', 'chantier_reception').data.remise
    servir({ compte_presentes: false, remis })
    monter()
    expect(await screen.findByRole('checkbox', { name: 'Garantie des panneaux : remis au client' })).toBeChecked()
    expect(compte()).toBe('1 sur 4')
    expect(screen.queryByRole('button', { name: 'Noter les pièces remises une à une' })).toBeNull()
  })

  it('garanties du matériel : la durée du procès-verbal quand elle existe, sinon « à renseigner » et où la saisir', async () => {
    const lue = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const { garanties } = reponseContrat('installations', 'chantier_reception').data
    const lignes = async (servies) => {
      cleanup()
      preparer({ inst: chantier({ garantie_installation_mois: 36 }) })
      installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
        { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: true, obligatoire: true }] } })
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...lue, garanties: servies } })
      monter()
      await screen.findByRole('group', { name: 'Pièces remises' })
      return [...document.querySelectorAll('.ch-reception__piece')].slice(0, 3).map((li) => [li.querySelector('.ch-reception__droit').textContent, li.querySelector('small')?.textContent ?? null])
    }
    expect(await lignes(garanties)).toEqual([['25 ans', null], ['10 ans', null], ['3 ans', null]])
    expect(await lignes({ ...garanties, onduleur: null })).toEqual([['25 ans', null], ['à saisir dans Stock', null], ['3 ans', null]])
    expect((await lignes({ panneaux: null, onduleur: null, sans_vente: true }))[0]).toEqual(['à renseigner', 'aucun devis lié'])
  })

  it('un seul compte en tête ; chaque pièce hors du compte dit « facultatif » sur sa ligne, remise ou non', async () => {
    preparer({ inst: chantier({ garantie_installation_mois: 36 }) })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'garanties', libelle: 'Garanties', reference: null, present: true, obligatoire: true },
      { type: 'datasheets', libelle: 'Fiches techniques', reference: null, present: true, obligatoire: false },
      { type: 'note_structure', libelle: 'Note de structure', reference: null, present: false, obligatoire: false },
    ] } })
    installationsApi.getChantierReception.mockResolvedValue({ data: reponseContrat('installations', 'chantier_reception').data })
    monter()
    await screen.findByRole('group', { name: 'Pièces remises' })
    const facultatives = [...document.querySelectorAll('.ch-reception__piece')].filter((li) => li.textContent.includes('facultatif'))
    expect(facultatives.map((li) => li.querySelector('strong').textContent)).toEqual(
      ['Numéros de série', 'Fiches techniques', 'Vérification de la solidité du support'])
    const section = document.getElementById('reception-documents')
    expect(section.querySelector('.ch-reception__tete').textContent).toContain('1 sur 3')
    expect(section.textContent).not.toMatch(/hors compte/)
  })

  it('RC8-5 · les pièces se nomment en mots du client, la loi et la norme en petit', async () => {
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: 'Approuvé', present: true, obligatoire: true },
      { type: 'pv_mise_sous_tension', libelle: 'PV de mise sous tension', reference: null, present: false, obligatoire: false },
      { type: 'note_structure', libelle: 'Note de structure', reference: null, present: false, obligatoire: false },
    ] } })
    monter()
    await screen.findByText('Compte rendu de mise en marche')
    expect([...document.querySelectorAll('.ch-reception__piece strong')].map((x) => x.textContent)).toEqual(
      ["Dossier administratif de l'installation", 'Compte rendu de mise en marche', 'Vérification de la solidité du support'])
    expect(screen.getByText('loi 82-21').tagName).toBe('SMALL')
  })

  it('RC10-2 · les précisions des pièces défilent AVEC la liste, elles ne lui prennent plus sa place', async () => {
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces: [
      { type: 'garanties', libelle: 'Garanties matériel & production', reference: null, present: false, obligatoire: true, detail: 'Garantie non renseignée : Onduleur 5 kW' },
      { type: 'datasheets', libelle: 'Fiches techniques des équipements', reference: null, present: false, obligatoire: false },
    ] } })
    monter()
    const vue = await screen.findByRole('group', { name: 'Pièces remises' })
    expect(within(vue).getByText('Garantie non renseignée : Onduleur 5 kW')).toBeInTheDocument()
    expect(within(vue).getByText('facultatif')).toBeInTheDocument()
    expect(within(vue).queryByRole('button', { name: 'Générer le pack de remise' })).toBeNull()
  })

  it('RC10-3 · réseau coupé pendant la photo : la réserve est là et dite notée, « Réessayer » n\'envoie que la photo', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const { data: ligne } = reponseContrat('installations', 'chantier_reserve_photo')
    // La création ne sert pas `photo` (`reserve_contrat`) : elle se joint après.
    const { photo: _jointe, ...sansPhoto } = ligne
    const creee = { ...sansPhoto, id: 40, description: 'Cache du coffret' }
    const coupure = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
    const photo = new File(['x'], 'coffret.jpg', { type: 'image/jpeg' })
    const saisir = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Photo' }))
      fireEvent.change(screen.getByLabelText('Photo de la réserve'), { target: { files: [photo] } })
      fireEvent.change(screen.getByLabelText('Ajouter une réserve'), { target: { value: creee.description } })
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    }
    const entete = () => document.querySelector('.ch-reception__entete')
    preparer()
    installationsApi.ajouterReserveChantier.mockImplementation(async () => {
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [creee] } })
      return { data: creee }
    })
    recordsApi.uploadAttachment.mockResolvedValue({ data: { id: 77 } })
    installationsApi.joindrePhotoReserveChantier.mockRejectedValueOnce(coupure)
    installationsApi.joindrePhotoReserveChantier.mockResolvedValue({ data: ligne })
    monter()
    await saisir()
    await waitFor(() => expect(entete().textContent).toMatch(/La photo n'est pas enregistrée/))
    expect(document.querySelector('.ch-reception__reserve strong').textContent).toBe(creee.description)
    expect(screen.getByText(/^Réserve notée : « Cache du coffret »/)).toBeInTheDocument()
    fireEvent.click(within(entete()).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(entete().textContent).toMatch(/Tout est enregistré/))
    // La photo déjà envoyée n'est pas renvoyée, la réserve n'est pas recréée.
    expect(installationsApi.ajouterReserveChantier).toHaveBeenCalledTimes(1)
    expect(recordsApi.uploadAttachment).toHaveBeenCalledTimes(1)
    expect(installationsApi.joindrePhotoReserveChantier).toHaveBeenCalledTimes(2)
    cleanup()

    // Coupée AVANT la création : rien n'est noté ; « Réessayer » crée la réserve, puis envoie sa photo.
    vi.clearAllMocks()
    preparer()
    installationsApi.ajouterReserveChantier.mockReset()
    installationsApi.ajouterReserveChantier.mockRejectedValueOnce(coupure)
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: creee })
    installationsApi.joindrePhotoReserveChantier.mockResolvedValue({ data: ligne })
    monter()
    await saisir()
    await waitFor(() => expect(entete().textContent).toMatch(/Le dernier geste n'est pas enregistré/))
    expect(recordsApi.uploadAttachment).not.toHaveBeenCalled()
    fireEvent.click(within(entete()).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(installationsApi.joindrePhotoReserveChantier).toHaveBeenCalledWith(101, 40, 77))
    expect(installationsApi.ajouterReserveChantier).toHaveBeenCalledTimes(2)
    cleanup()

    // Relecture coupée elle aussi : l'écran garde ce qu'il montrait, jamais « introuvable ».
    preparer()
    monter()
    await screen.findByRole('textbox', { name: 'Ajouter une réserve' })
    installationsApi.getInstallation.mockRejectedValue(coupure)
    fireEvent.change(screen.getByLabelText('Ajouter une réserve'), { target: { value: 'Vis' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByText(/^Réserve notée : « Vis »/)).toBeInTheDocument()
    expect(screen.queryByText(/introuvable/)).toBeNull()
  })

  it('lot 4 RC12-1 · sous 480 px, l\'état d\'un temps passe à la ligne au lieu d\'être coupé', () => {
    const telephone = feuille.slice(feuille.indexOf('/* RC12-1'), feuille.indexOf('/* RC8-4'))
    expect(telephone).toMatch(/max-width: 480px/)
    expect(telephone).toMatch(/__etapes small \{ white-space: normal; overflow: visible/)
  })

  it('tablette · avec des essais saisis, une réserve se lit en entier : la carte garde 352 px et la grille des essais défile', () => {
    // Le sélecteur porte le parent : sans lui, « min-height: 0 » des cartes de gauche l'emportait et la liste tombait à 54 px.
    expect(regle(tablette, '.chantiers-v2 .ch-reception__gauche > .ch-reception__reserves:has(.ch-reception__reserve)')).toMatch(/min-height: 352px/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__liste li')).toMatch(/flex: none/)
    const basse = tablette.slice(tablette.indexOf('@media (max-height: 759px)'))
    expect(regle(basse, '.chantiers-v2 .ch-reception__gauche')).toMatch(/overflow-y: auto/)
  })

  it('téléphone · le bilan des essais passe sous son titre et les essais se lisent sur une colonne', () => {
    const telephone = feuille.slice(feuille.indexOf('/* RC8-4'))
    expect(telephone).toMatch(/max-width: 480px/)
    expect(regle(telephone, '.chantiers-v2 .ch-reception__verifs .ch-reception__tete')).toMatch(/flex-wrap: wrap/)
    expect(regle(telephone, '.chantiers-v2 .ch-reception__verifs .ch-reception__titre')).toMatch(/flex-basis: 100%/)
    expect(regle(telephone, '.chantiers-v2 .ch-reception__grille')).toMatch(/grid-template-columns: minmax\(0, 1fr\)/)
  })

  it('tablette · les blancs autour du filet et du paragraphe rendent sa place à la sixième pièce remise', () => {
    expect(regle(tablette, '.chantiers-v2 .ch-reception__separateur')).toMatch(/margin: 0 0 6px/)
    // Les deux lignes d'une pièce remise se touchent : l'écart ne vaut qu'entre les colonnes, le filet reste dégagé.
    expect(regle(feuille, '.ch-reception__coche:has(small):has(.ch-reception__droit)')).toMatch(/gap: 0 12px;/)
    expect(regle(tablette, '.chantiers-v2 .ch-reception__signature .ch-reception__apres')).toMatch(/line-height: 19px/)
  })

  // Une fiche de la norme entièrement remplie, telle que la route de la recette la sert (décimales de la base comprises).
  const recetteNorme = (plus = {}) => ({ data: { installation: 75, record: {
    id: 31, date_essai: '2026-12-25', resultat: 'conforme',
    doc_dossier_ok: true, doc_schema_ok: true, doc_datasheets_ok: true,
    visuel_structure_ok: true, visuel_cablage_ok: true, visuel_terre_ok: true,
    continuite_terre_ok: true, continuite_terre_ohm: '12.000', polarite_ok: true, isolement_ok: true, isolement_mohm: '25.00',
    production_test_kw: '6.20', production_attendue_kw: '6.40', performance_ok: true,
    securite_coupure_ok: true, securite_signalisation_ok: true, ...plus } } })
  const lignesDesEssais = async (plus) => {
    preparer()
    installationsApi.getRecette.mockResolvedValue(recetteNorme(plus))
    const { unmount } = monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les essais' }))
    const lu = [...document.querySelectorAll('.ch-reception__grille li')].map((li) => li.textContent)
    const bilan = document.querySelector('.ch-reception__bilan').textContent
    unmount()
    return { lu, bilan, cables: lu.find((t) => t.includes('des câbles')) }
  }

  describe('ce que nous avons vérifié ensemble · les constats dits au client', () => {
    const lire = async (plus, nettoye, inst = {}) => {
      preparer({ inst: chantier(inst) })
      installationsApi.getRecette.mockResolvedValue(recetteNorme(plus))
      const { data } = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature')
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...data, chantier_nettoye: nettoye } })
      monter()
      await screen.findByText('Ce que nous avons vérifié ensemble')
      return () => [...document.querySelectorAll('.ch-reception__grille li')].map((li) => [li.dataset.etat, li.textContent.slice(1).replace(/\s+/g, ' ')])
    }
    const photo = reponseContrat('installations', 'chantier_reception').data.chantier_nettoye

    it('viennent en premier, chacun avec sa preuve ; sans champ, « À renseigner »', async () => {
      const lignes = await lire({}, photo)
      expect(lignes()).toEqual([
        ['oui', 'Panneaux fixés et alignés12 panneaux, structure contrôlée'],
        ['vide', 'Étanchéité des passages de toitÀ renseigner'],
        ['oui', 'Mise à la terre mesurée12 Ω · Conforme'],
        ['oui', 'Onduleur en service6,2 kW relevés · Il produit'],
        ['vide', 'Production visible par le clientÀ renseigner'],
        ['oui', 'Chantier nettoyéphoto ajoutée le 23 déc. à 11:50'],
      ])
      expect(screen.getByRole('img', { name: 'Le chantier nettoyé' })).toHaveAttribute('src', photo.url)
      // Le compte est celui des lignes affichées : deux sans donnée, donc ni « 6 sur 6 » ni vert, ici comme au premier temps.
      const bilan = () => document.querySelector('.ch-reception__bilan')
      const temps = document.querySelector('[data-etape="verifier"]')
      expect(bilan().textContent).toBe('4 constats sur 6, 2 à renseigner')
      expect(bilan()).toHaveAttribute('data-fait', 'non')
      expect(temps).toHaveAttribute('data-fait', 'non')
      expect(temps.querySelector('small').textContent).toBe('4 sur 6 · 2 à renseigner')
      // Les essais sont conformes : rien n'arrête la réception à ce temps.
      expect(temps).toHaveAttribute('data-courant', 'non')
      fireEvent.click(screen.getByRole('button', { name: 'Voir les essais' }))
      expect(lignes()).toHaveLength(6)
      expect(bilan().textContent).toBe('6 essais sur 6 · le 25 déc.')
      expect(bilan()).toHaveAttribute('data-fait', 'oui')
      expect(screen.getByText('Branchement et isolation des câbles')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Revenir aux constats' }))
      expect(screen.getByText('Panneaux fixés et alignés')).toBeInTheDocument()
    })

    it('un essai refusé reste nommé pendant que les essais sont repliés ; sans photo rien n\'est affirmé', async () => {
      const lignes = await lire({ isolement_ok: false, performance_ok: false, visuel_structure_ok: null, continuite_terre_ok: null }, null)
      expect(document.querySelector('.ch-reception__refuses').textContent).toBe("Non conformes : Branchement et isolation des câbles, Production d'essai")
      expect(lignes().map(([etat]) => etat)).toEqual(['vide', 'vide', 'info', 'non', 'vide', 'vide'])
      expect(document.querySelector('.ch-reception__bilan').textContent).toBe('1 constat sur 6, 1 non conforme, 4 à renseigner')
      expect(screen.queryByRole('img', { name: 'Le chantier nettoyé' })).toBeNull()
    })

    it('une photo que ce compte ne peut pas ouvrir se dit, sans coche verte', async () => {
      const lignes = await lire({}, photo)
      fireEvent.error(screen.getByRole('img', { name: 'Le chantier nettoyé' }))
      expect(lignes().at(-1)).toEqual(['info', "Chantier nettoyéLa photo ne s'ouvre pas ici"])
    })

    it('pompage : les essais de la pompe restent à l\'écran, suivis de la photo du chantier nettoyé', async () => {
      const recette = reponseContrat('installations', 'recette_pompage')
      installationsApi.getRecettePompage.mockResolvedValue(recette)
      const lignes = await lire({}, photo, { type_installation: 'agricole' })
      await waitFor(() => expect(lignes().at(-1)).toEqual(['oui', 'Chantier nettoyéphoto ajoutée le 23 déc. à 11:50']))
      expect(screen.getByText("Débit d'eau")).toBeInTheDocument()
      expect(screen.queryByText('Étanchéité des passages de toit')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Voir les essais' })).toBeNull()
    })
  })

  it('essais de la norme · six lignes sur trois rangs ; la ligne des câbles porte ses deux essais et nomme celui qui manque', async () => {
    const tout = await lignesDesEssais()
    expect(tout.lu).toHaveLength(6)
    // Aucune heure de fin n'est servie : le jour des essais, jamais « fini à ».
    expect(tout.bilan).toBe('6 essais sur 6 · le 25 déc.')
    expect(tout.cables).toMatch(/2 sur 2 vérifiés · 25.* MΩ · Conforme$/)
    const refuse = await lignesDesEssais({ isolement_ok: false })
    expect(refuse.cables).toMatch(/^✕.*1 sur 2 vérifiés · 25.* MΩ · Isolation non conforme$/)
    expect(refuse.bilan).toMatch(/^5 essais sur 6 · /)
    const attente = await lignesDesEssais({ polarite_ok: null, isolement_ok: null, isolement_mohm: null })
    expect(attente.cables).toMatch(/0 sur 2 vérifiés · Sens et isolation à renseigner$/)
    // Un essai refusé et l'autre pas encore saisi : les deux se disent.
    const mixte = await lignesDesEssais({ polarite_ok: false, isolement_ok: null })
    expect(mixte.cables).toMatch(/^✕.*Sens non conforme, isolation à renseigner$/)
  })

  it.each([
    ['tous conformes', {}, 'oui', '6 essais sur 6', null],
    ['un refusé, fiche encore « conforme »', { continuite_terre_ok: false }, 'non', '5 essais sur 6', 'Non conforme : Mise à la terre vérifiée'],
    ['un refusé, fiche « non conforme »', { continuite_terre_ok: false, resultat: 'non_conforme' }, 'non', '5 essais sur 6', 'Non conforme : Mise à la terre vérifiée'],
    ['deux refusés', { continuite_terre_ok: false, performance_ok: false, resultat: 'non_conforme' }, 'non', '4 essais sur 6', "Non conformes : Mise à la terre vérifiée, Production d'essai"],
    ['un pas encore saisi', { performance_ok: null }, 'non', '5 essais sur 6', null],
  ])('contrôle des essais, %s : vert seulement si tout est conforme, et les essais refusés sont nommés', async (_, plus, vert, compte, nommes) => {
    preparer()
    installationsApi.getRecette.mockResolvedValue(recetteNorme(plus))
    monter()
    const carte = (await screen.findByText('Mise à la terre mesurée')).closest('section')
    // Les constats ont toujours une ligne à renseigner : ni leur compte ni le premier temps ne sont verts.
    expect(document.querySelector('[data-etape="verifier"]')).toHaveAttribute('data-fait', 'non')
    expect(carte.querySelector('.ch-reception__bilan')).toHaveAttribute('data-fait', 'non')
    fireEvent.click(screen.getByRole('button', { name: 'Voir les essais' }))
    expect(carte.querySelector('.ch-reception__bilan')).toHaveAttribute('data-fait', vert)
    expect(carte.querySelector('.ch-reception__bilan').textContent).toMatch(new RegExp(`^${compte} · `))
    expect(carte.querySelector('.ch-reception__refuses')?.textContent ?? null).toBe(nommes)
  })

  it('essais de la norme · une mesure se lit sans zéros inutiles, un vrai chiffre reste entier', async () => {
    const { lu } = await lignesDesEssais({ production_test_kw: '1200.50' })
    const texte = lu.join(' | ')
    expect(texte).toMatch(/vérifiée12 Ω/)
    expect(texte).toMatch(/ 25 MΩ/)
    expect(texte).toMatch(/1\s200,5 kW relevés · 6,4 kW attendus/)
    expect((await lignesDesEssais({ continuite_terre_ohm: '0.105', isolement_mohm: '100.00' })).lu.join(' | ')).toMatch(/0,105 Ω.* 100 MΩ/)
  })

  it('« Passez aux documents remis, à droite. » : « à droite » ne se dit que si les documents y sont', async () => {
    preparer()
    monter()
    const cote = await screen.findByText(', à droite')
    expect(cote.closest('[role="status"]').textContent).toBe("Rien d'autre à noter ? Passez aux documents remis, à droite.")
    // Une seule colonne (téléphone, tablette debout) : les documents sont dessous.
    const uneColonne = feuille.slice(feuille.indexOf('@media (max-width: 960px)'), feuille.indexOf('/* ACHT1442'))
    expect(uneColonne).toMatch(/\.chantiers-v2\.ch-reception \{ grid-template-columns: minmax\(0, 1fr\)/)
    expect(regle(uneColonne, '.chantiers-v2 .ch-reception__a-droite')).toMatch(/display: none/)
  })

  it('ACHT1405 temps B · date de pose et équipe dans l\'en-tête, photo et note dictée de la réserve, tracé de la signature', async () => {
    const recu = reponseContrat('installations', 'chantier_reception')
    const [servie] = recu.data.reserves
    preparer({ dos: dossierAvecPv(PV_SIGNE_PAR_OMAR), inst: chantier({ entete: { client: 'Villa Chraibi', ville: 'Rabat', resume_materiel: '14 panneaux · 8,1 kWc' } }) })
    installationsApi.getChantierReception.mockResolvedValue(recu)
    const { unmount } = monter()
    await screen.findByText('Réception signée')
    expect(document.querySelector('.ch-reception__entete .ch-bandeau__sous').textContent).toBe('14 panneaux · 8,1 kWc · pose le mercredi 23 déc. · Équipe Youssef')
    // La liste est celle de la route de la réception ; la réserve retirée est rangée à part.
    const lignes = document.querySelectorAll('.ch-reception__reserve')
    expect(lignes).toHaveLength(1)
    expect(lignes[0].querySelector('img')).toHaveAttribute('src', servie.photo.url)
    expect(lignes[0].textContent).toContain(`« ${servie.memo.transcription} »`)
    // ACHT1509 — la note dictée s'ÉCOUTE : lecteur audio sur l'adresse servie.
    expect(lignes[0].querySelector('audio')).toHaveAttribute('src', servie.memo.url)
    expect(lignes[0].querySelector('audio')).toHaveAttribute('controls')
    expect(document.querySelector('.ch-reception__compte-reserves').textContent).toBe('2 réserves notées')
    expect(screen.getByRole('img', { name: 'Signature de Omar Chraibi' })).toHaveAttribute('src', recu.data.signature.image)
    // Le contrat le dit : une note dictée ne se joint pas à une réserve posée sur le chantier.
    expect(screen.queryByRole('button', { name: /Dicter/ })).toBeNull()
    unmount()

    // ACHT1507 — avant signature, sans équipe servie : l'en-tête le DIT (« à renseigner »), aucune image.
    preparer({ inst: chantier({ entete: { client: 'Villa Chraibi', ville: 'Rabat', resume_materiel: null } }) })
    installationsApi.getChantierReception.mockResolvedValue(reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature'))
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-reception__entete .ch-bandeau__sous').textContent).toBe('pose le mercredi 23 déc. · équipe : à renseigner')
    expect(document.querySelector('.ch-reception__droite img')).toBeNull()
    cleanup()

    // ACHT1507 — ni date ni équipe servies : les deux disent « à renseigner ». ACHT1509 — note dictée sans
    // texte : elle reste écoutable ; réserve sans photo ni note : aucun emplacement vide, le bouton dit « Ajouter une photo ».
    const vide = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    preparer({ inst: chantier({ peut_remplir: true, entete: { client: 'Villa Chraibi', ville: 'Rabat', resume_materiel: null } }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...vide, date_pose: null, date_pose_fin: null, equipe_nom: null, reserves: [
      { ...servie, id: 801, photo: null, memo: { ...servie.memo, transcription: '' }, retrait: null },
      { ...servie, id: 802, description: 'Joint à reprendre', photo: null, memo: null, retrait: null },
      { ...servie, id: 803, photo: null, memo: { ...servie.memo, url: null, audio_reserve: true, transcription: 'Retenue de [montant réservé au bureau]' }, retrait: null },
    ] } })
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-reception__entete .ch-bandeau__sous').textContent).toBe('pose : à renseigner · équipe : à renseigner')
    const [sansTexte, nue, reservee] = document.querySelectorAll('.ch-reception__reserve')
    expect(sansTexte.querySelector('audio')).toHaveAttribute('src', servie.memo.url)
    expect(sansTexte.querySelector('.ch-reception__memo')).toBeNull()
    // Son que ce compte n’entend pas (montant dicté, ou Admin Ventes) : la phrase, jamais un lecteur mort.
    expect(reservee.querySelector('audio')).toBeNull()
    expect(within(reservee).getByText('Enregistrement réservé au bureau')).toBeInTheDocument()
    expect(within(sansTexte).queryByText('Enregistrement réservé au bureau')).toBeNull()
    expect(nue.querySelector('audio')).toBeNull()
    expect(nue.querySelector('.ch-reception__memo')).toBeNull()
    expect(nue.querySelector('img')).toBeNull()
    expect(within(nue).getByRole('button', { name: 'Ajouter une photo à la réserve : Joint à reprendre' }).textContent).toBe('Ajouter une photo')
  })

  it('ACHT1507 · route de la réception refusée : l\'en-tête dit que la date et l\'équipe ne sont pas disponibles', async () => {
    preparer({ inst: chantier({ entete: { client: 'Villa Chraibi', ville: 'Rabat', resume_materiel: '14 panneaux · 8,1 kWc' } }) })
    monter()
    await screen.findByRole('button', { name: 'Faire signer la réception' })
    expect(document.querySelector('.ch-reception__entete .ch-bandeau__sous').textContent).toBe('14 panneaux · 8,1 kWc · pose et équipe : non disponibles')
  })

  it('ACHT1528 · retirer une réserve saisie par erreur : offert si le serveur le permet, confirmation et motif court, rangée à part ensuite', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const [servie, retiree] = reponseContrat('installations', 'chantier_reception').data.reserves
    const enVigueur = { ...retiree, retrait: null }
    preparer()
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [servie, enVigueur] } })
    const { unmount } = monter()
    await gesteDansModifier(enVigueur, 'Retirer')
    const boite = await screen.findByRole('alertdialog', { name: 'Retirer cette réserve ?' })
    expect(boite.textContent).toMatch(/rien n'est effacé/)
    // Motif vide : refus dit en clair, avec le champ ; rien ne part.
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la réserve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Écrivez un motif court dans ce champ avant de retirer la réserve.')
    expect(installationsApi.retirerReserveChantier).not.toHaveBeenCalled()
    const retour = reponseContrat('installations', 'chantier_reserve_retirer')
    installationsApi.retirerReserveChantier.mockResolvedValue(retour)
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [servie, retour.data] } })
    fireEvent.change(screen.getByLabelText(/Motif du retrait/), { target: { value: '  Saisie en double ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la réserve' }))
    await vi.waitFor(() => expect(installationsApi.retirerReserveChantier).toHaveBeenCalledWith(101, enVigueur.id, 'Saisie en double'))
    // Retirée : elle ne compte plus, et reste lisible dans l'historique avec qui, quand, pourquoi.
    const historique = await screen.findByRole('button', { name: '1 retirée' })
    expect(document.querySelector('.ch-reception__compte-reserves').textContent).toBe('1 réserve notée')
    expect(screen.queryByText(enVigueur.description)).toBeNull()
    fireEvent.click(historique)
    const ligne = screen.getByText(enVigueur.description).closest('li')
    expect(ligne.textContent).toMatch(/Retirée le 23 déc\. par Nadia Berrada · motif : Saisie en double/)
    expect(ligne.querySelector('button')).toBeNull()
    unmount()

    // Le serveur dit non (Technicien, ou PV signé hors Directeur) ou ne répond pas : aucun geste de retrait.
    preparer()
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [servie], peut_retirer_reserve: false } })
    const second = monter({ role: 'user', role_nom: 'Technicien', permissions: ['installation_voir'] })
    await screen.findByText(servie.description)
    expect(screen.queryByRole('button', { name: /Retirer/ })).toBeNull()
    second.unmount()
    preparer()
    installationsApi.getReservesChantier.mockResolvedValue({ data: [servie] })
    monter()
    await screen.findByText(servie.description)
    expect(screen.queryByRole('button', { name: /Retirer/ })).toBeNull()
  })

  it('ACHT1509 · bouton « Photo » : la pièce est envoyée au chantier puis rattachée à la réserve (existante ou qu\'on ajoute)', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const attendue = reponseContrat('installations', 'chantier_reserve_photo')
    const sansPhoto = { ...attendue.data, photo: null }
    const corps = reponseContrat('installations', 'chantier_reserve_photo', 'corps').data
    preparer()
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [sansPhoto] } })
    recordsApi.uploadAttachment.mockResolvedValue({ data: { id: corps.photo } })
    installationsApi.joindrePhotoReserveChantier.mockResolvedValue(attendue)
    const { unmount } = monter()
    const fichier = new File(['x'], 'goulotte.jpg', { type: 'image/jpeg' })
    fireEvent.click(await screen.findByRole('button', { name: `Ajouter une photo à la réserve : ${sansPhoto.description}` }))
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [attendue.data] } })
    fireEvent.change(screen.getByLabelText('Photo de la réserve'), { target: { files: [fichier] } })
    await vi.waitFor(() => expect(recordsApi.uploadAttachment).toHaveBeenCalledWith('installations.installation', 101, fichier))
    await vi.waitFor(() => expect(installationsApi.joindrePhotoReserveChantier).toHaveBeenCalledWith(101, sansPhoto.id, corps.photo))
    expect(await screen.findByRole('img', { name: `Photo de la réserve : ${sansPhoto.description}` })).toHaveAttribute('src', attendue.data.photo.url)

    // Photo choisie AVANT « Ajouter » : elle part avec la réserve créée.
    vi.clearAllMocks()
    recordsApi.uploadAttachment.mockResolvedValue({ data: { id: 77 } })
    installationsApi.ajouterReserveChantier.mockResolvedValue({ data: { ...sansPhoto, id: 40, description: 'Cache du coffret' } })
    installationsApi.joindrePhotoReserveChantier.mockResolvedValue(attendue)
    fireEvent.click(screen.getByRole('button', { name: 'Photo' }))
    fireEvent.change(screen.getByLabelText('Photo de la réserve'), { target: { files: [fichier] } })
    expect(await screen.findByRole('button', { name: 'Photo prête' })).toHaveAttribute('aria-pressed', 'true')
    expect(recordsApi.uploadAttachment).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Ajouter une réserve'), { target: { value: 'Cache du coffret' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    await vi.waitFor(() => expect(installationsApi.joindrePhotoReserveChantier).toHaveBeenCalledWith(101, 40, 77))
    unmount()

    // Qui ne remplit pas les cases du chantier (peut_remplir faux) : aucun bouton Photo.
    preparer({ inst: chantier({ peut_remplir: false }) })
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [sansPhoto] } })
    monter()
    await screen.findByText(sansPhoto.description)
    expect(screen.queryByRole('button', { name: /Photo|photo/ })).toBeNull()
  })

  it('P410-04 — « Lever » absent quand le serveur dit qu\'il le refusera à ce compte', async () => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const ouverte = { ...recu.reserves?.[0], id: 91, description: 'Goulotte fendue', statut: 'ouverte', retrait: null }
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [ouverte], peut_lever_reserve: false } })
    monter()
    expect(await screen.findByText('Goulotte fendue')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lever' })).toBeNull()
  })

  it.each([[false, 0], [true, 1], [undefined, 1]])('P411-02 — peut_ajouter_reserve %s : le champ et « Ajouter » suivent le serveur', async (droit, nombre) => {
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const ouverte = { ...reponseContrat('installations', 'chantier_reception').data.reserves[0], id: 92, description: 'Goulotte fendue' }
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [ouverte], peut_ajouter_reserve: droit } })
    monter()
    // La liste se lit toujours, avec ou sans le droit d'ajouter.
    expect(await screen.findByText('Goulotte fendue')).toBeInTheDocument()
    expect(screen.queryAllByLabelText('Ajouter une réserve')).toHaveLength(nombre)
    expect(screen.queryAllByRole('button', { name: 'Ajouter' })).toHaveLength(nombre)
  })

  it.each([[false, 0], [true, 1], [undefined, 1]])('ecritures.joindre %s : la photo d’une réserve suit le serveur', async (droit, nombre) => {
    preparer({ inst: chantier({ peut_remplir: true, ...(droit === undefined ? {} : { ecritures: { joindre: droit } }) }) })
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const ouverte = { ...reponseContrat('installations', 'chantier_reception').data.reserves[0], id: 92, description: 'Goulotte fendue', photo: null }
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [ouverte], peut_ajouter_reserve: true } })
    monter()
    expect(await screen.findByText('Goulotte fendue')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Ajouter une photo à la réserve : Goulotte fendue' })).toHaveLength(nombre)
    expect(screen.queryAllByRole('button', { name: 'Photo' })).toHaveLength(nombre)
  })

  it.each([[false, 0], [true, 1], [undefined, 1]])('ecritures.pack_remise %s : « Générer le pack de remise » suit le serveur, les pièces restent lisibles', async (droit, nombre) => {
    preparer({ inst: chantier(droit === undefined ? {} : { ecritures: { pack_remise: droit } }) })
    installationsApi.getPackRemise.mockResolvedValue({ data: { reference: null, complet: false, persiste: false, pieces: [
      { type: 'as_built', libelle: 'Dossier as-built / schéma unifilaire', reference: null, present: true, obligatoire: true, detail: '' },
    ] } })
    monter()
    expect(await screen.findByText("Schéma de l'installation")).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Générer le pack de remise' })).toHaveLength(nombre)
  })
  it('D-CHL5-43 · réserve levée : le message au client s’ouvre en un toucher, ou le motif se dit', async () => {
    preparer()
    const reception = reponseContrat('installations', 'chantier_reception').data
    const levee = reception.reserves.find((r) => r.id === 16)
    const avant = { ...reception, reserves: [{ ...levee, statut: 'ouverte', levee_le: null }], messages_client: { motif: null, reserves_levees: [] } }
    installationsApi.getChantierReception.mockResolvedValue({ data: avant })
    installationsApi.leverReserveChantier.mockImplementation(async () => {
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, reserves: [levee] } })
      return { data: levee }
    })
    monter()
    const bouton = await screen.findByRole('button', { name: 'Lever' })
    expect(screen.queryByRole('link', { name: /Prévenir le client/ })).toBeNull()
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Lever la réserve' }))
    expect(await screen.findByText('Réserve levée.')).toBeInTheDocument()
    expect((await screen.findAllByRole('link', { name: 'Prévenir le client par WhatsApp' })).at(-1))
      .toHaveAttribute('href', reception.messages_client.reserves_levees[0].wa_url)
    cleanup()
    const motif = 'Aucun numéro de contact sur la fiche'
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, reserves: [levee], messages_client: { motif, reserves_levees: [] } } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: '1 levée' }))
    expect(await screen.findByText(`Pas de message au client : ${motif}`)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Prévenir le client/ })).toBeNull()
  })
  it('D-CHL5-44 · réception signée : « votre dossier est prêt » en un toucher, ou ce qui manque se dit', async () => {
    preparer({ dos: dossierAvecPv({ statut: 'signe' }) })
    const reception = reponseContrat('installations', 'chantier_reception').data
    const nom = 'Dire au client que son dossier est prêt'
    installationsApi.getChantierReception.mockResolvedValue({ data: reception })
    monter()
    await screen.findByText('Réception signée')
    expect(screen.getByRole('link', { name: nom })).toHaveAttribute('href', reception.messages_client.dossier.wa_url)
    cleanup()
    const motif = 'il manque au dossier : Garanties matériel & production'
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, messages_client: { ...reception.messages_client, dossier: { wa_url: null, motif } } } })
    monter()
    expect(await screen.findByText(`Pas de message au client : ${motif}`)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
    cleanup()
    // Pour qui n'écrit pas au client (`messages_client` null) : ni lien ni phrase.
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, messages_client: null } })
    monter()
    await screen.findByText('Réception signée')
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
    expect(screen.queryByText(/Pas de message au client/)).toBeNull()
  })
  it.each([["Créer l'accès du client", []], ["Créer maintenant l'accès du client", [PIECE_ACCES_ABSENT]]])(
    'D-CHL5-46 · « %s » : un seul bouton, le résultat dit ; accès existant ou droit absent, pas de bouton', async (nom, pieces) => {
      preparer()
      installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: pieces.length > 0, pieces } })
      const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
      const { data: cree } = reponseContrat('installations', 'chantier_acces_client')
      const servir = (acces_client) => installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, acces_client } })
      const boutons = () => screen.queryAllByRole('button', { name: /^Créer/ })
      const carte = () => document.querySelector('.ch-reception__identifiants')
      servir(recu.acces_client)
      monter()
      await waitFor(() => expect(boutons().map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([nom]))
      // La carte de la maquette porte le geste : rien d'autre ne le répète dessous.
      if (pieces.length) expect(carte()).toHaveTextContent("Identifiants de l'applicationà créer avec le clientCréer maintenant")
      else expect(carte()).toBeNull()
      // Refusé (client sans e-mail) : la phrase du serveur, et le bouton reste.
      installationsApi.creerAccesClient.mockRejectedValueOnce({ response: { status: 409, data: { detail: "Ajoutez l'e-mail du client." } } })
      fireEvent.click(boutons()[0])
      expect(await screen.findByText("Ajoutez l'e-mail du client.")).toBeInTheDocument()
      await waitFor(() => expect(boutons()[0]).toBeEnabled())
      installationsApi.creerAccesClient.mockImplementation(async () => { servir(cree.acces_client); return { data: cree } })
      fireEvent.click(boutons()[0])
      expect(await screen.findByText(cree.detail)).toBeInTheDocument()
      expect(installationsApi.creerAccesClient).toHaveBeenLastCalledWith(101)
      await waitFor(() => expect([boutons(), carte()]).toEqual([[], null]))
      cleanup()
      for (const [etat, phrase] of [
        ['actif', 'Le client a déjà un accès à son espace.'],
        ['absent', pieces.length ? 'à créer avec le client par un administrateur' : /un administrateur peut le créer/],
        ['retire', /il se rouvre dans « Portail client »/],
      ]) {
        servir({ etat, peut_creer: false })
        monter()
        expect(await screen.findByText(phrase)).toBeInTheDocument()
        expect(boutons()).toEqual([])
        expect(carte() !== null).toBe(etat === 'absent' && pieces.length > 0)
        cleanup()
      }
    })
  it('ce que reçoit le client : les deux phrases de la maquette, tues quand aucun message ne peut lui partir', async () => {
    const dos = dossierAvecPv(PV_EMIS)
    const recu = reponseContrat('installations', 'chantier_reception').data
    const lire = async (argent, motif = null) => {
      preparer({ dos, argent: reponseContrat('installations', 'chantier_argent', argent) })
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [], messages_client: { motif, reserves_levees: [], dossier: null } } })
      monter()
      const reserves = await screen.findByText(/^Une réserve n'empêche pas de signer\./)
      try { return [reserves.textContent, document.querySelector('.ch-reception__apres').textContent.replace(/\s+/g, ' ')] } finally { cleanup() }
    }
    expect(await lire('exemple_deux_paiements')).toEqual([
      "Une réserve n'empêche pas de signer. Le client est prévenu quand elle est levée.",
      'Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent, le solde de 24 300 DH est à facturer.'])
    // La prochaine facture n'est pas tout ce qui reste : on ne l'appelle pas « le solde ».
    expect((await lire('exemple'))[1]).toBe('Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent. Reste à régler sur la vente : 43 400 DH · à facturer : 40 % à la livraison du matériel.')
    const [reserves, apres] = await lire('exemple_deux_paiements', 'Aucun numéro de contact sur la fiche')
    expect(reserves).toBe("Une réserve n'empêche pas de signer.")
    expect(apres).not.toMatch(/WhatsApp|garanties démarrent/)
  })
})

/* « Modifier » une réserve que le serveur garde : le vrai `installationsApi`, le vrai intercepteur de `api/axios.js`
   et le vrai dialogue commun ; seul le transport est simulé (409 marqué pour le Directeur, 200 avec l'en-tête). */
describe('Réception — réserve gardée par le serveur, chaîne réelle du passe-outre', () => {
  const EQUIPE = { user: { id: 1 }, role: 'responsable', role_nom: 'Responsable', permissions: ['installation_gerer'] }
  const DIRECTEUR = { ...EQUIPE, role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir', 'installation_gerer'] }
  const PV_SIGNE = {
    corps: { verrouillee: 'Le PV de réception est signé : seul le Directeur peut encore modifier une réserve.' },
    effet: "Le PV de réception signé garde l'ancien texte : la liste du chantier dira autre chose que le PV tant qu'il n'est pas refait signer.",
  }
  const avant = { ...reponseContrat('installations', 'chantier_reserve_modifier').data, description: 'Rayure sur le cadre',
    bloquante: false, date_echeance: null, responsable: '' }
  let ecritures
  let adapterAvant
  beforeAll(polyfillResizeObserver)
  beforeEach(() => { vi.clearAllMocks(); ecritures = []; adapterAvant = api.defaults.adapter })
  afterEach(() => { cleanup(); api.defaults.adapter = adapterAvant })

  // `signeAvant` / `signeApres` : ce que la réception sert avant et après la première écriture.
  const ouvrir = async (compte, refus, signeAvant, signeApres = signeAvant, annule = false) => {
    const directeur = compte === DIRECTEUR
    let servie = avant
    api.defaults.adapter = async (config) => {
      const corps = JSON.parse(config.data)
      const marque = config.headers.get(ENTETE_PASSE_OUTRE) ?? null
      ecritures.push({ corps, marque })
      const passe = directeur && marque
      const data = passe ? { ...avant, ...corps } : { ...refus.corps, ...(directeur ? { passe_outre: 'directeur', passe_outre_effet: refus.effet } : null) }
      const response = { status: passe ? 200 : 409, data, headers: {}, config, statusText: '' }
      if (!passe) throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
      servie = data
      return response
    }
    const reel = (await vi.importActual('../../../api/installationsApi')).default
    installationsApi.modifierReserveChantier.mockImplementation(reel.modifierReserveChantier)
    preparer({ inst: chantier({ peut_remplir: true, annule }) })
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    installationsApi.getChantierReception.mockImplementation(async () => ({ data: {
      ...recu, pv_signe: ecritures.length ? signeApres : signeAvant, reserves: [servie] } }))
    monter(compte)
    await screen.findByText(avant.description)
  }
  const bouton = () => screen.queryByRole('button', { name: `Modifier la réserve : ${avant.description}` })
  const corriger = async (texte, { bloquante = false } = {}) => {
    fireEvent.click(bouton())
    fireEvent.change(await screen.findByLabelText('Texte de la réserve'), { target: { value: texte } })
    if (bloquante) fireEvent.click(screen.getByRole('checkbox', { name: /Bloquante/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  }
  const dialogue = () => screen.findByRole('alertdialog', { name: /Passer outre/ })

  it.each([['Directeur', DIRECTEUR, true], ['Responsable', EQUIPE, false]])(
    'procès-verbal signé, compte %s : « Modifier » offert au Directeur seul', async (_, compte, offert) => {
      await ouvrir(compte, PV_SIGNE, true)
      expect(bouton() !== null).toBe(offert)
      cleanup()
      await ouvrir(compte, PV_SIGNE, false)
      expect(bouton()).not.toBeNull()
    })

  it.each([['Directeur', DIRECTEUR, true], ['Responsable', EQUIPE, false]])(
    'chantier annulé, compte %s : « Modifier » offert au Directeur seul', async (_, compte, offert) => {
      await ouvrir(compte, PV_SIGNE, false, false, true)
      expect(bouton() !== null).toBe(offert)
    })

  it("procès-verbal signé entre-temps, équipe : la phrase du serveur, l'ancien texte revient, le texte tapé reste lisible", async () => {
    await ouvrir(EQUIPE, PV_SIGNE, false, true)
    await corriger('Rayure au panneau 4')
    expect(await screen.findByText(PV_SIGNE.corps.verrouillee)).toHaveAttribute('role', 'alert')
    expect(screen.getByText(avant.description)).toBeInTheDocument()
    expect(screen.getByText('Votre texte n\'est pas enregistré : « Rayure au panneau 4 ».')).toBeInTheDocument()
    expect(screen.queryByText('Réserve modifiée.')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull() // jamais de passe-outre pour l'équipe
    await waitFor(() => expect(bouton()).toBeNull())
    expect(document.body.textContent).not.toMatch(/verrouillee/)
    expect(ecritures).toHaveLength(1)
  })

  it('procès-verbal signé, Directeur : « Annuler » ne laisse aucun refus et garde le texte tapé ; « Passer outre » enregistre', async () => {
    await ouvrir(DIRECTEUR, PV_SIGNE, true)
    await corriger('Rayure au panneau 4')
    expect(await dialogue()).toHaveTextContent(PV_SIGNE.effet)
    expect(document.body.textContent).not.toMatch(/verrouillee/)
    fireEvent.click(within(await dialogue()).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(bouton()).not.toBeNull())
    await waitFor(() => expect(bouton()).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.body.textContent).not.toMatch(/n'est pas enregistré|Réserve modifiée/)
    expect(ecritures).toEqual([{ corps: { description: 'Rayure au panneau 4', bloquante: false }, marque: null }])

    // Rouvrir : le texte tapé est encore là, « Enregistrer » le renvoie tel quel.
    fireEvent.click(bouton())
    expect(await screen.findByLabelText('Texte de la réserve')).toHaveValue('Rayure au panneau 4')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    fireEvent.click(within(await dialogue()).getByRole('button', { name: 'Passer outre' }))
    await waitFor(() => expect(ecritures).toHaveLength(3))
    expect(ecritures.at(-1)).toMatchObject({ corps: { description: 'Rayure au panneau 4' }, marque: 'directeur' })
    expect(await screen.findByText('Réserve modifiée.')).toBeInTheDocument()
    expect(await screen.findByText('Rayure au panneau 4')).toBeInTheDocument()
  })

  const DEFINITIVE = {
    corps: { detail: 'Réception définitive prononcée le 24/12/2026 : ouvrez un ticket SAV.' },
    effet: 'La réserve devient bloquante alors que la réception définitive est prononcée.',
  }

  it('réserve rendue bloquante après la réception définitive, équipe : la phrase du serveur, la réserve reste non bloquante', async () => {
    await ouvrir(EQUIPE, DEFINITIVE, false)
    await corriger(avant.description, { bloquante: true })
    expect(await screen.findByText(DEFINITIVE.corps.detail)).toHaveAttribute('role', 'alert')
    expect(ecritures).toEqual([{ corps: { description: avant.description, bloquante: true }, marque: null }])
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.querySelector('.ch-reception__reserve').textContent).not.toMatch(/bloquante/)
    // Le texte n'a pas changé : l'écran ne dit pas qu'il est perdu.
    expect(screen.queryByText(/Votre texte n'est pas enregistré/)).toBeNull()
  })

  it('réserve rendue bloquante après la réception définitive, Directeur : le dialogue dit la phrase ; « Annuler » ne laisse rien, « Passer outre » enregistre', async () => {
    await ouvrir(DIRECTEUR, DEFINITIVE, false)
    await corriger(avant.description, { bloquante: true })
    expect(await dialogue()).toHaveTextContent(DEFINITIVE.corps.detail)
    expect(await dialogue()).toHaveTextContent(DEFINITIVE.effet)
    fireEvent.click(within(await dialogue()).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(bouton()).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('.ch-reception__reserve').textContent).not.toMatch(/bloquante/)

    fireEvent.click(bouton())
    expect(await screen.findByRole('checkbox', { name: /Bloquante/ })).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    fireEvent.click(within(await dialogue()).getByRole('button', { name: 'Passer outre' }))
    await waitFor(() => expect(ecritures.at(-1)).toMatchObject({ corps: { bloquante: true }, marque: 'directeur' }))
    expect(await screen.findByText('Réserve modifiée.')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.ch-reception__reserve').textContent).toMatch(/Ouverte · bloquante/))
  })
})

/* La pièce qui manque au dossier se fournit là où l'écran la nomme : dépôt du dossier as-built, lien vers le
   dossier 82-21. Les droits sont ceux SERVIS par la réception (`pieces_a_fournir`). */
describe('Réception — fournir la pièce qui manque', () => {
  const depot = reponseContrat('installations', 'chantier_dossier_as_built').data
  const reception = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
  const PIECE = { ...depot.piece, reference: null, present: false }
  const LOI = { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: 'À déposer', present: false, obligatoire: true }
  const BOUTON = 'Déposer le dossier as-built'

  const servir = (droits = {}, pieces = [PIECE, LOI]) => {
    installationsApi.getChantierReception.mockResolvedValue({
      data: { ...reception, pieces_a_fournir: { ...reception.pieces_a_fournir, ...droits } } })
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces } })
  }
  const servirPuisMonter = (...reponse) => { servir(...reponse); return monter() }
  const choisir = (fichier) => fireEvent.change(screen.getByLabelText('Fichier du dossier as-built'), { target: { files: [fichier] } })

  beforeAll(polyfillResizeObserver)
  beforeEach(() => { vi.clearAllMocks(); file.etat = { online: true, pending: 0, pendingPhotos: 0 }; preparer(); installationsApi.deposerAsBuilt.mockResolvedValue({ data: depot }) })
  afterEach(cleanup)

  it('dépose le fichier avec son type, dit la phrase du serveur et relit la liste', async () => {
    servirPuisMonter()
    expect(await screen.findByRole('button', { name: BOUTON })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Type de document as-built'), { target: { value: 'plan_chaines' } })
    servir({}, [depot.piece, LOI])
    const lectures = installationsApi.getPackRemise.mock.calls.length
    const fichier = new File(['%PDF-1.4'], 'schema.pdf', { type: 'application/pdf' })
    choisir(fichier)
    expect(await screen.findByText(depot.detail)).toBeInTheDocument()
    expect(installationsApi.deposerAsBuilt).toHaveBeenCalledWith(101, 'plan_chaines', fichier)
    await waitFor(() => expect(screen.queryByRole('button', { name: BOUTON })).toBeNull())
    expect(installationsApi.getPackRemise.mock.calls.length).toBeGreaterThan(lectures)
  })

  it('la pièce présente se redépose par la même route, pour qui en a le droit', async () => {
    const NOUVELLE = 'Déposer une nouvelle version'
    servirPuisMonter({}, [depot.piece, LOI])
    expect(await screen.findByRole('button', { name: NOUVELLE })).toBeEnabled()
    expect(screen.queryByRole('button', { name: BOUTON })).toBeNull()
    const fichier = new File(['%PDF-1.4'], 'schema-v2.pdf', { type: 'application/pdf' })
    choisir(fichier)
    expect(await screen.findByText(depot.detail)).toBeInTheDocument()
    expect(installationsApi.deposerAsBuilt).toHaveBeenCalledWith(101, 'schema_unifilaire', fichier)
    expect(screen.getByRole('button', { name: NOUVELLE })).toBeEnabled()
    cleanup()
    servirPuisMonter({ peut_deposer_as_built: false }, [depot.piece, LOI])
    await screen.findByText("Schéma de l'installation")
    expect(screen.queryByRole('button', { name: NOUVELLE })).toBeNull()
  })

  it('un refus du serveur se lit, le bouton reste', async () => {
    const detail = 'Fichier trop volumineux (max 10 Mo).'
    installationsApi.deposerAsBuilt.mockRejectedValue({ response: { status: 400, data: { detail } } })
    servirPuisMonter()
    await screen.findByRole('button', { name: BOUTON })
    choisir(new File(['x'], 'schema.png', { type: 'image/png' }))
    expect(await screen.findByText(detail)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: BOUTON })).toBeEnabled()
  })

  it('sans le droit servi, ni bouton ni lien ; la condition du site professionnel se dit', async () => {
    servirPuisMonter({ peut_deposer_as_built: false, peut_completer_8221: false })
    await screen.findByText("Schéma de l'installation")
    expect(screen.queryByRole('button', { name: BOUTON })).toBeNull()
    expect(screen.queryByRole('link', { name: /82-21/ })).toBeNull()
    cleanup()
    const condition_as_built = 'Site professionnel : le document compte après la pose.'
    servirPuisMonter({ condition_as_built })
    expect(await screen.findByText(condition_as_built)).toBeInTheDocument()
  })

  it.each([
    [12, 'Ouvrir le dossier réglementaire loi 82-21', '/ventes/dossiers-reglementaires?dossier=12'],
    [null, 'Renseigner le dossier loi 82-21 sur la fiche du chantier', '/chantiers?id=101&onglet=apercu'],
  ])('82-21 manquant, dossier lié %s : le lien mène là où il se remplit', async (dossier_8221, nom, href) => {
    servirPuisMonter({ dossier_8221 })
    expect(await screen.findByRole('link', { name: nom })).toHaveAttribute('href', href)
    cleanup()
    servirPuisMonter({ dossier_8221 }, [PIECE, { ...LOI, present: true }])
    await screen.findByRole('button', { name: BOUTON })
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
  })

  // D-CHL5-97 — la pièce ne compte qu'à partir de « Déposé » : l'écran dit quoi faire.
  it('82-21 en constitution avec sa référence : la ligne manque et dit « dossier à déposer »', async () => {
    servirPuisMonter({ dossier_8221: 12 }, [{ ...LOI, reference: 'REF-2026-1', detail: 'dossier à déposer' }])
    const ligne = (await screen.findByText('dossier à déposer')).closest('li')
    expect(ligne).toHaveTextContent('manque')
    expect(ligne).not.toHaveTextContent('REF-2026-1')
    expect(screen.getByRole('link', { name: 'Ouvrir le dossier réglementaire loi 82-21' })).toBeInTheDocument()
  })

  it('le corps envoyé est celui du contrat', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: depot })
    const fichier = new File(['x'], 'schema.png', { type: 'image/png' })
    const vraie = (await vi.importActual('../../../api/installationsApi')).default
    await vraie.deposerAsBuilt(101, 'schema_unifilaire', fichier)
    const [url, corps] = post.mock.calls[0]
    expect(url).toBe('/installations/chantiers/101/dossier-as-built/')
    expect([...corps.keys()]).toEqual(['type_doc', 'file'])
    expect(corps.get('type_doc')).toBe('schema_unifilaire')
    post.mockRestore()
  })
})
