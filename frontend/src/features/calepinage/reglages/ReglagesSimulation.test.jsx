import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { exempleContrat, reponseContrat, documentContrat } from '../../../test/fixtures/contractSamples'
import { espions } from '../../../test/fixtures/calepinageApiMock'
import albedoSurfaces from './albedoSurfaces.json'
import { erreurTable } from './tablesReglages'
import { referenceLisible } from './profilDepart'
import process from 'node:process'

/* ============================================================================
   CALX69 / ACAL133 — LES RÉGLAGES DE SIMULATION ET D'ÉLECTRIQUE, SAISISSABLES,
   TYPÉS PAR LE REGISTRE SERVI.
   ----------------------------------------------------------------------------
   Ce que ce test tient :
     * les lignes viennent EXCLUSIVEMENT du `registre` servi par le GET
       (contrat `parametres_calepinage.json`) : aucune copie locale, aucun
       repli — sans registre servi, un état d'erreur explicite ;
     * le type de chaque clé commande son champ (enum, booléen, bornes) ;
     * UN SEUL PUT `{simulation, electrique_societe}` ; un aller-retour sans
       geste renvoie les sections telles que servies ;
     * une clé entamée sans source est REFUSÉE avant tout envoi réseau, le
       champ fautif pointé et le bandeau le nomme (règle fondateur 08/09) ;
     * le refus 400 du serveur (nommé DANS sa section) atterrit SOUS la clé ;
     * une clé jamais entamée est OMISE de l'envoi — aucune valeur par défaut ;
     * « Tout recalculer » appelle l'endpoint (page après page) et dit « N calepinages mis en file ».
   ========================================================================== */

const REGLAGES = exempleContrat('calepinage', 'parametres_calepinage')
const REGLAGES_VIDES = exempleContrat('calepinage', 'parametres_calepinage', 'exemple_vide')
const REGISTRE = REGLAGES.registre

// ACAL345 — la doublure partagée de `calepinageApi.parametres` et de la permission.
const mocks = espions
vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock')).apiParametres({ recalculer: true }))
vi.mock('../../../hooks/useHasPermission', async () => (await import('../../../test/fixtures/calepinageApiMock')).permissionMock())

const module_ = await import('./ReglagesSimulation')
const ReglagesSimulation = module_.default

const rendre = () => render(<ReglagesSimulation />)

const champValeur = (cle) => screen.getByTestId(`calx69-valeur-${cle}`).querySelector('input, select')
const champSource = (cle) => screen.getByTestId(`calx69-source-${cle}`).querySelector('select')
const champReference = (cle) => screen.getByTestId(`calx69-reference-${cle}`).querySelector('input')

beforeEach(() => {
  vi.clearAllMocks()
  mocks.hasPermission.mockReturnValue(true)
})
afterEach(() => { cleanup() })

describe('ACAL133 — les lignes viennent EXCLUSIVEMENT du registre servi', () => {
  it('lignes = registre servi, aucune copie locale', async () => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    // Une clé que le registre SERVI porte et qu'aucune table locale ne
    // connaît, et une clé du registre d'avant retirée du servi.
    servi.data.registre.simulation.push({
      cle: 'cle_servie_seulement', libelle: 'Clé servie seulement', unite: '', reference: 'servie',
      type: 'nombre',
    })
    servi.data.registre.simulation = servi.data.registre.simulation
      .filter((ligne) => ligne.cle !== 'attenuation_horizon')
    mocks.getParametres.mockResolvedValue(servi)
    rendre()

    for (const section of ['simulation', 'electrique_societe']) {
      for (const { cle } of servi.data.registre[section]) {
        expect(await screen.findByTestId(`calx69-ligne-${cle}`)).toBeInTheDocument()
      }
    }
    expect(screen.getByTestId('calx69-ligne-cle_servie_seulement')).toBeInTheDocument()
    expect(screen.queryByTestId('calx69-ligne-attenuation_horizon')).toBeNull()
    // La copie locale n'existe plus.
    expect(module_.REGISTRE_SIMULATION).toBeUndefined()
    expect(module_.REGISTRE_ELECTRIQUE_SOCIETE).toBeUndefined()
  })

  it('registre absent de la réponse : état d’erreur explicite, aucune ligne de repli', async () => {
    const sansRegistre = reponseContrat('calepinage', 'parametres_calepinage')
    delete sansRegistre.data.registre
    mocks.getParametres.mockResolvedValue(sansRegistre)
    rendre()

    expect(await screen.findByTestId('calx69-erreur-chargement'))
      .toHaveTextContent('Registre des réglages indisponible')
    expect(screen.queryByTestId('calx69-ligne-mode_meteo')).toBeNull()
  })

  it('affiche le libellé et la référence servis', async () => {
    const contratServi = reponseContrat('calepinage', 'parametres_calepinage')
    const ligneModeMeteo = contratServi.data.registre.simulation
      .find((ligne) => ligne.cle === 'mode_meteo')
    ligneModeMeteo.libelle = 'Mode météo (servi par le GET, jamais la table locale)'
    ligneModeMeteo.reference = 'référence servie par le GET, jamais celle codée en local'
    mocks.getParametres.mockResolvedValue(contratServi)
    rendre()

    const ligne = await screen.findByTestId('calx69-ligne-mode_meteo')
    expect(ligne).toHaveTextContent('Mode météo (servi par le GET, jamais la table locale)')
    expect(screen.getByTestId('calx69-aide-mode_meteo')).toHaveTextContent(
      'référence servie par le GET, jamais celle codée en local',
    )
  })

  it('remplit les champs depuis le contrat committé, jamais depuis le repère doctrinal', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    expect(champValeur('mode_meteo').value).toBe(REGLAGES.simulation.mode_meteo.valeur)
    expect(champSource('mode_meteo').value).toBe(REGLAGES.simulation.mode_meteo.source)
    expect(champReference('mode_meteo').value).toBe(REGLAGES.simulation.mode_meteo.reference)
    expect(champValeur('cos_phi_par_defaut').value).toBe(
      String(REGLAGES.electrique_societe.cos_phi_par_defaut.valeur),
    )
    expect(champValeur('fenetre_annees').value).toBe('')
    expect(screen.getByTestId('calx69-aide-fenetre_annees')).toHaveTextContent('PVGIS')
    expect(champValeur('fenetre_annees').value).not.toContain('PVGIS')
  })

  it('champs typés : liste fermée pour un enum, oui/non pour un booléen, bornes du registre', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    const enumServi = REGISTRE.simulation.find((r) => r.cle === 'mode_meteo')
    const select = champValeur('mode_meteo')
    expect(select.tagName).toBe('SELECT')
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.value).filter(Boolean)
    expect(options).toEqual(enumServi.valeurs)

    expect(champValeur('attenuation_horizon').tagName).toBe('SELECT')
    expect(screen.getByTestId('acal133-type-sigma_modele_pct'))
      .toHaveTextContent('Pourcentage entre 0 et 100')
    // Aucune borne HTML : ce que l'on tape n'est jamais « sauté ».
    expect(champValeur('sigma_modele_pct')).not.toHaveAttribute('min')
    expect(champValeur('sigma_modele_pct')).not.toHaveAttribute('max')
  })

  it('dit qu’un poste saisi sur un calepinage prime sur le réglage société', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    expect(await screen.findByTestId('acal133-priorite'))
      .toHaveTextContent('prime sur ce réglage')
  })
})

describe('T4-X3-018 — une saisie non enregistrée ne se perd pas sans avertissement', () => {
  const quitter = () => {
    const evenement = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(evenement)
    return evenement.defaultPrevented
  }

  it('quitter après une saisie demande confirmation ; enregistrée ou rétablie, non', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')
    expect(quitter()).toBe(false)

    fireEvent.change(champValeur('cos_phi_par_defaut'), { target: { value: '0.9' } })
    expect(quitter()).toBe(true)
    // Revenir à la valeur servie : plus rien à perdre.
    fireEvent.change(champValeur('cos_phi_par_defaut'), { target: { value: '' } })
    expect(quitter()).toBe(false)

    fireEvent.change(champValeur('cos_phi_par_defaut'), { target: { value: '1' } })
    fireEvent.change(champSource('cos_phi_par_defaut'), { target: { value: 'societe' } })
    expect(quitter()).toBe(true)
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(quitter()).toBe(false))
  })
})

describe('ACAL133 — un seul PUT pour les deux sections', () => {
  it('un seul PUT {simulation, electrique_societe}', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.change(champValeur('mode_meteo'), { target: { value: 'pluriannuel' } })
    fireEvent.change(champSource('mode_meteo'), { target: { value: 'societe' } })
    fireEvent.change(champValeur('cos_phi_par_defaut'), { target: { value: '1' } })
    fireEvent.change(champSource('cos_phi_par_defaut'), { target: { value: 'societe' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0]).toEqual({
      simulation: { mode_meteo: { valeur: 'pluriannuel', source: 'societe', reference: '' } },
      electrique_societe: { cos_phi_par_defaut: { valeur: 1, source: 'societe', reference: '' } },
    })
  })

  it('une section vide n’invente rien : un seul PUT de deux sections vides', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres).toHaveBeenCalledWith({ simulation: {}, electrique_societe: {} })
    expect(screen.queryByTestId('acal947-erreurs-bouton')).not.toBeInTheDocument()
  })

  it('aller-retour sans geste : les sections renvoyées sont celles servies, à l’octet', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0]).toEqual({
      simulation: REGLAGES.simulation,
      electrique_societe: REGLAGES.electrique_societe,
    })

    // Deuxième enregistrement, toujours sans toucher : identique.
    await screen.findByTestId('calx69-message')
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(2))
    expect(mocks.putParametres.mock.calls[1][0]).toEqual(mocks.putParametres.mock.calls[0][0])
  })

  it('un texte qui ressemble à un nombre n’en devient pas un sans geste', async () => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    servi.data.simulation = {
      mode_meteo: { valeur: '60', source: 'texte', reference: 'valeur texte' },
    }
    mocks.getParametres.mockResolvedValue(servi)
    mocks.putParametres.mockResolvedValue({ data: servi.data })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.valeur).toBe('60')
  })

  it('ACAL2170 — referenceLisible sur les libellés du registre serveur : phrase correcte, majuscule gardée, rien d’orphelin', () => {
    expect(referenceLisible('Décision fondateur 21/09/2026 — aucun verdict sans tolérance saisie'))
      .toBe('Décision 21/09/2026 — aucun verdict sans tolérance saisie')
    expect(referenceLisible('Décision fondateur 21/09/2026 — plafond de simulation module par module à 5 000 modules, mesuré par CALX389'))
      .toBe('Décision 21/09/2026 — plafond de simulation module par module à 5 000 modules')
    expect(referenceLisible('UTE C 15-712-1 §11.2 ; PVsyst — Ohmic losses (valeur de départ supposée, D-ACAL-82)'))
      .toBe('UTE C 15-712-1 §11.2 ; PVsyst — Ohmic losses (valeur de départ supposée)')
    expect(referenceLisible('Décision fondateur 21/09/2026 — la structure sort du bordereau électrique'))
      .toBe('Décision 21/09/2026 — la structure sort du bordereau électrique')
  })

  describe('ACAL2170 — la référence d’un réglage se lit sans « fondateur » ni numéro de décision', () => {
    const BRUTE = 'Profil de départ — valeur de départ supposée, acceptée par le fondateur le 23/11/2026 (D-ACAL-82)'
    const servirAvec = (reference) => {
      const servi = reponseContrat('calepinage', 'parametres_calepinage')
      servi.data.registre.simulation.find((l) => l.cle === 'mode_meteo').reference = reference
      servi.data.simulation = { mode_meteo: { valeur: '60', source: 'texte', reference } }
      mocks.getParametres.mockResolvedValue(servi)
      mocks.putParametres.mockResolvedValue({ data: servi.data })
    }

    it('la ligne d’aide et le champ « Référence » montrent la version lisible', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      expect(screen.getByTestId('calx69-aide-mode_meteo').textContent).not.toMatch(/fondateur|D-ACAL/i)
      expect(champReference('mode_meteo').value).not.toMatch(/fondateur|D-ACAL/i)
      expect(champReference('mode_meteo').value).toContain('retenue le 23/11/2026')
    })

    it('sans toucher au champ, l’enregistrement renvoie la référence d’ORIGINE, au caractère près', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      fireEvent.click(screen.getByTestId('calx69-enregistrer'))
      await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
      expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.reference).toBe(BRUTE)
    })

    it('taper puis effacer renvoie l’origine au caractère près', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      const lisible = champReference('mode_meteo').value
      fireEvent.change(champReference('mode_meteo'), { target: { value: `${lisible}x` } })
      fireEvent.change(champReference('mode_meteo'), { target: { value: lisible } })
      fireEvent.click(screen.getByTestId('calx69-enregistrer'))
      await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
      expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.reference).toBe(BRUTE)
    })

    it('champ vidé = chaîne vide, geste voulu', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      fireEvent.change(champReference('mode_meteo'), { target: { value: '' } })
      fireEvent.click(screen.getByTestId('calx69-enregistrer'))
      await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
      expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.reference).toBe('')
    })

    it('texte réellement modifié = le texte tapé', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      const lisible = champReference('mode_meteo').value
      fireEvent.change(champReference('mode_meteo'), { target: { value: `${lisible} bis` } })
      fireEvent.click(screen.getByTestId('calx69-enregistrer'))
      await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
      expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.reference).toBe(`${lisible} bis`)
    })

    it('dès que l’utilisateur tape, c’est son texte qui est montré et envoyé', async () => {
      servirAvec(BRUTE)
      rendre()
      await screen.findByTestId('calx69-ligne-mode_meteo')
      fireEvent.change(champReference('mode_meteo'), { target: { value: 'Ma référence' } })
      expect(champReference('mode_meteo').value).toBe('Ma référence')
      fireEvent.click(screen.getByTestId('calx69-enregistrer'))
      await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
      expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.reference).toBe('Ma référence')
    })
  })
})

describe('ACAL133 — Tout recalculer', () => {
  it('Tout recalculer appelle l’endpoint et dit « N calepinages mis en file », sans promettre l’issue', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.recalculer.mockResolvedValue({ data: { soumis: 3, jobs: [], reste: 0, suivant: null } })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('acal133-tout-recalculer'))

    // Lot 40 : chaque pose re-simulée avec SON matériel ; le résultat se met à jour quand son calcul
    // finit — jamais « relancées » ni « restent à jour » (un calcul en échec garde l'ancien résultat).
    const message = await screen.findByTestId('calx69-message')
    expect(message).toHaveTextContent('3 calepinages mis en file : chaque pose est re-simulée avec son propre matériel')
    expect(message).toHaveTextContent('se met à jour quand son calcul finit')
    expect(message).toHaveTextContent('Un calcul en échec laisse le résultat d’avant')
    expect(message).not.toHaveTextContent('relancées')
    expect(message).not.toHaveTextContent('restent à jour')
    expect(mocks.recalculer).toHaveBeenCalledTimes(1)
    expect(mocks.recalculer.mock.calls[0][0]).toBeUndefined()
  })

  it('au-delà de 200 : la suite est demandée seule au curseur `suivant`, et la phrase dit la somme', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.recalculer
      .mockResolvedValueOnce({ data: { soumis: 200, jobs: [], hors_portee: 0, reste: 5, suivant: 4242 } })
      .mockResolvedValueOnce({ data: { soumis: 5, jobs: [], hors_portee: 0, reste: 0, suivant: null } })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('acal133-tout-recalculer'))

    const message = await screen.findByTestId('calx69-message')
    expect(message).toHaveTextContent('205 calepinages mis en file')
    expect(message).not.toHaveTextContent('relancez « Tout recalculer »')
    expect(message).not.toHaveTextContent('l’étaient déjà')
    expect(mocks.recalculer).toHaveBeenCalledTimes(2)
    expect(mocks.recalculer.mock.calls[1][0]).toEqual({ apres: 4242 })
  })

  it('second clic (rejeu 8) : la phrase dit combien sont mis en file et combien l’étaient déjà', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.recalculer
      .mockResolvedValueOnce({ data: { soumis: 2, deja_en_file: 198, jobs: [], hors_portee: 0, reste: 5, suivant: 4242 } })
      .mockResolvedValueOnce({ data: { soumis: 0, deja_en_file: 5, jobs: [], hors_portee: 0, reste: 0, suivant: null } })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.click(screen.getByTestId('acal133-tout-recalculer'))

    const message = await screen.findByTestId('calx69-message')
    expect(message).toHaveTextContent('2 calepinages mis en file')
    expect(message).toHaveTextContent('203 l’étaient déjà (calcul en attente ou en cours, non remis en file)')
  })

  it('sans le droit de gérer : le bouton n’est pas proposé', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    expect(screen.queryByTestId('acal133-tout-recalculer')).toBeNull()
  })
})

describe('CALX69 — une clé entamée sans source est refusée AVANT tout envoi', () => {
  it('pointe le champ fautif, le bandeau le nomme, et n’appelle jamais le serveur', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    rendre()
    await screen.findByTestId('calx69-ligne-fenetre_annees')

    fireEvent.change(champValeur('fenetre_annees'), { target: { value: '10' } })
    // ACAL1736 : la frappe préremplit « Saisie » ; la source est ici RETIRÉE à la main.
    fireEvent.change(champSource('fenetre_annees'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    const erreur = await screen.findByTestId('calx69-erreur-fenetre_annees')
    expect(erreur).toHaveTextContent('choisissez la Source de la valeur')
    // lot 22 — les mots de l'écran (liste « Source »), jamais les valeurs internes ni « provenance « source » ».
    expect(erreur).toHaveTextContent('Réglage société, Mesure, Saisie, Texte cité')
    expect(erreur.textContent).not.toMatch(/societe|«\s*source\s*»/)
    expect(screen.getByTestId('acal947-erreurs-bouton')).toHaveTextContent('années météo')
    expect(screen.getByTestId('acal947-erreurs-bouton').querySelector('a[href="#calx69-fenetre_annees"]'))
      .toBeTruthy()
    expect(mocks.putParametres).not.toHaveBeenCalled()
  })
})

describe('ACAL1736 — la source vaut « Saisie » par défaut, et les tables se lisent en lignes', () => {
  beforeEach(() => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
  })

  it('une valeur tapée préremplit « Saisie » (modifiable) ; vidée, la ligne redevient non entamée et omise', async () => {
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')
    expect(champSource('mode_meteo').value).toBe('') // jamais entamée : rien de prérempli
    fireEvent.change(champValeur('mode_meteo'), { target: { value: 'pluriannuel' } })
    expect(champSource('mode_meteo').value).toBe('saisie')
    fireEvent.change(champSource('mode_meteo'), { target: { value: 'societe' } })
    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: '3' } })
    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: '' } })
    expect(champSource('sigma_modele_pct').value).toBe('')
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const { simulation } = mocks.putParametres.mock.calls[0][0]
    expect(simulation.mode_meteo).toEqual({ valeur: 'pluriannuel', source: 'societe', reference: '' })
    expect(simulation).not.toHaveProperty('sigma_modele_pct')
  })

  it('« arrêts » et « Uc / Uv » : des lignes lisibles, jamais « Table structurée (JSON) » ; la source préremplie part avec', async () => {
    rendre()
    await screen.findByTestId('calx69-ligne-indisponibilite_fenetres')
    for (const cle of ['indisponibilite_fenetres', 'thermique_par_pose']) {
      expect(screen.getByTestId(`acal133-type-${cle}`)).not.toHaveTextContent('JSON')
      expect(screen.getByTestId(`calx69-table-${cle}`).textContent).not.toMatch(/[{}"]/)
    }
    fireEvent.click(screen.getByTestId('calx69-table-indisponibilite_fenetres-ajouter'))
    fireEvent.change(screen.getByTestId('calx69-indisponibilite_fenetres-0-debut'), { target: { value: '2026-01-05' } })
    fireEvent.change(screen.getByTestId('calx69-indisponibilite_fenetres-0-fin'), { target: { value: '2026-01-07' } })
    expect(champSource('indisponibilite_fenetres').value).toBe('saisie')
    expect(screen.getByTestId('calx69-table-indisponibilite_fenetres').textContent).not.toMatch(/[{}"]/)
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.indisponibilite_fenetres).toEqual({
      valeur: [{ debut: '2026-01-05', fin: '2026-01-07' }], source: 'saisie', reference: '',
    })
  })
})

describe('CALX69 — le refus 400 du serveur atterrit SOUS la bonne clé', () => {
  it('une clé valide envoyée, refusée par le serveur, porte son message', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockRejectedValueOnce({
      response: { data: { mode_meteo: ['« Mode météo » : provenance « ailleurs » inconnue.'] } },
    })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.change(champValeur('mode_meteo'), { target: { value: 'pluriannuel' } })
    fireEvent.change(champSource('mode_meteo'), { target: { value: 'societe' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    expect(await screen.findByTestId('calx69-erreur-mode_meteo')).toHaveTextContent('inconnue')
    expect(mocks.putParametres).toHaveBeenCalledTimes(1)
  })

  it('lot 22 — l’enveloppe `error` du 400 n’entre pas dans le bandeau « à corriger » (ni code, ni identifiant de requête)', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockRejectedValueOnce({ response: { status: 400, data: {
      simulation: { sigma_modele_pct: ['Un nombre est attendu.'] },
      error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: '8c1f0c52-0a6e-4d2f-9a53-0f3c2f7f7e11' },
    } } })
    rendre()
    await screen.findByTestId('calx69-ligne-sigma_modele_pct')
    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: '2,5' } })
    fireEvent.change(champSource('sigma_modele_pct'), { target: { value: 'saisie' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    const bandeau = await screen.findByTestId('acal947-erreurs-bouton')
    expect(within(bandeau).getByTestId('acal947-erreur-sigma_modele_pct')).toHaveTextContent('Un nombre est attendu.')
    expect(bandeau.querySelectorAll('li')).toHaveLength(1)
    expect(bandeau.textContent).not.toMatch(/request_id|8c1f0c52|validation_error/)
  })

  it('lot 22 — un 400 qui ne porte que l’enveloppe `error` : la phrase de repli, aucun identifiant', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockRejectedValueOnce({ response: { status: 400, data: {
      error: { code: 'validation_error', message: 'Requête invalide.', fields: {}, request_id: '8c1f0c52' },
    } } })
    rendre()
    await screen.findByTestId('calx69-ligne-sigma_modele_pct')
    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: '2,5' } })
    fireEvent.change(champSource('sigma_modele_pct'), { target: { value: 'saisie' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    expect(await screen.findByTestId('calx69-erreur-generale'))
      .toHaveTextContent('Le serveur n’a rendu aucun motif : rien n’a été enregistré.')
    expect(screen.queryByTestId('acal947-erreurs-bouton')).toBeNull()
  })

  it('400 nommé affiché sur la ligne (contrat `exemple_refus_type`, nommé DANS sa section)', async () => {
    const refus = exempleContrat('calepinage', 'parametres_calepinage', 'exemple_refus_type')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockRejectedValueOnce({ response: { data: refus } })
    rendre()
    await screen.findByTestId('calx69-ligne-sigma_modele_pct')

    // « 2,5 » est envoyé TEL QUEL : le serveur normalise et refuse en nommant.
    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: '2,5' } })
    fireEvent.change(champSource('sigma_modele_pct'), { target: { value: 'saisie' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    const ligne = await screen.findByTestId('calx69-ligne-sigma_modele_pct')
    expect(within(ligne).getByTestId('calx69-erreur-sigma_modele_pct'))
      .toHaveTextContent(refus.simulation.sigma_modele_pct)
    expect(mocks.putParametres.mock.calls[0][0].simulation.sigma_modele_pct.valeur).toBe('2,5')
  })
})

describe('CALX69 — lecture seule sans le droit de gérer', () => {
  it('affiche « Lecture seule », désactive la saisie, et ne propose pas d’enregistrer', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    expect(screen.getByTestId('calx69-lecture-seule')).toBeInTheDocument()
    expect(champValeur('mode_meteo')).toBeDisabled()
    expect(screen.queryByTestId('calx69-enregistrer')).not.toBeInTheDocument()
  })
})

describe('T4-X3-019 — les tables se saisissent en champs lisibles, pas en JSON brut', () => {
  const servirTable = (simulation) => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide')
    servi.data.simulation = simulation
    mocks.getParametres.mockResolvedValue(servi)
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
  }

  it('LID : une ligne par technologie, la frappe écrit la MÊME forme JSON que l’API attend', async () => {
    servirTable({})
    rendre()
    await screen.findByTestId('calx69-ligne-lid_par_techno')
    const table = screen.getByTestId('calx69-table-lid_par_techno')
    expect(table).toHaveTextContent('Cellules PERC')
    expect(table).toHaveTextContent('Cellules TOPCon')
    expect(table.textContent).not.toMatch(/[{}"]/)
    const pct = screen.getByTestId('calx69-lid_par_techno-perc-pct')
    expect(pct).toHaveAttribute('step', 'any')
    expect(pct).not.toHaveAttribute('min')
    fireEvent.change(pct, { target: { value: '1.5' } })
    fireEvent.change(screen.getByTestId('calx69-lid_par_techno-perc-source'), { target: { value: 'Fiche fabricant' } })
    fireEvent.change(champSource('lid_par_techno'), { target: { value: 'texte' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.lid_par_techno).toEqual({
      valeur: { perc: { pct: 1.5, source: 'Fiche fabricant' } }, source: 'texte', reference: '',
    })
  })

  it('Uc/Uv : la source se choisit dans la liste (« Texte cité »), sans mot brut, et le stockage reste le code', async () => {
    const servie = { dos_isole: { source: 'texte', uc_w_m2k: 15 }, pose_libre: { source: 'texte', uc_w_m2k: 29 } }
    servirTable({ thermique_par_pose: { valeur: servie, source: 'texte', reference: '' } })
    rendre()
    await screen.findByTestId('calx69-ligne-thermique_par_pose')
    const source = screen.getByTestId('calx69-thermique_par_pose-dos_isole-source')
    expect(source.tagName).toBe('SELECT')
    expect(source).toHaveValue('texte')
    expect(source).toHaveDisplayValue('Texte cité')
    fireEvent.change(source, { target: { value: 'mesure' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.thermique_par_pose.valeur.dos_isole.source).toBe('mesure')
  })

  it('une table servie se lit en champs remplis ; un aller-retour sans geste renvoie la valeur servie', async () => {
    const servie = { dos_isole: { source: 'texte', uc_w_m2k: 15 }, pose_libre: { source: 'texte', uc_w_m2k: 29, uv_w_m3sk: 0 } }
    servirTable({ thermique_par_pose: { valeur: servie, source: 'texte', reference: '' } })
    rendre()
    await screen.findByTestId('calx69-ligne-thermique_par_pose')
    expect(screen.getByTestId('calx69-thermique_par_pose-dos_isole-uc_w_m2k')).toHaveValue(15)
    expect(screen.getByTestId('calx69-thermique_par_pose-pose_libre-uc_w_m2k')).toHaveValue(29)
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.thermique_par_pose.valeur).toEqual(servie)
  })

  it('fenêtres d’arrêt : ajouter une ligne écrit une liste [{debut, fin, motif}]', async () => {
    servirTable({})
    rendre()
    await screen.findByTestId('calx69-ligne-indisponibilite_fenetres')
    fireEvent.click(screen.getByTestId('calx69-table-indisponibilite_fenetres-ajouter'))
    fireEvent.change(screen.getByTestId('calx69-indisponibilite_fenetres-0-debut'), { target: { value: '2026-01-05' } })
    fireEvent.change(screen.getByTestId('calx69-indisponibilite_fenetres-0-fin'), { target: { value: '2026-01-07' } })
    fireEvent.change(screen.getByTestId('calx69-indisponibilite_fenetres-0-motif'), { target: { value: 'Maintenance' } })
    fireEvent.change(champSource('indisponibilite_fenetres'), { target: { value: 'saisie' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.indisponibilite_fenetres.valeur)
      .toEqual([{ debut: '2026-01-05', fin: '2026-01-07', motif: 'Maintenance' }])
  })

  it('une valeur illisible dans la forme attendue reste sur l’éditeur JSON', async () => {
    servirTable({ lid_par_techno: { valeur: [1, 2], source: 'texte', reference: '' } })
    rendre()
    await screen.findByTestId('calx69-ligne-correspondances_nomenclature')
    expect(screen.queryByTestId('calx69-table-lid_par_techno')).toBeNull()
    expect(champValeur('lid_par_techno')).toHaveValue('[1,2]')
  })

  it('correspondances de nomenclature : une ligne par correspondance, forme servie renvoyée à l’identique sans geste', async () => {
    const servie = { rails: 12, coffret_dc: 'REF-7' }
    const servi = reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide')
    servi.data.electrique_societe = { correspondances_nomenclature: { valeur: servie, source: 'texte', reference: '' } }
    mocks.getParametres.mockResolvedValue(servi)
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
    rendre()
    await screen.findByTestId('calx69-ligne-correspondances_nomenclature')
    expect(screen.getByTestId('calx69-table-correspondances_nomenclature')).toBeInTheDocument()
    expect(screen.getByTestId('calx69-correspondances_nomenclature-0-cle')).toHaveValue('rails')
    expect(screen.getByTestId('calx69-correspondances_nomenclature-0-valeur')).toHaveValue('12')
    expect(screen.getByTestId('calx69-correspondances_nomenclature-1-valeur')).toHaveValue('REF-7')
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const envoye = mocks.putParametres.mock.calls[0][0].electrique_societe.correspondances_nomenclature.valeur
    expect(envoye).toEqual(servie)
    expect(JSON.stringify(envoye)).toBe(JSON.stringify(servie))
    expect(typeof envoye.rails).toBe('number')
  })

  it('correspondances : ajouter une ligne laissée à moitié est refusé sous le champ, complétée elle part', async () => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide')
    servi.data.electrique_societe = {}
    mocks.getParametres.mockResolvedValue(servi)
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
    rendre()
    await screen.findByTestId('calx69-ligne-correspondances_nomenclature')
    fireEvent.click(screen.getByTestId('calx69-table-correspondances_nomenclature-ajouter'))
    fireEvent.change(screen.getByTestId('calx69-correspondances_nomenclature-0-cle'), { target: { value: 'rails' } })
    fireEvent.change(champSource('correspondances_nomenclature'), { target: { value: 'texte' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    expect(await screen.findByTestId('calx69-erreur-correspondances_nomenclature')).toHaveTextContent('à moitié remplie')
    expect(mocks.putParametres).not.toHaveBeenCalled()
    fireEvent.change(screen.getByTestId('calx69-correspondances_nomenclature-0-valeur'), { target: { value: '45' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].electrique_societe.correspondances_nomenclature.valeur).toEqual({ rails: 45 })
  })

  it('chaque table convertie monte son ancre #calx69-<clé> (liens « Renseigner »), focalisable, sans doublon d’id', async () => {
    servirTable({})
    rendre()
    await screen.findByTestId('calx69-ligne-lid_par_techno')
    for (const cle of ['lid_par_techno', 'thermique_par_pose', 'indisponibilite_fenetres', 'regle_bom_structure', 'consigne_dc_plan_cablage', 'correspondances_nomenclature']) {
      const ancres = document.querySelectorAll(`[id="calx69-${cle}"]`)
      expect(ancres.length, cle).toBe(1)
      expect(ancres[0], cle).toHaveAttribute('tabindex', '-1')
    }
  })

  it('lecture seule : tous les champs de table sont désactivés', async () => {
    mocks.hasPermission.mockReturnValue(false)
    servirTable({ lid_par_techno: { valeur: { perc: { pct: 1.5, source: 'texte' } }, source: 'texte', reference: '' } })
    rendre()
    await screen.findByTestId('calx69-ligne-lid_par_techno')
    expect(screen.getByTestId('calx69-lid_par_techno-perc-pct')).toBeDisabled()
    expect(screen.getByTestId('calx69-lid_par_techno-perc-pct')).toHaveValue(1.5)
    expect(screen.getByTestId('calx69-regle_bom_structure-rails_par_module')).toBeDisabled()
  })
})

describe('D-ACAL-104 — « gérer » sans « approuver » : les réglages de la société se lisent seulement', () => {
  it('une phrase, saisie désactivée, aucun bouton d’enregistrement ni de réinitialisation', async () => {
    mocks.hasPermission.mockImplementation((code) => code === 'calepinage_gerer')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    expect(screen.getByTestId('cal-reglages-lecture-seule')).toHaveTextContent(
      'Ces réglages de la société se lisent ici : seules les personnes qui peuvent approuver un calepinage peuvent les changer.')
    expect(champValeur('mode_meteo')).toBeDisabled()
    expect(screen.queryByTestId('calx69-enregistrer')).not.toBeInTheDocument()
  })

  it('D-ACAL-61 — le Commercial (gérer sans approuver) lit pertes et météo, sans « Tout recalculer », et la phrase dit pourquoi', async () => {
    mocks.hasPermission.mockImplementation((code) => code === 'calepinage_gerer' || code === 'calepinage_voir')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    // Les valeurs servies se lisent, en lecture seule (aucun champ saisissable d'une clé de pertes ou de météo).
    expect(champValeur('mode_meteo')).toBeDisabled()
    expect(champValeur('mode_meteo')).toHaveValue(REGLAGES.simulation.mode_meteo.valeur)
    expect(champSource('mode_meteo')).toBeDisabled()
    expect(champReference('mode_meteo')).toBeDisabled()
    expect(within(screen.getByTestId('calx69-section-simulation')).getAllByRole('textbox')
      .every((champ) => champ.disabled)).toBe(true)
    // Aucun bouton de la société n'est proposé : ni enregistrer, ni le recalcul en masse.
    expect(screen.queryByTestId('calx69-enregistrer')).toBeNull()
    expect(screen.queryByTestId('acal133-tout-recalculer')).toBeNull()
    expect(screen.queryByRole('button', { name: /Tout recalculer/ })).toBeNull()
    expect(screen.getByTestId('dacal61-recalcul-reserve')).toHaveTextContent(
      'Relancer le calcul de toutes les simulations de la société est réservé aux personnes qui peuvent approuver un calepinage.')
    expect(mocks.recalculer).not.toHaveBeenCalled()
  })

  it('D-ACAL-61 — un responsable (approuver) édite, enregistre et lance « Tout recalculer », sans phrase de refus', async () => {
    mocks.hasPermission.mockImplementation((code) => ['calepinage_voir', 'calepinage_gerer', 'calepinage_approuver'].includes(code))
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.recalculer.mockResolvedValue({ data: { soumis: 1, jobs: [], reste: 0, suivant: null } })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    expect(champValeur('mode_meteo')).toBeEnabled()
    expect(screen.queryByTestId('dacal61-recalcul-reserve')).toBeNull()
    expect(screen.getByTestId('calx69-enregistrer')).toBeEnabled()
    expect(screen.getByTestId('acal133-tout-recalculer')).toBeEnabled()
    fireEvent.click(screen.getByTestId('acal133-tout-recalculer'))
    await waitFor(() => expect(mocks.recalculer).toHaveBeenCalledTimes(1))
  })

  it('sans « gérer » ni « approuver » : ni enregistrer, ni tout recalculer', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')
    expect(screen.queryByTestId('calx69-enregistrer')).toBeNull()
    expect(screen.queryByTestId('acal133-tout-recalculer')).toBeNull()
  })

  it('un approbateur ne voit pas la phrase et enregistre', async () => {
    mocks.hasPermission.mockImplementation((code) => code === 'calepinage_approuver')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')
    expect(screen.queryByTestId('cal-reglages-lecture-seule')).toBeNull()
    expect(screen.getByTestId('calx69-enregistrer')).toBeInTheDocument()
  })
})

describe('ACAL132 — le PUT fusionne : une clé stockée puis vidée part à `null`', () => {
  it('envoie `null` pour la clé vidée et garde les autres clés servies', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.change(champValeur('mode_meteo'), { target: { value: '' } })
    fireEvent.change(champSource('mode_meteo'), { target: { value: '' } })
    fireEvent.change(champReference('mode_meteo'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalled())
    const envoi = mocks.putParametres.mock.calls[0][0].simulation
    expect(envoi.mode_meteo).toBeNull()
    expect(envoi.resolution_minutes).toEqual(REGLAGES.simulation.resolution_minutes)
    expect('fenetre_annees' in envoi).toBe(false)
  })
})

describe('ACAL289 — cartes « Historique » et « Rapport d’étude » (fin de page)', () => {
  it('la carte Historique envoie presets.versions_conservees et la carte Rapport documents.rapport_etude.sections', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    const historique = await screen.findByTestId('acal289-historique')
    const champ = within(historique).getByLabelText('Versions conservées')
    expect(champ).toHaveValue(String(REGLAGES.presets.versions_conservees))
    // Rien de changé : rien n'est envoyé.
    expect(screen.getByTestId('acal289-enregistrer-historique')).toBeDisabled()
    fireEvent.change(champ, { target: { value: '5' } })
    fireEvent.click(screen.getByTestId('acal289-enregistrer-historique'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0]).toEqual({ presets: { versions_conservees: 5 } })

    fireEvent.click(screen.getByTestId('acal289-section-pertes'))
    fireEvent.click(screen.getByTestId('acal289-enregistrer-rapport'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(2))
    expect(mocks.putParametres.mock.calls[1][0]).toEqual({
      documents: { rapport_etude: { sections: ['synthese', 'production'], langue: null } },
    })
  })

  it('vider le champ remet la purge à OFF (null)', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
    rendre()
    const champ = within(await screen.findByTestId('acal289-historique')).getByLabelText('Versions conservées')
    fireEvent.change(champ, { target: { value: '' } })
    fireEvent.click(screen.getByTestId('acal289-enregistrer-historique'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0]).toEqual({ presets: { versions_conservees: null } })
  })

  it('ENF15 — le catalogue servi, DÉRIVÉ de rapport_etude.json, s’affiche section par section', async () => {
    // Le serveur (`views/parametres.py::_catalogue_rapport`) sert `catalogue_rapport`
    // = `{code, titre, obligatoire}` de CHAQUE section du contrat
    // `apps/calepinage/contract_samples/rapport_etude.json` (CALX292), dans son
    // ordre : la carte doit les montrer toutes, obligatoires verrouillées, et
    // renvoyer les codes dans l'ordre du contrat.
    const sections = exempleContrat('calepinage', 'rapport_etude').sections
    const catalogue = sections.map(({ code, titre, obligatoire }) => ({ code, titre, obligatoire: Boolean(obligatoire) }))
    mocks.getParametres.mockResolvedValue({ data: {
      ...REGLAGES, documents: { rapport_etude: null, catalogue_rapport: catalogue } } })
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    const carte = await screen.findByTestId('acal289-rapport')
    sections.forEach(({ code, titre, obligatoire }) => {
      const caseSection = screen.getByTestId(`acal289-section-${code}`)
      expect(caseSection).toBeChecked()
      if (obligatoire) expect(caseSection).toBeDisabled()
      else expect(caseSection).toBeEnabled()
      expect(carte).toHaveTextContent(titre)
    })
    const facultative = sections.find((s) => !s.obligatoire)
    fireEvent.click(screen.getByTestId(`acal289-section-${facultative.code}`))
    fireEvent.click(screen.getByTestId('acal289-enregistrer-rapport'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0]).toEqual({ documents: { rapport_etude: {
      sections: sections.map((s) => s.code).filter((c) => c !== facultative.code), langue: null } } })
  })

  it('une section obligatoire n’est pas décochable', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    const obligatoire = await screen.findByTestId('acal289-section-synthese')
    expect(obligatoire).toBeChecked()
    expect(obligatoire).toBeDisabled()
  })

  it('un 400 est affiché mot pour mot', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockRejectedValue({ response: { status: 400, data: {
      presets: 'versions_conservees : un entier supérieur à 0 est attendu.' } } })
    rendre()
    const champ = within(await screen.findByTestId('acal289-historique')).getByLabelText('Versions conservées')
    fireEvent.change(champ, { target: { value: '7' } })
    fireEvent.click(screen.getByTestId('acal289-enregistrer-historique'))
    expect(await screen.findByTestId('acal289-erreur-historique'))
      .toHaveTextContent('versions_conservees : un entier supérieur à 0 est attendu.')
  })
})

/* ACAL405 — « Démarrage rapide » : les valeurs publiées du profil de départ
   (contrat `calepinage_profil_depart.json`, ACAL403), jamais écrites par l'écran. */
describe('ACAL405 — Démarrage rapide', () => {
  const PROFIL = exempleContrat('calepinage', 'calepinage_profil_depart')
  const APPLICATION = documentContrat('calepinage', 'calepinage_profil_depart').exemple_application
  const CLE = PROFIL.valeurs[0].cle

  const servirReglages = (simulation) => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    servi.data.simulation = simulation
    mocks.getParametres.mockResolvedValue(servi)
    return servi
  }

  const profilA = (etat) => ({ ...PROFIL, valeurs: [{ ...PROFIL.valeurs[0], etat }] })

  // La page entière (66 lignes de registre, ~1650 nœuds jsdom) se monte dans le rendu qui suit la lecture des réglages :
  // sous charge, ce montage seul dépasse la fenêtre d'une requête `findBy`. On attend d'abord la carte montée, puis on
  // interroge son contenu dans une fenêtre à elle — aucun délai allongé, aucune minuterie.
  const rendrePage = async () => {
    rendre()
    await screen.findByTestId('acal405-demarrage')
  }

  // ACAL1737 — `/calepinage/reglages#site` : le défilement vers l'ancre attend que Démarrage rapide (au-dessus) ait fini
  // de charger son profil, sinon il grandit après le défilement et repousse la section hors écran.
  it('ACAL1737 — l’ancre #site ne défile qu’APRÈS la lecture du profil de départ', async () => {
    const defile = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = defile
    window.location.hash = '#site'
    try {
      let livrer
      mocks.profilDepart.mockReturnValueOnce(new Promise((ok) => { livrer = ok }))
      servirReglages({})
      await rendrePage()
      await screen.findAllByTestId('acal405-ligne-en-lecture')
      await new Promise((r) => { setTimeout(r, 350) })
      expect(defile).not.toHaveBeenCalled()
      livrer({ data: PROFIL })
      await screen.findByTestId(`acal405-etat-${CLE}`)
      await waitFor(() => expect(defile).toHaveBeenCalled())
    } finally {
      Element.prototype.scrollIntoView = avant
      window.location.hash = ''
    }
  })

  // L62A-G3-03 — « Tout saisir à la main » et « Saisir » mènent à `#calx69-section-simulation`, une section plus haute que
  // l'écran : centrée, elle s'ouvrait 3 200 px sous son titre. Plus haute que la fenêtre ⇒ alignée sur son début.
  it('L62A-G3-03 — l’ancre d’une section plus haute que l’écran amène à son DÉBUT, un champ court reste centré', async () => {
    const defile = vi.fn()
    const avant = Element.prototype.scrollIntoView
    const mesure = Element.prototype.getBoundingClientRect
    Element.prototype.scrollIntoView = defile
    Element.prototype.getBoundingClientRect = function rect() {
      const haut = this.id === 'calx69-section-simulation' ? 6400 : 40
      return { top: 0, left: 0, right: 600, bottom: haut, width: 600, height: haut, x: 0, y: 0 }
    }
    window.location.hash = '#calx69-section-simulation'
    try {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL })
      servirReglages({})
      await rendrePage()
      await screen.findByTestId(`acal405-etat-${CLE}`)
      await waitFor(() => expect(defile).toHaveBeenCalled())
      expect(defile.mock.contexts[0].id).toBe('calx69-section-simulation')
      expect(defile).toHaveBeenLastCalledWith({ block: 'start' })
    } finally {
      Element.prototype.scrollIntoView = avant
      Element.prototype.getBoundingClientRect = mesure
      window.location.hash = ''
    }
    const { amenerDansLaVue } = await import('../atelier/ouvrirChamp')
    const champ = { getBoundingClientRect: () => ({ height: 40 }), scrollIntoView: vi.fn() }
    amenerDansLaVue(champ)
    expect(champ.scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
  })

  it('l’état affiché est celui que le serveur sert, ligne par ligne', async () => {
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    servirReglages({})
    await rendrePage()
    expect(await screen.findByTestId(`acal405-etat-${CLE}`)).toHaveTextContent('Vide')
    expect(screen.getByTestId(`acal405-valeur-${CLE}`)).toHaveTextContent(PROFIL.valeurs[0].url)
    expect(screen.getByTestId('acal405-sans-source')).toHaveTextContent(PROFIL.sans_source[0].motif.replace('(D-CALX 7, ', '('))
    for (const [etat, libelle] of [['posee_par_profil', 'Posée par le profil (retirable)'],
      ['deja_saisie', 'Déjà renseigné par vous']]) {
      cleanup()
      mocks.profilDepart.mockResolvedValue({ data: profilA(etat) })
      servirReglages({})
      await rendrePage()
      expect(await screen.findByTestId(`acal405-etat-${CLE}`)).toHaveTextContent(libelle)
    }
  })

  it('une réponse de lecture SANS `data` ne laisse pas le squelette : phrase claire et « Réessayer »', async () => {
    mocks.profilDepart.mockResolvedValueOnce({})
    servirReglages({})
    await rendrePage()
    expect(await screen.findByTestId('acal405-echec-lecture')).toHaveTextContent('n’ont pas pu être lus')
    expect(screen.queryAllByTestId('acal405-ligne-en-lecture')).toHaveLength(0)
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    fireEvent.click(screen.getByTestId('acal405-reessayer'))
    expect(await screen.findByTestId(`acal405-etat-${CLE}`)).toBeInTheDocument()
  })

  it('sans `etat` servi, une clé saisie se lit « déjà saisie » sur les réglages', async () => {
    mocks.profilDepart.mockResolvedValue({ data: profilA(undefined) })
    servirReglages({ [CLE]: { valeur: 0.07, source: 'texte', reference: 'saisie' } })
    await rendrePage()
    expect(await screen.findByTestId(`acal405-etat-${CLE}`))
      .toHaveTextContent('Déjà renseigné par vous (0,07) — conservé')
  })

  /* Maquette « Démarrage rapide » : des mots de tous les jours, un tableau à cinq colonnes. */
  describe('maquette — tableau Remplir · Réglage · Valeur proposée · Source · État', () => {
    const LIGNE = (cle, valeur, extra = {}) => ({
      ...PROFIL.valeurs[0], cle, valeur, etat: 'a_appliquer', unite: '', ...extra,
    })
    const PROFIL_RICHE = {
      ...PROFIL,
      valeurs: [
        LIGNE('b0_iam', 0.05),
        LIGNE('mismatch_fabricant_pct', 2, { unite: '%' }),
        LIGNE('resolution_minutes', 60, { unite: 'minutes' }),
        LIGNE('modele_iam', 'fresnel'),
        LIGNE('thermique_par_pose', {
          pose_libre: { uc_w_m2k: 29, uv_w_m3sk: 0 }, dos_isole: { uc_w_m2k: 15, uv_w_m3sk: 0 },
        }, { unite: 'W/m²K et W·s/m³K' }),
        { ...LIGNE('albedo_mensuel', 0.2), etat: 'deja_saisie' },
      ],
    }

    it('le tableau : cinq colonnes, un nom français par réglage, sa valeur avec son unité', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      servirReglages({})
      await rendrePage()
      await screen.findByTestId('acal405-valeur-b0_iam')
      const tableau = screen.getByRole('region', { name: 'Réglages proposés' })
      for (const colonne of ['Remplir', 'Réglage', 'Valeur proposée', 'Source', 'État']) {
        expect(within(tableau).getAllByText(colonne).length).toBeGreaterThan(0)
      }
      const ligne = (cle) => screen.getByTestId(`acal405-valeur-${cle}`)
      expect(ligne('b0_iam')).toHaveTextContent('Reflets du verre')
      expect(ligne('b0_iam')).toHaveTextContent('0,05')
      expect(ligne('mismatch_fabricant_pct')).toHaveTextContent('Écarts entre panneaux')
      expect(ligne('mismatch_fabricant_pct')).toHaveTextContent('2 %')
      expect(ligne('resolution_minutes')).toHaveTextContent('60 minutes')
      expect(ligne('modele_iam')).toHaveTextContent('Fresnel')
      expect(ligne('thermique_par_pose')).toHaveTextContent('29 · 15 W/m²K')
      expect(ligne('thermique_par_pose')).toHaveTextContent('Pose libre · dos isolé')
    })

    it('ACAL1968 — « Qualité des panneaux » dit qu’elle lit la tolérance de la fiche du module et que, sans tolérance, le tri usuel 0 % à +3 % est supposé (D-ACAL-98)', async () => {
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL, valeurs: [LIGNE('regle_qualite_module', 'quart_pvsyst')] } })
      servirReglages({})
      await rendrePage()
      const ligne = await screen.findByTestId('acal405-valeur-regle_qualite_module')
      expect(ligne).toHaveTextContent('Qualité des panneaux à la sortie d’usine')
      expect(ligne).toHaveTextContent('Un quart de l’écart, comme PVsyst')
      expect(ligne).toHaveTextContent('tolérance de puissance de la fiche du module')
      expect(ligne).toHaveTextContent('sans tolérance publiée, le tri usuel 0 % à +3 % est supposé')
    })

    it('jamais de JSON ni de clé technique à l’écran', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      servirReglages({})
      await rendrePage()
      await screen.findByTestId('acal405-valeur-b0_iam')
      const carte = screen.getByTestId('acal405-demarrage')
      // Les lignes de valeur ne montrent ni accolade, ni clé du registre.
      for (const v of PROFIL_RICHE.valeurs) {
        const texte = screen.getByTestId(`acal405-valeur-${v.cle}`).textContent
        expect(texte, v.cle).not.toMatch(/[{}[\]"]/)
        expect(texte, v.cle).not.toContain(v.cle)
      }
      expect(carte.textContent).not.toContain('"uc_w_m2k"')
      // Les clés laissées sans valeur sont nommées en français, jamais par leur clé.
      for (const s of PROFIL.sans_source) {
        expect(screen.getByTestId('acal405-sans-source').textContent).not.toContain(s.cle)
      }
    })

    // L62A-G3-04 — les motifs servis (profil_depart.json:247, :287 et la mention « D-CALX 7 ») portaient une clé du registre et
    // des numéros de tâche ou de décision internes. L'écran les retire, sans rien ajouter ; le reste du motif est gardé.
    it('L62A-G3-04 — la liste « sans valeur publiée » ne montre ni clé technique ni numéro de tâche', async () => {
      const motifs = {
        indisponibilite_fenetres: 'PVsyst « Unavailability loss » (lue le 20/11/2026) ne publie aucune fenêtre par défaut : propre à chaque installation. Le forfait de 2 % (`indisponibilite_forfait_pct`) tient la place tant qu\'aucune fenêtre datée n\'est saisie.',
        fenetre_annees: 'Décision fondateur 21/09/2026 (mesurée par CALX389), pas une page publiée : réglage société.',
        mode_meteo: 'Aucune valeur vérifiable lue sur une page citée au 20/11/2026 : laissée sans valeur (D-CALX 7, jamais tapée de mémoire).',
        modele_iam: 'Choix de modèle propre à la société (Erbs ou DISC) : aucun modèle n\'est choisi à sa place, laissé sans valeur (D-CALX 7, ACAL456).',
        sigma_modele_pct: 'Valeur de départ (D-ACAL-82) : repère PVsyst (Soiling loss).',
      }
      const sansSource = Object.entries(motifs).map(([cle, motif]) => ({ cle, section: 'simulation', motif }))
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL_RICHE, sans_source: sansSource } })
      servirReglages({})
      await rendrePage()
      const liste = (await screen.findByTestId('acal405-sans-source')).textContent
      expect(liste).not.toMatch(/`|indisponibilite_forfait_pct|\b(?:ACAL|CALX)\d+|D-(?:ACAL|CALX)/)
      expect(liste).toContain('Le forfait de 2 % tient la place tant qu\'aucune fenêtre datée n\'est saisie.')
      expect(liste).toContain('Décision fondateur 21/09/2026, pas une page publiée : réglage société.')
      expect(liste).toContain('laissée sans valeur (jamais tapée de mémoire).')
      expect(liste).toContain('Choix de modèle propre à la société (Erbs ou DISC) : aucun modèle n\'est choisi à sa place, laissé sans valeur.')
      expect(liste).toContain('Valeur de départ : repère PVsyst (Soiling loss).')
    })

    it('la table LID du profil se lit « 1,5 · 1 · 1 · 1,5 % » avec ses cellules, jamais « Plusieurs valeurs »', async () => {
      const { valeurLisible, precisionValeur } = await import('./profilDepart')
      const lid = { perc: { pct: 1.5 }, topcon: { pct: 1 }, hjt: { pct: 1 }, inconnue: { pct: 1.5 } }
      expect(valeurLisible(lid, '%')).toBe('1,5 · 1 · 1 · 1,5 %')
      expect(precisionValeur(lid)).toBe('Cellules PERC · TOPCon · HJT · autre')
      expect(valeurLisible({ pose_libre: { uc_w_m2k: 29 }, dos_isole: { uc_w_m2k: 15 } }, 'W/m²K')).toBe('29 · 15 W/m²K')
    })

    // Lot 69 (ACAL1311) — la base range les clés d'un réglage stocké à sa façon (JSONB : les plus courtes d'abord) :
    // « déjà renseigné » se lisait « 15 · 29 » sous un « 29 · 15 » proposé. Même ordre que la colonne « Valeur proposée ».
    it('« Déjà renseigné » range ses valeurs dans le même ordre que « Valeur proposée »', async () => {
      const pose = (uc) => ({ uc_w_m2k: uc, uv_w_m3sk: 0 })
      const lid = { perc: { pct: 1.5 }, topcon: { pct: 1 }, hjt: { pct: 1 }, inconnue: { pct: 1.5 } }
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL, valeurs: [
        { ...LIGNE('thermique_par_pose', { pose_libre: pose(29), dos_isole: pose(15) }, { unite: 'W/m²K' }), etat: 'deja_saisie' },
        { ...LIGNE('lid_par_techno', lid, { unite: '%' }), etat: 'deja_saisie' },
      ] } })
      servirReglages({
        thermique_par_pose: { valeur: { dos_isole: pose(15), pose_libre: pose(29) }, source: 'texte', reference: 'saisie' },
        lid_par_techno: { valeur: { hjt: { pct: 1 }, perc: { pct: 1.5 }, topcon: { pct: 1 }, inconnue: { pct: 1.5 } }, source: 'texte', reference: 'saisie' },
      })
      await rendrePage()
      expect(await screen.findByTestId('acal405-etat-thermique_par_pose')).toHaveTextContent('(29 · 15 W/m²K)')
      expect(screen.getByTestId('acal405-etat-lid_par_techno')).toHaveTextContent('(1,5 · 1 · 1 · 1,5 %)')
    })

    it('toute clé « sans source » servie par le contrat a son nom français', async () => {
      const { LIBELLES_SANS_SOURCE, nomSansSource, estSansSource, libelleReglage } = await import('./profilDepart')
      // L'écran des résultats incomplets lit cette même liste (« Remplir » ne remplit pas ces réglages).
      for (const cle of ['indisponibilite_fenetres', 'modele_degradation']) expect(estSansSource(cle), cle).toBe(true)
      // D-ACAL-82 : salissure, LID, indisponibilité forfaitaire et câbles ont une valeur de départ.
      for (const cle of ['salissure_mensuelle_pct', 'lid_par_techno', 'indisponibilite_forfait_pct', 'ohmique_dc_conception_pct', 'ohmique_ac_conception_pct']) {
        expect(estSansSource(cle), cle).toBe(false)
        expect(libelleReglage(cle).nom, cle).not.toBe('Autre réglage')
      }
      for (const v of PROFIL.valeurs) expect(estSansSource(v.cle), v.cle).toBe(false)
      const libellesRegistre = Object.fromEntries(
        Object.values(REGISTRE).flat().map((r) => [r.cle, r.libelle]))
      for (const s of PROFIL.sans_source) {
        expect(nomSansSource(s.cle), s.cle).not.toBe('Autre réglage')
      }
      // Le nom français d'une clé sans source EST le libellé du registre servi (apostrophes typographiques mises à part).
      for (const [cle, nom] of Object.entries(LIBELLES_SANS_SOURCE)) {
        if (libellesRegistre[cle]) {
          expect(nom.replace(/’/g, "'"), cle).toBe(libellesRegistre[cle].replace(/’/g, "'"))
        }
      }
    })

    it('la source : l’éditeur en clair + « ouvrir » vers la MÊME adresse ; la citation complète reste dans la ligne', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL })
      servirReglages({})
      await rendrePage()
      const ligne = await screen.findByTestId(`acal405-valeur-${CLE}`)
      expect(ligne).toHaveTextContent('PVsyst')
      const lien = within(ligne).getByRole('link', { name: /Ouvrir la source/ })
      expect(lien).toHaveAttribute('href', PROFIL.valeurs[0].url)
      expect(lien).toHaveAttribute('target', '_blank')
      // La citation intégrale (anglais, adresse entière) : en infobulle et pour les lecteurs d'écran, plus de
      // ligne dépliable (la rangée garde la hauteur de la maquette).
      expect(ligne.querySelector('details')).toBeNull()
      expect(within(ligne).getByTestId(`acal405-citation-${CLE}`)).toHaveTextContent(PROFIL.valeurs[0].reference)
      expect(ligne.querySelector('[title]')).toHaveAttribute('title', expect.stringContaining(PROFIL.valeurs[0].url))
    })

    it('ACAL2166 — la référence affichée ne porte ni « fondateur » ni numéro de décision ; la valeur servie reste intacte', async () => {
      const supposee = { ...PROFIL.valeurs[0], cle: 'salissure_mensuelle_pct', valeur: 3, unite: '%',
        reference: 'Profil de départ — valeur de départ supposée, acceptée par le fondateur le 23/11/2026 (D-ACAL-82) : salissure de 3 % par an' }
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL, valeurs: [supposee] } })
      servirReglages({})
      await rendrePage()
      const ligne = await screen.findByTestId('acal405-valeur-salissure_mensuelle_pct')
      const citation = within(ligne).getByTestId('acal405-citation-salissure_mensuelle_pct').textContent
      expect(citation).not.toMatch(/fondateur|D-ACAL/i)
      expect(citation).toContain('retenue le 23/11/2026 : salissure de 3 % par an')
      expect(citation).not.toMatch(/ {2}|\(\s*\)/)
      expect(ligne.querySelector('[title]').getAttribute('title')).not.toMatch(/fondateur|D-ACAL/i)
    })

    it('ACAL1826 — la valeur servie au style v2 : texte inchangé, pastille dorée sur une publication, aucune sur une valeur SUPPOSÉE', async () => {
      const publiee = { ...PROFIL.valeurs[0], cle: 'b0_iam', valeur: 0.05, unite: '' }
      const supposee = { ...PROFIL.valeurs[0], cle: 'salissure_mensuelle_pct', valeur: 3, unite: '%',
        reference: 'Profil de départ — valeur de départ supposée, acceptée par le fondateur' }
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL, valeurs: [publiee, supposee] } })
      servirReglages({})
      await rendrePage()
      const pastille = (ligne) => ligne.querySelector('.rounded-full.bg-\\[var\\(--cal-action\\)\\]')
      const lignePubliee = await screen.findByTestId('acal405-valeur-b0_iam')
      expect(lignePubliee).toHaveTextContent('0,05')
      expect(pastille(lignePubliee)).not.toBeNull()
      const ligneSupposee = screen.getByTestId('acal405-valeur-salissure_mensuelle_pct')
      expect(ligneSupposee).toHaveTextContent('3 %')
      expect(pastille(ligneSupposee)).toBeNull()
    })

    // R58 obs. 5 — sur une ligne SUPPOSÉE, la source est longue et « ouvrir » collait à la colonne État : la cellule garde
    // une marge à droite, le libellé peut passer à la ligne, le lien garde sa taille et son écart (rendu réel non vu).
    it('R58 obs.5 — la source d’une valeur SUPPOSÉE : « ouvrir » a sa place, à l’écart de la colonne État', async () => {
      const supposee = { ...PROFIL.valeurs[0], cle: 'salissure_mensuelle_pct', valeur: 3, unite: '%',
        reference: 'Profil de départ — valeur de départ supposée, acceptée par le fondateur' }
      mocks.profilDepart.mockResolvedValue({ data: { ...PROFIL, valeurs: [supposee] } })
      servirReglages({})
      await rendrePage()
      const ligne = await screen.findByTestId('acal405-valeur-salissure_mensuelle_pct', {}, { timeout: 5000 })
      const lien = within(ligne).getByRole('link', { name: /Ouvrir la source/ })
      const groupe = lien.parentElement
      const cellule = groupe.parentElement
      expect(cellule.className).toMatch(/(^| )pr-5( |$)/)
      expect(groupe.className).toMatch(/(^| )flex-wrap( |$)/)
      expect(groupe.className).toMatch(/(^| )gap-x-3( |$)/)
      expect(groupe.firstElementChild.className).toMatch(/(^| )min-w-0( |$)/)
      // Lot 40 (ACAL1311) — libellé court sur une ligne (maquette v2 « PVsyst ouvrir ») ; la référence entière reste citée.
      expect(groupe.firstElementChild).toHaveTextContent(/^Valeur supposée$/)
      expect(within(ligne).getByTestId('acal405-citation-salissure_mensuelle_pct')).toHaveTextContent('valeur de départ supposée')
      expect(lien.className).toMatch(/(^| )flex-none( |$)/)
      // La cellule Source n'est pas la dernière : la colonne État la suit, dans sa propre cellule.
      expect(cellule.nextElementSibling).toBe(within(ligne).getByTestId('acal405-etat-salissure_mensuelle_pct'))
    })

    it('« Remplir les N réglages vides » : N = les lignes vides réellement servies', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      servirReglages({})
      await rendrePage()
      // 6 lignes dont 1 déjà renseignée : 5 vides.
      await waitFor(() => expect(screen.getByTestId('acal405-appliquer')).toHaveTextContent('Remplir les 5 réglages vides'))
      expect(screen.getByRole('link', { name: 'Tout saisir à la main' })).toHaveAttribute(
        'href', '/calepinage/reglages#calx69-section-simulation')
    })

    it('ACAL2002 — « Remplir… » est le bouton doré v2 (mêmes jetons que le bouton d’étape)', async () => {
      const { readFileSync } = await import('node:fs')
      const { resolve } = await import('node:path')
      const style = document.createElement('style')
      style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css']
        .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
      document.head.appendChild(style)
      try {
        mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
        servirReglages({})
        await rendrePage()
        const bouton = await screen.findByTestId('acal405-appliquer')
        await waitFor(() => expect(bouton).toBeEnabled())
        expect(bouton).toHaveClass('cal-bouton-or', 'cal-bouton-or-grand')
        expect(bouton.closest('.cal-reglages')).not.toBeNull()
        const cs = getComputedStyle(bouton)
        expect(cs.background).toContain('--cal-action')
        expect(cs.height).toBe('52px')
        expect(cs.borderRadius).toBe('var(--cal-rayon-pile)')
        expect(cs.boxShadow).toBe('var(--cal-action-ombre)')
      } finally { style.remove() }
    })

    it('rien à remplir : le bouton le dit et se désactive', async () => {
      mocks.profilDepart.mockResolvedValue({ data: profilA('deja_saisie') })
      servirReglages({})
      await rendrePage()
      const bouton = await screen.findByTestId('acal405-appliquer')
      // Le profil est lu d'abord (le bouton n'annonce rien pendant la lecture), puis il le dit.
      await waitFor(() => expect(bouton).toHaveTextContent('Aucun réglage à remplir'))
      expect(bouton).toBeDisabled()
    })

    it('les cases « Remplir » : cochées d’office sur un réglage vide, décochables ; une valeur en place n’a pas de case active', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      servirReglages({})
      await rendrePage()
      await screen.findByTestId('acal405-valeur-b0_iam')
      const a = within(screen.getByTestId('acal405-valeur-b0_iam')).getByRole('checkbox')
      const b = within(screen.getByTestId('acal405-valeur-albedo_mensuel')).getByRole('checkbox')
      expect(a).toBeChecked()
      expect(b).not.toBeChecked()
      expect(a).toBeEnabled()
      expect(b).toBeDisabled() // déjà renseignée : jamais remplacée
      fireEvent.click(a)
      expect(a).not.toBeChecked()
      expect(screen.getByTestId('acal405-appliquer')).toHaveTextContent('Remplir les 4 réglages cochés')
      // L62A-G3-02 — la case active décochée se lit au moins comme la case éteinte d'un réglage saisi : bord plein
      // `--muted-foreground` (5,8:1 sur `--card` au thème clair, 1,3:1 avant) contre 62 % de ce jeton pour la case éteinte.
      const dessin = (c) => c.parentElement.querySelector('span[aria-hidden="true"]')
      expect(dessin(a).className).toMatch(/(^| )border-muted-foreground( |$)/)
      expect(dessin(a).className).not.toMatch(/(^| )border-border( |$)/)
      expect(dessin(b).className).toContain('var(--muted-foreground)_62%')
    })

    it('« Remplir » n’envoie que les clés cochées (`cles`) ; tout décoché : bouton éteint', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      mocks.appliquerProfilDepart.mockResolvedValue({ data: APPLICATION })
      servirReglages({})
      await rendrePage()
      await screen.findByTestId('acal405-valeur-b0_iam')
      fireEvent.click(within(screen.getByTestId('acal405-valeur-b0_iam')).getByRole('checkbox'))
      fireEvent.click(screen.getByTestId('acal405-appliquer'))
      await screen.findByTestId('acal405-message')
      const cles = mocks.appliquerProfilDepart.mock.calls[0][0]
      expect(cles).toHaveLength(4)
      expect(cles).not.toContain('b0_iam')
      expect(cles).not.toContain('albedo_mensuel') // déjà renseignée
    })

    it('pendant la lecture : lignes grises, boutons éteints, AUCUNE annonce ; un échec dit simplement et propose « Réessayer »', async () => {
      let rejeter
      mocks.profilDepart.mockReturnValueOnce(new Promise((_, ko) => { rejeter = ko }))
      servirReglages({})
      await rendrePage()
      expect((await screen.findAllByTestId('acal405-ligne-en-lecture')).length).toBeGreaterThan(0)
      const bouton = screen.getByTestId('acal405-appliquer')
      expect(bouton).toBeDisabled()
      expect(bouton).not.toHaveTextContent('Aucun réglage')
      rejeter(new Error('lent'))
      expect(await screen.findByTestId('acal405-echec-lecture')).toHaveTextContent('n’ont pas pu être lus')
      expect(screen.queryAllByTestId('acal405-ligne-en-lecture')).toHaveLength(0)
      mocks.profilDepart.mockResolvedValue({ data: PROFIL })
      fireEvent.click(screen.getByTestId('acal405-reessayer'))
      expect(await screen.findByTestId(`acal405-etat-${CLE}`)).toBeInTheDocument()
      expect(screen.queryByTestId('acal405-echec-lecture')).toBeNull()
    }, 60000)

    it('une valeur déjà en place : case éteinte mais visible, jamais remplacée (D-ACAL-31) ; « ouvrir » souligné', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
      servirReglages({})
      await rendrePage()
      const ligne = await screen.findByTestId('acal405-valeur-albedo_mensuel')
      expect(within(ligne).getByRole('checkbox', { name: /Déjà en place, non remplacé/ })).toBeDisabled()
      expect(within(ligne).getByRole('checkbox', { name: /Déjà en place, non remplacé/ }).getAttribute('title')).not.toMatch(/D-ACAL/)
      expect(within(ligne).getByRole('link', { name: /Ouvrir la source/ }).className).toMatch(/(^| )underline( |$)/)
    })

    it('la ligne « Saisir » : les réglages sans valeur publiée mènent à leur saisie', async () => {
      mocks.profilDepart.mockResolvedValue({ data: PROFIL })
      servirReglages({})
      await rendrePage()
      const lien = await screen.findByTestId('acal405-saisir')
      expect(lien).toHaveTextContent('Saisir')
      expect(lien).toHaveAttribute('href', '/calepinage/reglages#calx69-section-simulation')
    })

    it('ACAL1344 — seul sur sa route : la carte s’arrête au bas du CONTENU du défilant (marge incluse), la page ne défile plus', async () => {
      window.history.replaceState(null, '', '/calepinage/reglages/demarrage-rapide')
      const rect = Element.prototype.getBoundingClientRect
      const hauteurFenetre = window.innerHeight
      try {
        window.innerHeight = 900
        // Le cadre de l'ERP : un défilant de 848 px (de 52 à 900) qui garde 32 px de marge basse ; la carte part à 150.
        Element.prototype.getBoundingClientRect = function mesure() {
          const r = (top, bottom) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON() {} })
          if (this.dataset?.testid === 'acal405-demarrage') return r(150, 150)
          if (this.dataset?.testid === 'cadre-defilant') return r(52, 900)
          return rect.call(this)
        }
        mocks.profilDepart.mockResolvedValue({ data: PROFIL })
        servirReglages({})
        const { default: DemarrageRapide } = await import('./DemarrageRapide')
        render(<div data-testid="cadre-defilant" style={{ overflowY: 'auto', paddingBottom: '32px' }}><DemarrageRapide /></div>)
        const carte = await screen.findByTestId('acal405-demarrage')
        // 900 − 32 (marge basse du cadre) − 150 (haut de la carte) = 718 : le bas de la carte tombe sur le bas utile.
        expect(carte.style.height).toBe('718px')
      } finally {
        Element.prototype.getBoundingClientRect = rect
        window.innerHeight = hauteurFenetre
        window.history.replaceState(null, '', '/')
      }
    })

    // ACAL1908 (rejeu T3-VAGUEC : 11 px de défilement restants, relevés au navigateur) — CAUSE : chaque ligne du tableau porte une
    // citation `sr-only` (`position: absolute`). Le tableau défile dans une section `overflow: auto` NON positionnée : le bloc
    // conteneur de ces spans était `.layout-content` (positionné par le shell), qui les comptait dans SON défilement à
    // leur position de ligne — le dépassement dépend du nombre de lignes, jamais de la hauteur de la carte (relevé au
    // navigateur : 1 159 px de défilement pour 848, 0 dès que la section est positionnée). La section est donc elle-même le
    // bloc conteneur : tout élément absolu du tableau a un ancêtre positionné DANS la section.
    it('ACAL1908 — le défilement du tableau retient ses éléments absolus : chaque citation `sr-only` a la section pour bloc conteneur', async () => {
      window.history.replaceState(null, '', '/calepinage/reglages/demarrage-rapide')
      try {
        mocks.profilDepart.mockResolvedValue({ data: PROFIL })
        servirReglages({})
        const { default: DemarrageRapide } = await import('./DemarrageRapide')
        render(<DemarrageRapide />)
        const section = await screen.findByRole('region', { name: 'Réglages proposés' })
        await waitFor(() => expect(section.querySelectorAll('.sr-only').length).toBeGreaterThan(0))
        const positionne = (n) => ['relative', 'absolute', 'fixed', 'sticky'].some((c) => n.classList.contains(c))
        const conteneur = (n) => { let p = n.parentElement; while (p && !positionne(p)) p = p.parentElement; return p }
        for (const span of section.querySelectorAll('.sr-only')) {
          const bloc = conteneur(span)
          expect(bloc, 'ancêtre positionné d’une citation sr-only').not.toBeNull()
          expect(section.contains(bloc), 'le bloc conteneur est dans la section qui défile').toBe(true)
        }
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })

    // T4-B4-003 — arrivée depuis Résultats (« Remplir 2 des … réglages vides ») : seuls CES réglages sont cochés, la page
    // annonce le même nombre ; les autres réglages vides de la société restent là, décochés, cochables.
    it('`?reglages=` (venu de Résultats) : seuls ces réglages sont cochés, le bouton dit le même nombre', async () => {
      window.history.replaceState(null, '', '/calepinage/reglages/demarrage-rapide?reglages=b0_iam,modele_iam')
      try {
        mocks.profilDepart.mockResolvedValue({ data: PROFIL_RICHE })
        servirReglages({})
        const { default: DemarrageRapide } = await import('./DemarrageRapide')
        render(<DemarrageRapide />)
        await screen.findByTestId('acal405-valeur-b0_iam')
        const caseDe = (cle) => within(screen.getByTestId(`acal405-valeur-${cle}`)).getByRole('checkbox')
        expect(caseDe('b0_iam')).toBeChecked()
        expect(caseDe('modele_iam')).toBeChecked()
        expect(caseDe('mismatch_fabricant_pct')).not.toBeChecked()
        expect(caseDe('mismatch_fabricant_pct')).toBeEnabled()
        await waitFor(() => expect(screen.getByTestId('acal405-appliquer')).toHaveTextContent('Remplir les 2 réglages cochés'))
        fireEvent.click(caseDe('mismatch_fabricant_pct'))
        expect(screen.getByTestId('acal405-appliquer')).toHaveTextContent('Remplir les 3 réglages cochés')
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })

    // R81 — au téléphone (375 px) : l'en-tête (titre + pastille « valeur publiée, non mesurée », la pastille ne rétrécit pas)
    // s'empilait sur une seule ligne et écrasait le titre ; les trois actions du pied se partageaient une ligne trop étroite.
    // Le bureau garde sa disposition (`sm:` = 640 px et plus) : l'en-tête passe en colonne, chaque action prend sa ligne.
    it('R81 — téléphone : l’en-tête s’empile, le pied passe à la ligne et chaque action prend la largeur ; bureau inchangé', async () => {
      window.history.replaceState(null, '', '/calepinage/reglages/demarrage-rapide')
      try {
        mocks.profilDepart.mockResolvedValue({ data: PROFIL })
        servirReglages({})
        const { default: DemarrageRapide } = await import('./DemarrageRapide')
        render(<DemarrageRapide />)
        const titre = await screen.findByRole('heading', { level: 1, name: 'Démarrage rapide' })
        const entete = titre.parentElement.parentElement
        const classes = (n) => n.className.split(/\s+/)
        // En-tête : colonne au téléphone, la ligne du bureau (titre à gauche, pastille à droite) revient dès `sm:`.
        expect(classes(entete)).toEqual(expect.arrayContaining(['flex-col', 'sm:flex-row', 'sm:items-end', 'sm:justify-between', 'sm:gap-8']))
        expect(classes(entete)).toEqual(expect.arrayContaining(['px-4', 'sm:px-7']))
        // Pied : il passe déjà à la ligne ; ses deux actions prennent la largeur au téléphone seulement.
        expect(classes(screen.getByTestId('acal405-pied'))).toContain('flex-wrap')
        for (const id of ['acal405-saisir-main', 'acal405-appliquer']) {
          expect(classes(screen.getByTestId(id)), id).toEqual(expect.arrayContaining(['max-sm:w-full', 'max-sm:justify-center']))
        }
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })

    it('seul sur sa route : titre de page 28 px, sans second fil d’Ariane (la page en porte déjà un) ; `autonome` le rend', async () => {
      window.history.replaceState(null, '', '/calepinage/reglages/demarrage-rapide')
      try {
        mocks.profilDepart.mockResolvedValue({ data: PROFIL })
        servirReglages({})
        const { default: DemarrageRapide } = await import('./DemarrageRapide')
        render(<DemarrageRapide />)
        expect(await screen.findByRole('heading', { level: 1, name: 'Démarrage rapide' })).toBeInTheDocument()
        expect(screen.queryByRole('navigation', { name: 'Fil d’Ariane' })).toBeNull()
        // Sans appelant, le droit est celui de la personne connectée (doublure : accordé).
        expect(screen.getByTestId('acal405-appliquer')).toBeInTheDocument()
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })
  })

  it('ACAL1311 — la page DemarrageRapidePage porte le fil d’Ariane « Réglages / Calepinage / Démarrage rapide »', async () => {
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    servirReglages({})
    const { MemoryRouter } = await import('react-router-dom')
    const { default: DemarrageRapidePage } = await import('../DemarrageRapidePage')
    render(<MemoryRouter><DemarrageRapidePage /></MemoryRouter>)
    const fil = await screen.findByRole('navigation', { name: 'Fil d’Ariane' })
    expect(within(fil).getByRole('link', { name: 'Réglages' })).toHaveAttribute('href', '/calepinage/reglages')
    expect(within(fil).getByRole('link', { name: 'Calepinage' })).toHaveAttribute('href', '/calepinage')
    expect(within(fil).getByText('Démarrage rapide')).toHaveAttribute('aria-current', 'page')
    // Le tableau du composant est bien monté sous ce fil.
    expect(await screen.findByTestId('acal405-appliquer')).toBeInTheDocument()
  })

  it('le clic appelle POST puis relit les réglages', async () => {
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    mocks.appliquerProfilDepart.mockResolvedValue({ data: APPLICATION })
    servirReglages({})
    await rendrePage()
    // Le bouton reste éteint tant que le profil n'est pas lu (aucun N à annoncer).
    await waitFor(() => expect(screen.getByTestId('acal405-appliquer')).toBeEnabled())
    fireEvent.click(screen.getByTestId('acal405-appliquer'))
    expect(await screen.findByTestId('acal405-message'))
      .toHaveTextContent(`${APPLICATION.appliquees.length} valeurs appliquées`)
    expect(mocks.appliquerProfilDepart).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(mocks.getParametres).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(mocks.profilDepart).toHaveBeenCalledTimes(2))
  })

  // R58 obs. 4 — « 3 valeurs appliquées » s'affichait SOUS la carte, hors du pied qui porte les boutons : il se lit dans la
  // carte, au pied, à côté du bouton qui l'a provoqué (rendu réel non vu : geste du relecteur, page Démarrage rapide).
  it('le message de confirmation est dans le pied de la carte, avec les boutons', async () => {
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    mocks.appliquerProfilDepart.mockResolvedValue({ data: APPLICATION })
    servirReglages({})
    await rendrePage()
    await waitFor(() => expect(screen.getByTestId('acal405-appliquer')).toBeEnabled(), { timeout: 5000 })
    fireEvent.click(screen.getByTestId('acal405-appliquer'))
    const message = await screen.findByTestId('acal405-message')
    const pied = screen.getByTestId('acal405-pied')
    expect(pied).toContainElement(message)
    expect(pied).toContainElement(screen.getByTestId('acal405-appliquer'))
    expect(message).toHaveAttribute('role', 'status')
  })

  // ACAL1311 — le pied de la maquette v2 : le texte, « Tout saisir à la main », « Remplir les N réglages vides » (principal,
  // en dernier). « Retirer le profil » n'y est plus : il est offert à part, seulement quand le profil a posé des valeurs.
  it('ACAL1311 — le pied porte « Tout saisir à la main » puis « Remplir les N réglages vides », sans « Retirer le profil »', async () => {
    mocks.profilDepart.mockResolvedValue({ data: profilA('posee_par_profil') })
    servirReglages({})
    await rendrePage()
    await screen.findByTestId(`acal405-etat-${CLE}`)
    const pied = screen.getByTestId('acal405-pied')
    const commandes = within(pied).getAllByRole('button').concat(within(pied).getAllByRole('link'))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    expect(commandes.map((c) => c.textContent.trim())).toEqual(['Tout saisir à la main', 'Aucun réglage à remplir'])
    expect(within(pied).queryByText('Retirer le profil')).toBeNull()
    // La capacité reste : hors du pied, tant que le profil a posé au moins une valeur.
    const retirer = screen.getByTestId('acal405-retirer')
    expect(pied).not.toContainElement(retirer)
    expect(retirer).toHaveTextContent('Retirer le profil')
  })

  it('ACAL1311 — le pied annonce le N réel de réglages vides ; sans valeur posée, pas de « Retirer le profil »', async () => {
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    servirReglages({})
    await rendrePage()
    await screen.findByTestId(`acal405-etat-${CLE}`)
    const pied = screen.getByTestId('acal405-pied')
    const vides = PROFIL.valeurs.length
    expect(within(pied).getByTestId('acal405-appliquer')).toHaveTextContent(
      vides === 1 ? 'Remplir le réglage vide' : `Remplir les ${vides} réglages vides`)
    expect(screen.queryByTestId('acal405-retirer')).toBeNull()
  })

  it('« Retirer le profil » appelle DELETE', async () => {
    mocks.profilDepart.mockResolvedValue({ data: profilA('posee_par_profil') })
    mocks.retirerProfilDepart.mockResolvedValue({ data: { retirees: [{ cle: CLE }], gardees: [] } })
    servirReglages({})
    await rendrePage()
    // Éteint pendant la lecture du profil : le geste n'est offert qu'une fois les réglages lus.
    const retirer = await screen.findByTestId('acal405-retirer')
    await waitFor(() => expect(retirer).toBeEnabled())
    fireEvent.click(retirer)
    expect(await screen.findByTestId('acal405-message')).toHaveTextContent('1 valeurs retirées')
    expect(mocks.retirerProfilDepart).toHaveBeenCalledTimes(1)
  })

  it('sans le droit, pas de bouton', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.profilDepart.mockResolvedValue({ data: PROFIL })
    servirReglages({})
    await rendrePage()
    await screen.findByTestId(`acal405-etat-${CLE}`)
    expect(screen.queryByTestId('acal405-appliquer')).toBeNull()
    expect(screen.queryByTestId('acal405-retirer')).toBeNull()
  })

  it('le préfixe écrit côté écran est celui du contrat, et les références du profil le portent', async () => {
    const { PREFIXE_PROFIL_DEPART } = await import('./profilDepart')
    const contrat = documentContrat('calepinage', 'calepinage_profil_depart')
    expect(PREFIXE_PROFIL_DEPART).toBe(contrat.prefixe_reference)
    for (const v of PROFIL.valeurs) expect(v.reference.startsWith(PREFIXE_PROFIL_DEPART)).toBe(true)
  })
})

describe('ACAL397 — « ce qui manque » → /calepinage/reglages#norme : le champ de la norme existe et prend le focus', () => {
  afterEach(() => { window.history.replaceState(null, '', '/') })
  // Le focus attend la fin de la lecture du profil de départ (ACAL1737) : ce bloc sert ce profil lui-même au lieu
  // d'hériter de l'implémentation laissée par un test précédent (`clearAllMocks` ne la remet pas à zéro).
  beforeEach(() => {
    mocks.profilDepart.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_profil_depart') })
  })
  // Le libellé se cherche DANS la carte de la norme : `findByLabelText` sur la page entière relit les `labels` de
  // chaque champ (~1650 nœuds) à chaque mutation, ce qui bloque le fil plusieurs secondes sous charge.
  // Attente explicite (10 s) : sur un poste lent la page de ~1650 champs met plus que la seconde par défaut à se monter.
  const champNorme = async () => within(await screen.findByTestId('acal397-norme', {}, { timeout: 10_000 })).getByLabelText('Norme applicable')

  it('#norme : le sélecteur de la norme est montré, rempli de la section servie, et focalisé', async () => {
    window.history.replaceState(null, '', '/calepinage/reglages#norme')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    const champ = await champNorme()
    expect(champ.id).toBe('norme')
    expect(champ).toHaveValue(REGLAGES.norme_electrique.norme)
    // Le focus vient après la lecture du profil de départ : on attend cet ÉTAT (10 s sous charge), pas la seconde par défaut.
    await waitFor(() => expect(document.activeElement).toBe(champ), { timeout: 10_000 })
  }, 40_000)

  it('enregistrer la norme : un PUT `norme_electrique` qui garde les coefficients servis', async () => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    mocks.getParametres.mockResolvedValue(servi)
    mocks.putParametres.mockResolvedValue({ data: {} })
    rendre()
    fireEvent.change(await champNorme(), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('acal397-norme-enregistrer'))
    await screen.findByTestId('acal397-norme-message')
    const corps = mocks.putParametres.mock.calls[0][0]
    expect(Object.keys(corps)).toEqual(['norme_electrique'])
    expect(corps.norme_electrique.norme).toBeNull()
    expect(corps.norme_electrique.coefficients).toEqual(servi.data.norme_electrique.coefficients)
  })
})

describe('ACAL770 — les valeurs que le serveur ne sait pas honorer sont grisées avec leur motif', () => {
  it('« martin_ruiz » : option désactivée « — indisponible », motif visible ; « tmy » est servie (ACAL1715)', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    // ACAL1715 — l'année type PVGIS est transposée : l'option n'est plus grisée, aucun motif.
    const optionTmy = Array.from(champValeur('mode_meteo').querySelectorAll('option'))
      .find((o) => o.value === 'tmy')
    expect(optionTmy.disabled).toBe(false)
    expect(optionTmy.textContent).toBe('Année type (TMY)')
    expect(screen.queryByTestId('acal770-motif-mode_meteo-tmy')).toBeNull()
    const optionPluri = Array.from(champValeur('mode_meteo').querySelectorAll('option'))
      .find((o) => o.value === 'pluriannuel')
    expect(optionPluri.disabled).toBe(false)

    const optionMartin = Array.from(champValeur('modele_iam').querySelectorAll('option'))
      .find((o) => o.value === 'martin_ruiz')
    expect(optionMartin.disabled).toBe(true)
    expect(optionMartin.textContent).toContain('— indisponible')
    // Le motif n'est dit que si Martin-Ruiz est RÉELLEMENT choisi, pas à chaque enregistrement.
    expect(screen.queryByTestId('acal770-motif-modele_iam-martin_ruiz')).toBeNull()
    // une ligne sans valeur non servie ne change pas
    expect(screen.queryByTestId('acal770-motif-attenuation_horizon-true')).toBeNull()
  })

  it('une valeur déjà enregistrée reste affichée et son motif devient un avertissement', async () => {
    // La valeur non servie qui reste au registre : « martin_ruiz » (ACAL1715 a retiré « tmy »).
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    servi.data.simulation.modele_iam = { valeur: 'martin_ruiz', source: 'societe', reference: '' }
    mocks.getParametres.mockResolvedValue(servi)
    rendre()
    await screen.findByTestId('calx69-ligne-modele_iam')
    expect(champValeur('modele_iam').value).toBe('martin_ruiz')
    const motif = screen.getByTestId('acal770-motif-modele_iam-martin_ruiz')
    expect(motif).toHaveAttribute('role', 'status')
    expect(motif).toHaveTextContent('Fresnel')
    expect(motif).toHaveTextContent('Valeur enregistrée')
  })
})

describe('ACAL947 — toutes les erreurs de réglage d’un coup, sous le bouton', () => {
  it('un 400 à plusieurs clés : une ligne par réglage, sous « Enregistrer », la saisie reste', async () => {
    const multiple = exempleContrat('calepinage', 'parametres_calepinage', 'exemple_refus_multiple')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockRejectedValue({ response: { status: 400, data: multiple } })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    fireEvent.change(champValeur('sigma_modele_pct'), { target: { value: 'abc' } })
    fireEvent.change(champSource('sigma_modele_pct'), { target: { value: 'societe' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))

    const liste = await screen.findByTestId('acal947-erreurs-bouton')
    const attendues = Object.values(multiple).flatMap((section) => Object.keys(section))
    expect(attendues).toHaveLength(4)
    for (const cle of attendues) {
      const ligne = within(liste).getByTestId(`acal947-erreur-${cle}`)
      expect(ligne.querySelector(`a[href="#calx69-${cle}"]`)).toBeTruthy()
    }
    // la liste est SOUS le bouton « Enregistrer », la saisie n'est pas perdue
    const bouton = screen.getByTestId('calx69-enregistrer')
    expect(bouton.compareDocumentPosition(liste) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(champValeur('sigma_modele_pct').value).toBe('abc')
  })
})

describe('ACAL964 — les listes montrent des mots français et envoient la valeur technique', () => {
  it('« Année type (TMY) » s’affiche pour tmy ; une valeur hors liste reste telle quelle', async () => {
    const servi = reponseContrat('calepinage', 'parametres_calepinage')
    servi.data.simulation.modele_degradation = { valeur: 'inconnu', source: 'societe', reference: '' }
    mocks.getParametres.mockResolvedValue(servi)
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')

    const options = Array.from(champValeur('mode_meteo').querySelectorAll('option'))
    const tmy = options.find((o) => o.value === 'tmy')
    expect(tmy.textContent).toContain('Année type (TMY)')
    expect(options.find((o) => o.value === 'pluriannuel').textContent).toBe('Plusieurs années réelles')
    // plus aucun mot à tiret bas dans les listes des enums du registre
    for (const ligne of servi.data.registre.simulation.filter((r) => r.type === 'enum')) {
      for (const o of champValeur(ligne.cle).querySelectorAll('option')) {
        if (o.value) expect(o.textContent).not.toMatch(/_/)
      }
    }
    // la valeur stockée hors liste reste affichée telle quelle
    expect(champValeur('modele_degradation').value).toBe('inconnu')
  })

  it('l’aller-retour envoie la clé technique, jamais le libellé', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: {} })
    rendre()
    await screen.findByTestId('calx69-ligne-mode_meteo')
    fireEvent.change(champValeur('mode_meteo'), { target: { value: 'pluriannuel' } })
    fireEvent.change(champSource('mode_meteo'), { target: { value: 'societe' } })
    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    expect(mocks.putParametres.mock.calls[0][0].simulation.mode_meteo.valeur).toBe('pluriannuel')
  })
})

describe('ACAL572 — l’écran « Lestage »', () => {
  const lestageServi = () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
  }
  const champLestage = (cle) => document.getElementById(`lestage-${cle}`)

  it('la carte porte id="lestage" et chaque ligne id="lestage-<cle>" ; aucune constante physique', async () => {
    lestageServi()
    rendre()
    await screen.findByTestId('acal572-lestage')
    expect(document.getElementById('lestage')).toBe(screen.getByTestId('acal572-lestage'))
    const lignes = REGISTRE.lestage
    // Le nombre de lignes est celui servi — jamais un nombre figé ici.
    expect(lignes.length).toBeGreaterThan(0)
    for (const r of lignes) expect(champLestage(r.cle)).not.toBeNull()
    expect(champLestage('acceleration_pesanteur_m_s2')).toBeNull()
    expect(champLestage('masse_volumique_air_kg_m3')).toBeNull()
    expect(screen.getAllByTestId(/^acal572-ligne-/)).toHaveLength(lignes.length)
  })

  it('saisie ⇒ la section lestage ENTIÈRE est renvoyée, zones intactes', async () => {
    lestageServi()
    rendre()
    await screen.findByTestId('acal572-lestage')

    fireEvent.change(champLestage('largeur_bande_rive_m'), { target: { value: '1.2' } })
    fireEvent.change(screen.getByTestId('acal572-source-largeur_bande_rive_m'), { target: { value: 'notice K2' } })
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const corps = mocks.putParametres.mock.calls[0][0]
    expect(Object.keys(corps)).toEqual(['lestage'])
    expect(corps.lestage.zones).toEqual(REGLAGES.lestage.zones)
    expect(corps.lestage.zone_par_defaut).toBe(REGLAGES.lestage.zone_par_defaut)
    expect(corps.lestage.zones_de_pose).toEqual({ largeur_bande_rive_m: { valeur: 1.2, source: 'notice K2' } })
    expect(corps.lestage.vitesse_vent_reference_m_s).toEqual(REGLAGES.lestage.vitesse_vent_reference_m_s)
    expect(await screen.findByTestId('acal572-message')).toBeInTheDocument()
  })

  it('une ligne vide n’est pas envoyée', async () => {
    lestageServi()
    rendre()
    await screen.findByTestId('acal572-lestage')
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const { lestage } = mocks.putParametres.mock.calls[0][0]
    expect(lestage.zones_de_pose).toBeUndefined()
    expect(lestage.largeur_coin_m).toBeUndefined()
  })

  it('une valeur sans source : le message serveur s’affiche sous sa ligne', async () => {
    const MOTIF = '« Largeur de la bande de rive » doit porter la référence du texte d’où elle vient.'
    lestageServi()
    mocks.putParametres.mockRejectedValue({
      response: { status: 400, data: { 'zones_de_pose.largeur_bande_rive_m': MOTIF } },
    })
    rendre()
    await screen.findByTestId('acal572-lestage')

    fireEvent.change(champLestage('largeur_bande_rive_m'), { target: { value: '1.2' } })
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))

    const erreur = await screen.findByTestId('acal572-erreur-largeur_bande_rive_m')
    expect(erreur).toHaveTextContent(MOTIF)
    expect(within(screen.getByTestId('acal572-ligne-largeur_bande_rive_m')).getByRole('alert')).toBe(erreur)
  })

  // lot22 (R83 O2) — le refus se dit UNE fois, sous la ligne (libellé du champ) : la requête coupe le toast de l'intercepteur,
  // dont le préfixe « Coefficient frottement : » était la clé interne et doublait le message.
  it('le refus se dit une fois : toast de l’intercepteur coupé, jamais l’enveloppe `error` en bandeau', async () => {
    const MOTIF = '« Coefficient de frottement » doit porter la référence du texte d’où il vient.'
    lestageServi()
    mocks.putParametres.mockRejectedValue({
      response: { status: 400, data: {
        'coefficient_frottement': MOTIF,
        error: { code: 'validation_error', message: 'Validation', fields: {}, request_id: 'req-0001' },
      } },
    })
    rendre()
    await screen.findByTestId('acal572-lestage')

    fireEvent.change(champLestage('coefficient_frottement'), { target: { value: '0.5' } })
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))

    expect(await screen.findByTestId('acal572-erreur-coefficient_frottement')).toHaveTextContent(MOTIF)
    expect(mocks.putParametres.mock.calls[0][1]).toEqual({ suppressErrorToast: true })
    expect(screen.queryByTestId('acal572-erreur-generale')).toBeNull()
  })

  it('un refus sans champ du registre : le motif en clair, jamais l’identifiant de requête', async () => {
    lestageServi()
    mocks.putParametres.mockRejectedValue({
      response: { status: 400, data: { error: { code: 'validation_error', message: 'Section lestage refusée.', fields: {}, request_id: 'req-0002' } } },
    })
    rendre()
    await screen.findByTestId('acal572-lestage')
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))

    const general = await screen.findByTestId('acal572-erreur-generale')
    expect(general).toHaveTextContent('Section lestage refusée.')
    expect(general).not.toHaveTextContent('req-0002')
  })

  it('un nombre illisible est refusé avant tout envoi, sous sa ligne', async () => {
    lestageServi()
    rendre()
    await screen.findByTestId('acal572-lestage')
    const champ = champLestage('largeur_coin_m')
    champ.type = 'text'
    fireEvent.change(champ, { target: { value: 'abc' } })
    fireEvent.click(screen.getByTestId('acal572-enregistrer'))
    expect(await screen.findByTestId('acal572-erreur-largeur_coin_m')).toHaveTextContent('doit être un nombre')
    expect(mocks.putParametres).not.toHaveBeenCalled()
  })

  it('sans le droit de gérer : lecture seule, aucun bouton', async () => {
    mocks.hasPermission.mockReturnValue(false)
    lestageServi()
    rendre()
    await screen.findByTestId('acal572-lestage')
    expect(screen.queryByTestId('acal572-enregistrer')).toBeNull()
    expect(champLestage('largeur_bande_rive_m')).toBeDisabled()
  })
})

describe('ACAL561 — retraits par type d’arête', () => {
  it('la section degagements ENTIÈRE est renvoyée, la ligne égout ajoutée avec sa source', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    rendre()
    await screen.findByTestId('acal561-carte')
    // Servie par le contrat : « égout 0,40 m — notice X ».
    expect(screen.getByTestId('acal561-retrait-egout')).toHaveValue(0.4)
    fireEvent.change(screen.getByTestId('acal561-retrait-rive'), { target: { value: '0.25' } })
    fireEvent.change(screen.getByTestId('acal561-source-rive'), { target: { value: 'notice Y' } })
    fireEvent.click(screen.getByTestId('acal561-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const corps = mocks.putParametres.mock.calls[0][0]
    expect(Object.keys(corps)).toEqual(['degagements'])
    expect(corps.degagements.retrait_rive_m).toBe(REGLAGES.degagements.retrait_rive_m)
    expect(corps.degagements.allee_technique_m).toBe(REGLAGES.degagements.allee_technique_m)
    expect(corps.degagements.retraits_par_arete).toEqual([
      { type: 'egout', retrait_m: 0.4, source: 'notice X', reference: '' },
      { type: 'rive', retrait_m: 0.25, source: 'notice Y', reference: '' },
    ])
  })

  it('le refus serveur nommé se pose sous la ligne envoyée à ce rang', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.putParametres.mockRejectedValue({ response: { status: 400, data: {
      'degagements.retraits_par_arete[0].source': 'la source manque' } } })
    rendre()
    await screen.findByTestId('acal561-carte')
    fireEvent.click(screen.getByTestId('acal561-enregistrer'))
    expect(await screen.findByTestId('acal561-erreur-egout')).toHaveTextContent('la source manque')
    // Dit une fois, sous la ligne : la requête coupe le toast de l'intercepteur.
    expect(mocks.putParametres.mock.calls[0][1]).toEqual({ suppressErrorToast: true })
  })
})

/* ACAL747 — la table des albédos : seules les valeurs UNIQUES imprimées par la page. */
describe('albedoSurfaces.json (ACAL747)', () => {
  it('chaque surface : valeur numérique unique, url https, date ISO ; ecartees ne recoupe pas surfaces', () => {
    expect(albedoSurfaces.surfaces.length).toBeGreaterThan(0)
    for (const s of albedoSurfaces.surfaces) {
      expect(typeof s.valeur, s.surface).toBe('number')
      expect(s.valeur).toBeGreaterThan(0)
      expect(s.valeur).toBeLessThanOrEqual(1)
      expect(s.url).toMatch(/^https:\/\//)
      expect(s.date_lecture).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    const retenues = new Set(albedoSurfaces.surfaces.map((s) => s.surface))
    for (const e of albedoSurfaces.ecartees) {
      expect(retenues.has(e.surface), e.surface).toBe(false)
      expect(e.motif).toBeTruthy()
    }
  })
})

/* ACAL748 — « Remplir depuis une surface (valeur publiée) » sur la ligne albédo. */
describe('ACAL748 — choix d\'une surface pour l\'albédo', () => {
  it('choisir une surface remplit valeur, source et référence ; aucun PUT avant Enregistrer', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage', 'exemple_vide'))
    mocks.putParametres.mockResolvedValue({ data: REGLAGES_VIDES })
    rendre()
    await screen.findByTestId('calx69-ligne-albedo_mensuel')
    const surface = albedoSurfaces.surfaces[0]
    const choix = screen.getByTestId('acal748-choix-albedo_mensuel').querySelector('select')
    fireEvent.change(choix, { target: { value: surface.surface } })

    expect(champValeur('albedo_mensuel').value).toBe(String(surface.valeur))
    expect(champSource('albedo_mensuel').value).toBe('texte')
    expect(champReference('albedo_mensuel').value).toBe(
      `PVsyst — Albedo usual coefficients — ${surface.surface} — ${surface.url} — lu le ${surface.date_lecture} — valeur publiée, non mesurée`)
    expect(mocks.putParametres).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('calx69-enregistrer'))
    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalledTimes(1))
    const envoye = mocks.putParametres.mock.calls[0][0].simulation.albedo_mensuel
    expect(envoye.source).toBe('texte')
    expect(envoye.reference).toContain(surface.url)
  })
})

describe('ACAL1619 — la ligne chaleur de « à renseigner » ouvre son champ monté', () => {
  it('cible servie {reglages, thermique_par_pose} : le lien vise l’ancre calx69-thermique_par_pose, montée sur cet écran', async () => {
    const { lienManque } = await import('../production/lienManque')
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    const { container } = rendre()
    // La cible telle que le serveur la sert (clé nue du registre, `a_renseigner.py`).
    const lien = lienManque(1, { onglet: 'reglages', champ: 'thermique_par_pose' })
    expect(lien).toBe('/calepinage/reglages#calx69-thermique_par_pose')
    const ancre = lien.split('#')[1]
    await waitFor(() => expect(container.querySelector(`[id="${ancre}"]`)).not.toBeNull())
  })
})

describe('ACAL1311 — « Démarrage rapide » est atteignable depuis les réglages de simulation', () => {
  it('un lien « Démarrage rapide » mène à /calepinage/reglages/demarrage-rapide', async () => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    rendre()
    const lien = await screen.findByRole('link', { name: 'Démarrage rapide' })
    expect(lien).toHaveAttribute('href', '/calepinage/reglages/demarrage-rapide')
  })
})

describe('R44-8 / ACAL2103 — la ligne « fiche du panneau à compléter »', () => {
  it('R44-8 — son lien ouvre la fiche du produit au catalogue, pas l’onglet Matériel électrique', async () => {
    const { destinationManque } = await import('../production/lienManque')
    const m = { code: 'fiche_panneau', message: 'Le panneau « X » n’a pas encore de fiche technique', etape: 'electrique',
      cible: { onglet: 'materiel-electrique', champ: '', produit_id: 7, produit_nom: 'X' }, gravite: 'a_regler', nombre: 2 }
    expect(destinationManque(2206, m).to).toBe('/stock?produit=7')
    expect(destinationManque(2206, { ...m, cible: { onglet: 'materiel-electrique', champ: '' } }).to)
      .toBe('/calepinage/2206?onglet=materiel-electrique')
  })
})

describe('R26-9 — « Tracer le toit » d’un refus d’angle mène au pan NOMMÉ par le refus', () => {
  it('cible servie étape Toit + pan nommé dans le motif : le lien porte ce pan et l’angle à renseigner ; sans pan nommé, rien de plus', async () => {
    const { cibleDuManque } = await import('../production/suiviSimulation')
    const { lienManque } = await import('../production/lienManque')
    const cible = { etape: 'toit', onglet: '', champ: '' }
    const motif = 'Pan « Champ au sol 1 » (champ au sol) : renseignez l’orientation à l’étape Toit — une orientation ne se suppose pas.'
    const ou = cibleDuManque('plans.orientation', cible, motif)
    expect(ou).toEqual({ etape: 'toit', libelle: 'Tracer le toit', pan: 'Champ au sol 1', angle: 'orientation' })
    expect(cibleDuManque('plans.inclinaison', cible, motif.replace('l’orientation', 'l’inclinaison')).angle).toBe('inclinaison')
    expect(lienManque(1, { onglet: 'pente', pan: ou.pan, angle: ou.angle }))
      .toBe('/calepinage/1?onglet=pente&pan=Champ+au+sol+1&angle=orientation')
    expect(cibleDuManque('plans', cible, 'Aucun pan de ce calepinage ne porte de modules.')).toEqual({ etape: 'toit', libelle: 'Tracer le toit' })
    expect(lienManque(1, { onglet: 'pente' })).toBe('/calepinage/1?onglet=pente')
  })

  it('ACAL700 — la fiche produit d’une cible porte le champ servi ; sans champ, le lien nu', async () => {
    const { lienManque } = await import('../production/lienManque')
    expect(lienManque(1, { produit_id: 7, champ: 'vmp_v' })).toBe('/stock?produit=7&champ=vmp_v')
    expect(lienManque(1, { produit_id: 7, champ: '' })).toBe('/stock?produit=7')
  })
})

/* Lot 67 (point C) — un mot n'est jamais écrit en capitales pour insister ; seuls les sigles le sont. */
const motsEnCapitales = (texte) => Array.from(texte.matchAll(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu), (m) => m[0])

describe('Lot 67 (point C) — une correspondance à moitié remplie', () => {
  it('dit « son repère et l’identifiant » sans mot en capitales', () => {
    const motif = erreurTable('correspondances_nomenclature', { '': '12' })
    expect(motif).toContain('indiquez son repère et l’identifiant du produit')
    expect(motsEnCapitales(motif)).toEqual([])
  })
})

describe('D-ACAL-374 — le facteur d’émission du réseau se saisit avec les réglages', () => {
  const SAISI = exempleContrat('calepinage', 'calepinage_facteur_co2')
  const VIDE = exempleContrat('calepinage', 'calepinage_facteur_co2', 'exemple_vide')
  const champ = (cle) => screen.getByTestId(`facteur-co2-champ-${cle}`).querySelector('input')
  const monterCarte = async (servi) => {
    mocks.getParametres.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    mocks.facteurCo2.mockResolvedValue({ data: servi })
    rendre()
    await screen.findByTestId('facteur-co2-etat', {}, { timeout: 15000 })
  }
  const taper = (cle, valeur) => fireEvent.change(champ(cle), { target: { value: valeur } })

  it('sans saisie : champs vides, l’écran dit quoi renseigner, puis les trois partent ensemble', async () => {
    await monterCarte(VIDE)
    for (const cle of ['valeur_kg_kwh', 'date', 'source']) expect(champ(cle).value).toBe('')
    expect(screen.getByTestId('facteur-co2-etat')).toHaveTextContent('la valeur, sa date et sa source')
    mocks.enregistrerFacteurCo2.mockResolvedValue({ data: SAISI })
    taper('valeur_kg_kwh', SAISI.valeur_kg_kwh.replace('.', ','))
    taper('date', SAISI.date)
    taper('source', SAISI.source)
    fireEvent.click(screen.getByTestId('facteur-co2-enregistrer'))
    await screen.findByTestId('facteur-co2-message')
    expect(mocks.enregistrerFacteurCo2).toHaveBeenCalledWith(
      { valeur_kg_kwh: SAISI.valeur_kg_kwh, date: SAISI.date, source: SAISI.source },
      { suppressErrorToast: true },
    )
  })

  it('un refus du serveur se pose sous chaque champ nommé', async () => {
    await monterCarte(VIDE)
    mocks.enregistrerFacteurCo2.mockRejectedValue({ response: { data: documentContrat('calepinage', 'calepinage_facteur_co2').exemple_refus } })
    taper('valeur_kg_kwh', '0,5')
    fireEvent.click(screen.getByTestId('facteur-co2-enregistrer'))
    expect(await screen.findByTestId('facteur-co2-erreur-date')).toHaveTextContent('Indiquez la date')
    expect(screen.getByTestId('facteur-co2-erreur-source')).toHaveTextContent('Indiquez la source')
    expect(screen.queryByTestId('facteur-co2-erreur-valeur_kg_kwh')).not.toBeInTheDocument()
  })

  it('sans le droit : la valeur se lit, rien ne s’écrit', async () => {
    mocks.hasPermission.mockReturnValue(false)
    await monterCarte(SAISI)
    expect(champ('source').value).toBe(SAISI.source)
    expect(champ('source')).toBeDisabled()
    expect(screen.queryByTestId('facteur-co2-enregistrer')).not.toBeInTheDocument()
  })
})
