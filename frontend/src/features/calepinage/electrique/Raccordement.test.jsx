/* CALX244 — le panneau « Raccordement réseau » de l'atelier.

   Ce qui est prouvé ici :
     1. les NEUF champs de la saisie sont demandés, et remplis avec ce que le
        serveur publie (exemple COMMITTÉ `calepinage_raccordement.json`,
        CALX205, relu par `node:fs` — jamais recopié à la main) ;
     2. les SIX verdicts sont rendus PAR LEUR CODE, jamais par leur position,
        et un verdict `omis` affiche le MOTIF du serveur — jamais une pastille
        « Conforme », jamais un chiffre à la place du motif ;
     3. une valeur `null` du bloc `calcul` rend un TIRET, jamais un `0` ;
     4. l'enregistrement poste les neuf clés (un champ vidé vaut `null`) et
        AFFICHE la réponse : aucun second appel de lecture n'est enchaîné ;
     5. un refus 400 pose le message SOUS le champ que le serveur NOMME, et le
        bandeau le nomme aussi (règle fondateur du 08/09/2026). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { champsOuverts } from '../../../test/fixtures/lectureSeule'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { lignesChute, provenanceLiaisonDc, saisiesNonComptees } from './resumeRaccordement'

const CONTRAT = documentContrat('calepinage', 'calepinage_raccordement')

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: { raccordement: vi.fn(), enregistrerRaccordement: vi.fn(), explications: vi.fn() },
  },
}))

import calepinageApi from '../../../api/calepinageApi'
import Raccordement from './Raccordement'
import { fermetureAtelier, motifFermeture } from '../conflitEcriture'
import { CHAMPS, corpsDeSaisie, erreursParChamp, libelleStatut } from './Raccordement.helpers'
import { documentContrat } from '../../../test/fixtures/contractSamples'
import { getApiError } from '../../../lib/apiError'
import { serveurRaccordement } from '../../../test/fixtures/serveurEntreeElectrique'
import { PAS_RETROUVE, SANS_REPONSE } from './ecritureElectrique'

const servir = (data) => {
  calepinageApi.calepinages.raccordement.mockResolvedValue({ data })
}

const rendre = () => render(
  <MemoryRouter><Raccordement calepinageId={12} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Raccordement (CALX244)', () => {
  it('demande les champs du contrat, et rien de plus', async () => {
    servir(CONTRAT.exemple)

    rendre()

    await screen.findByTestId('calx244-panneau')
    // Lot 69 (Y8) — des mots de vendeur, pas de développeur.
    expect(document.body).toHaveTextContent('Ce que votre contrat avec le distributeur impose')
    expect(document.body.textContent).not.toMatch(/côté écran|recopié/)
    expect(CHAMPS.map((c) => c.cle).sort())
      .toEqual(Object.keys(CONTRAT.exemple.saisie).sort())
    for (const { cle } of CHAMPS) {
      expect(document.getElementById(`calx244-champ-${cle}`)).not.toBeNull()
    }
  })

  it('remplit la saisie avec ce que le SERVEUR publie', async () => {
    servir(CONTRAT.exemple)

    rendre()

    await screen.findByTestId('calx244-panneau')
    expect(document.getElementById('calx244-champ-puissance_souscrite_kva').value)
      .toBe(String(CONTRAT.exemple.saisie.puissance_souscrite_kva))
    expect(document.getElementById('calx244-champ-source_cos_phi').value)
      .toBe(CONTRAT.exemple.saisie.source_cos_phi)
  })

  it('rend les SIX verdicts, lus par leur CODE', async () => {
    servir(CONTRAT.exemple)

    rendre()

    await screen.findByTestId('calx244-verdicts')
    for (const verdict of CONTRAT.exemple.verdicts) {
      expect(screen.getByTestId(`calx244-verdict-${verdict.code}`))
        .toBeInTheDocument()
      expect(screen.getByTestId(`calx244-detail-${verdict.code}`))
        .toHaveTextContent(verdict.detail.slice(0, 40))
    }
  })

  it('un verdict `omis` rend son MOTIF, jamais une pastille « Conforme »', async () => {
    servir(CONTRAT.exemple)
    const omis = CONTRAT.exemple.verdicts.find((v) => v.statut === 'omis')

    rendre()

    await screen.findByTestId('calx244-verdicts')
    const statut = screen.getByTestId(`calx244-statut-${omis.code}`)
    expect(statut).toHaveTextContent(libelleStatut('omis'))
    expect(statut.textContent).not.toContain(libelleStatut('ok'))
    expect(screen.getByTestId(`calx244-detail-${omis.code}`).textContent.trim())
      .not.toBe('')
  })

  it('état vide : aucune grandeur n’est rendue `0`, six verdicts omis', async () => {
    servir(CONTRAT.exemple_vide)

    rendre()

    await screen.findByTestId('calx244-calcul')
    for (const cle of ['elevation', 'marge', 'injectee', 'desequilibre']) {
      expect(screen.getByTestId(`calx244-${cle}`)).toHaveTextContent('—')
    }
    for (const verdict of CONTRAT.exemple_vide.verdicts) {
      expect(screen.getByTestId(`calx244-statut-${verdict.code}`))
        .toHaveTextContent(libelleStatut('omis'))
    }
  })

  it('ACAL1251 — l\'avertissement « dix fois l\'attendu » du contrat se lit sous le champ, la saisie reste', async () => {
    servir(CONTRAT.exemple_limite_saisie)
    rendre()
    await screen.findByTestId('calx244-formulaire')
    const avertissement = await screen.findByTestId('acal1251-avertissement-puissance_souscrite_kva')
    expect(avertissement).toHaveTextContent(CONTRAT.exemple_limite_saisie.avertissements[0].message)
    expect(screen.queryByTestId('calx244-erreur-puissance_souscrite_kva')).toBeNull()
  })

  it('ACAL1251 — sans avertissement servi, rien n\'est affiché sous le champ', async () => {
    servir(CONTRAT.exemple_vide)
    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.queryByTestId('acal1251-avertissement-puissance_souscrite_kva')).toBeNull()
  })

  it('poste les neuf clés et affiche la réponse, sans seconde lecture', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement
      .mockResolvedValue({ data: CONTRAT.exemple_limite_saisie })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.type(
      document.getElementById('calx244-champ-puissance_souscrite_kva'), '12')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => {
      expect(calepinageApi.calepinages.enregistrerRaccordement)
        .toHaveBeenCalledTimes(1)
    })
    const [, corps] = calepinageApi.calepinages
      .enregistrerRaccordement.mock.calls[0]
    expect(Object.keys(corps).sort())
      .toEqual(Object.keys(CONTRAT.exemple.saisie).sort())
    expect(corps.puissance_souscrite_kva).toBe('12')
    expect(corps.source_limite).toBeNull()
    // La réponse du POST est le raccordement recalculé : aucune relecture.
    expect(calepinageApi.calepinages.raccordement).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.getByTestId('calx244-marge')).not.toHaveTextContent('—')
    })
  })

  it('un refus nomme le champ : message SOUS lui et bandeau qui y renvoie', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 400, data: CONTRAT.refus_limite_sans_source },
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    const sousLeChamp = await screen.findByTestId('calx244-erreur-source_limite')
    expect(sousLeChamp)
      .toHaveTextContent(CONTRAT.refus_limite_sans_source.source_limite.slice(0, 40))
    expect(screen.getByTestId('calx244-bandeau'))
      .toHaveTextContent('Source de la limite')
    expect(document.getElementById('calx244-champ-source_limite'))
      .toHaveAttribute('aria-invalid', 'true')
  })

  it('le bandeau renvoie au champ fautif d’un clic', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 400, data: CONTRAT.refus_cos_phi_sans_source },
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await userEvent.click(await screen.findByTestId('calx244-aller-source_cos_phi'))
    expect(document.activeElement)
      .toBe(document.getElementById('calx244-champ-source_cos_phi'))
  })

  it('une lecture en panne le DIT, sans inventer un raccordement', async () => {
    calepinageApi.calepinages.raccordement.mockRejectedValue(new Error('boum'))

    rendre()

    // ACAL2075 — la phrase PARTAGÉE (delaiReseau.js) nomme la simulation et le geste, et « Réessayer » relance la lecture.
    expect((await screen.findByTestId('calx244-erreur')).textContent).toBe('La simulation n’a pas pu être lue : vérifiez la connexion puis réessayez.')
    expect(screen.queryByTestId('calx244-panneau')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.raccordement).toHaveBeenCalledTimes(2))
  })

  // R42-20 — une réponse 5xx n'est pas une connexion coupée : la phrase partagée accuse le serveur, jamais la connexion.
  it('une lecture refusée en 5xx dit l’erreur du serveur, pas la connexion, et garde « Réessayer »', async () => {
    calepinageApi.calepinages.raccordement.mockRejectedValue({ response: { status: 502, data: {} } })

    rendre()

    expect((await screen.findByTestId('calx244-erreur')).textContent)
      .toBe('La simulation n’a pas pu être lue : le serveur a rencontré une erreur ; réessayez dans un instant.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.raccordement).toHaveBeenCalledTimes(2))
  })

  // ACAL2117 — les QUATRE branches du message de lecture de la simulation (delaiReseau.js::messageLectureSimulation), lues
  // par le rendu réel de l'onglet : texte exact dans l'encadré d'erreur, puis « Réessayer » RELIT (2e appel du serveur).
  const SERVEUR = 'La simulation n’a pas pu être lue : le serveur a rencontré une erreur ; réessayez dans un instant.'
  const CONNEXION = 'La simulation n’a pas pu être lue : vérifiez la connexion puis réessayez.'
  const LENT = 'Calcul en cours… la lecture de la simulation prend plus de temps que prévu. '
    + 'Patientez un instant, puis cliquez sur « Réessayer ».'
  it.each([
    ['panne du serveur 5xx (500)', { response: { status: 500, data: {} } }, SERVEUR],
    ['réseau coupé (aucune réponse, aucun code)', Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }), CONNEXION],
    ['délai dépassé ECONNABORTED', Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }), LENT],
    ['délai dépassé ETIMEDOUT', Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }), LENT],
    ['refus servi 4xx (403)', { response: { status: 403, data: {} } }, CONNEXION],
  ])('ACAL2117 — lecture en échec : %s ⇒ texte exact et « Réessayer » relit', async (_nom, erreur, texte) => {
    calepinageApi.calepinages.raccordement.mockRejectedValue(erreur)

    rendre()

    expect((await screen.findByTestId('calx244-erreur')).textContent).toBe(texte)
    expect(screen.queryByTestId('calx244-panneau')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.raccordement).toHaveBeenCalledTimes(2))
  })
})

describe('Raccordement — plafond d’injection (ACAL156)', () => {
  it('poste les neuf champs et relit la saisie persistée : « utilisé par la simulation »', async () => {
    servir(CONTRAT.exemple_vide)
    const persistee = {
      ...CONTRAT.exemple,
      saisie: {
        ...CONTRAT.exemple.saisie,
        plafond_injection_kw: 3,
        plafond_injection_justification: 'Contrat de raccordement du site (essai)',
      },
    }
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValue({ data: persistee })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.queryByTestId('acal156-simulation-plafond_injection_kw')).toBeNull()
    await userEvent.type(document.getElementById('calx244-champ-plafond_injection_kw'), '3')
    await userEvent.type(
      document.getElementById('calx244-champ-plafond_injection_justification'),
      'Contrat de raccordement du site (essai)')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalledTimes(1))
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(Object.keys(corps).sort()).toEqual(Object.keys(CONTRAT.exemple.saisie).sort())
    expect(corps.plafond_injection_kw).toBe('3')
    // La saisie PERSISTÉE (réponse du serveur) est relue : le plafond porte sa mention.
    expect(await screen.findByTestId('acal156-simulation-plafond_injection_kw'))
      .toHaveTextContent('utilisé par la simulation')
    expect(screen.getByTestId('acal156-note-simulation')).toHaveTextContent('Production')
  })

  it('plafond sans justification refusé sous le champ', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 400, data: CONTRAT.refus_plafond_sans_justification },
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.type(document.getElementById('calx244-champ-plafond_injection_kw'), '3')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    expect(await screen.findByTestId('calx244-erreur-plafond_injection_justification'))
      .toHaveTextContent(CONTRAT.refus_plafond_sans_justification.plafond_injection_justification.slice(0, 40))
  })

  it('un champ vidé envoie null, jamais 0', async () => {
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValue({ data: CONTRAT.exemple_vide })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.clear(document.getElementById('calx244-champ-puissance_souscrite_kva'))
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(corps.puissance_souscrite_kva).toBeNull()
  })
})

describe('Raccordement — valeurs du lead (ACAL158)', () => {
  const PROPOSITION = CONTRAT.exemple.proposition_lead
  const vide = () => ({ ...CONTRAT.exemple_vide, proposition_lead: PROPOSITION })

  it('reprendre remplit sans enregistrer', async () => {
    servir(vide())

    rendre()
    await screen.findByTestId('acal158-proposition')
    expect(screen.getByTestId('acal158-source')).toHaveTextContent(PROPOSITION.source)
    await userEvent.click(screen.getByTestId('acal158-reprendre'))

    expect(document.getElementById('calx244-champ-puissance_souscrite_kva'))
      .toHaveValue(PROPOSITION.puissance_souscrite_kva)
    expect(document.getElementById('calx244-champ-phases')).toHaveValue(PROPOSITION.phases)
    // Rien n'est enregistré avant « Enregistrer ».
    expect(calepinageApi.calepinages.enregistrerRaccordement).not.toHaveBeenCalled()
  })

  it('saisie existante non écrasée : la proposition est lisible, sans bouton', async () => {
    servir({ ...CONTRAT.exemple, proposition_lead: { ...PROPOSITION, puissance_souscrite_kva: 99 } })

    rendre()
    await screen.findByTestId('acal158-proposition')
    expect(screen.queryByTestId('acal158-reprendre')).toBeNull()
    expect(document.getElementById('calx244-champ-puissance_souscrite_kva'))
      .toHaveValue(CONTRAT.exemple.saisie.puissance_souscrite_kva)
  })

  it('proposition nulle = pas de bouton', async () => {
    servir({ ...CONTRAT.exemple_vide, proposition_lead: null })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.queryByTestId('acal158-proposition')).toBeNull()
    expect(screen.queryByTestId('acal158-reprendre')).toBeNull()
  })

  it('après « Reprendre » puis « Enregistrer », le corps posté porte les valeurs du lead', async () => {
    servir(vide())
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValue({ data: CONTRAT.exemple })

    rendre()
    await userEvent.click(await screen.findByTestId('acal158-reprendre'))
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalledTimes(1))
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(corps.puissance_souscrite_kva).toBe(PROPOSITION.puissance_souscrite_kva)
    expect(corps.phases).toBe(PROPOSITION.phases)
  })
})

describe('Raccordement — régime 82-21 et injection (ACAL784)', () => {
  it('les deux lignes se lisent sur l’exemple du contrat, avec le voyant au-delà du plafond', async () => {
    servir(CONTRAT.exemple)

    rendre()

    const regime = await screen.findByTestId('acal784-regime')
    expect(regime.textContent).toBe(
      "Régime 82-21 : Déclaration — puissance retenue 8 kW, celle de l'onduleur",
    )
    expect(screen.getByTestId('acal784-injection').textContent)
      .toContain('Injection simulée : 35 % de la production annuelle ; plafond légal 20 %')
    expect(screen.getByTestId('acal784-voyant')).toBeTruthy()
    expect(screen.getByTestId('acal784-avertissement').textContent)
      .toBe(CONTRAT.exemple.injection.avertissement)
  })

  it('sans dépassement, aucun voyant ni avertissement', async () => {
    servir({ ...CONTRAT.exemple, injection: { ...CONTRAT.exemple.injection, depasse: false, avertissement: null } })

    rendre()

    await screen.findByTestId('acal784-injection')
    expect(screen.queryByTestId('acal784-voyant')).toBeNull()
    expect(screen.queryByTestId('acal784-avertissement')).toBeNull()
  })

  it('sans simulation : le motif du serveur ; régime à qualifier : puissance inconnue', async () => {
    servir(CONTRAT.exemple_vide)

    rendre()

    expect((await screen.findByTestId('acal784-regime')).textContent)
      .toBe('Régime à qualifier : puissance du site inconnue')
    expect(screen.getByTestId('acal784-injection').textContent)
      .toBe(CONTRAT.exemple_vide.injection_motif)
  })

  it('un bloc sans régime ni injection ne rend aucune ligne', async () => {
    const { regime, injection, injection_motif: motif, ...ancien } = CONTRAT.exemple
    expect([regime, injection, motif]).not.toContain(undefined)
    servir(ancien)

    rendre()

    await screen.findByTestId('calx244-panneau')
    expect(screen.queryByTestId('acal784-regime-injection')).toBeNull()
  })
})

describe('Fonctions pures (CALX244)', () => {
  it('erreursParChamp retire le préfixe que le serveur pose', () => {
    expect(erreursParChamp(CONTRAT.refus_limite_sans_source))
      .toEqual({ source_limite: CONTRAT.refus_limite_sans_source.source_limite })
    expect(erreursParChamp({ 'raccordement.phases': 'x' })).toEqual({ phases: 'x' })
  })

  it('corpsDeSaisie rend `null` pour un champ vidé, jamais une chaîne vide', () => {
    const corps = corpsDeSaisie({ phases: '3', source_limite: '' })
    expect(corps.phases).toBe('3')
    expect(corps.source_limite).toBeNull()
    expect(corps.cos_phi_impose).toBeNull()
  })

  it('libelleStatut NOMME un statut inconnu plutôt que de le taire', () => {
    expect(libelleStatut('inconnu')).toContain('inconnu')
  })
})

describe('Raccordement (ACAL874) — le « ? » des grandeurs électriques', () => {
  it('l’élévation de tension porte un « ? » dont la phrase contient la valeur servie', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const { remplirPhrase } = await import('../commun/useExplications')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: registre } })
    servir(CONTRAT.exemple)
    rendre()
    await screen.findByTestId('calx244-panneau')
    const cles = ['elevation_tension', 'marge_limite', 'puissance_injectee', 'desequilibre_phases']
    for (const cle of cles) {
      expect(document.querySelector(`[data-grandeur="electrique.${cle}"]`)).not.toBeNull()
    }
    await userEvent.click(document.querySelector('[data-grandeur="electrique.elevation_tension"]'))
    const entree = registre.find((e) => e.cle === 'electrique.elevation_tension')
    const phrase = remplirPhrase(entree, CONTRAT.exemple)
    expect(phrase).toContain('0,82 %')
    expect(phrase).toContain('limite du gestionnaire de réseau')
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })
})

describe('Raccordement (ACAL874) — le « ? » de la marge, rendu', () => {
  it('cliquer le « ? » de la marge affiche la phrase avec l’écart et la limite servis', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: registre } })
    servir({
      ...CONTRAT.exemple,
      saisie: { ...CONTRAT.exemple.saisie, limite_elevation_pct: 3 },
      calcul: { ...CONTRAT.exemple.calcul, ecart_limite_pct: 2.18 },
    })
    rendre()
    await screen.findByTestId('calx244-panneau')
    await userEvent.click(document.querySelector('[data-grandeur="electrique.marge_limite"]'))
    expect(await screen.findByText(/limite saisie pour ce raccordement \(3 %\) : 2,18 %/)).toBeInTheDocument()
  })
})

describe('Raccordement — le « ? » de la marge lit la limite enregistrée', () => {
  it('la phrase de la marge cite la limite saisie, jamais « valeur non publiée » ni « sans limite »', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const { remplirPhrase } = await import('../commun/useExplications')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    const entree = registre.find((e) => e.cle === 'electrique.marge_limite')
    // L'exemple du contrat ne porte ni limite ni écart : le cas « limite saisie » est bâti
    // sur une COPIE (le fichier du contrat partagé n'est pas touché).
    const avecLimite = {
      ...CONTRAT.exemple,
      saisie: { ...CONTRAT.exemple.saisie, limite_elevation_pct: 3 },
      calcul: { ...CONTRAT.exemple.calcul, ecart_limite_pct: 2.18 },
    }
    const phrase = remplirPhrase(entree, avecLimite)
    expect(phrase).toContain('(3 %)')
    expect(phrase).toContain('2,18 %')
    expect(phrase).not.toContain('valeur non publiée')
    expect(entree.geste).not.toMatch(/^Sans limite saisie/)
  })
})

describe('Raccordement — limites du distributeur (ACAL830)', () => {
  it('16 A, une plage 16-18 h, soutirage 6 kW : corps posté, kW converti rendu, refus sous le champ', async () => {
    servir(CONTRAT.exemple_vide)
    const persistee = {
      ...CONTRAT.exemple,
      saisie: {
        ...CONTRAT.exemple.saisie,
        plafond_injection_a: 16,
        plages_plafond_injection: [{ debut_h: 16, fin_h: 18, plafond_kw: 2 }],
      },
      calcul: {
        ...CONTRAT.exemple.calcul,
        plafond_injection_kw_converti: 11.085,
        plafond_injection_conversion: 'Monophasé : 230 V × 16 A',
      },
    }
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValueOnce({ data: persistee })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.getByTestId('acal830-limites')).not.toHaveAttribute('open')
    await userEvent.type(document.getElementById('calx244-champ-plafond_injection_a'), '16')
    await userEvent.click(screen.getByTestId('acal830-ajouter-plage'))
    const plages = screen.getByTestId('acal830-plages')
    const cases = plages.querySelectorAll('input')
    await userEvent.type(cases[0], '16')
    await userEvent.type(cases[1], '18')
    await userEvent.type(cases[2], '2')
    await userEvent.type(document.getElementById('calx244-champ-plafond_soutirage_kw'), '6')
    await userEvent.type(document.getElementById('calx244-champ-plafond_soutirage_justification'), 'Contrat (essai)')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalledTimes(1))
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(Object.keys(corps).sort()).toEqual(Object.keys(CONTRAT.exemple.saisie).sort())
    expect(corps.plafond_injection_a).toBe('16')
    expect(corps.plages_plafond_injection).toEqual([{ debut_h: 16, fin_h: 18, plafond_kw: 2 }])
    expect(corps.plafond_soutirage_kw).toBe('6')
    expect(await screen.findByTestId('acal830-conversion')).toHaveTextContent('Monophasé : 230 V × 16 A')
    expect(screen.getByTestId('acal830-conversion').textContent).toMatch(/= 11,085\s?kW/)

    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValueOnce({
      response: { status: 400, data: { 'raccordement.plages_plafond_injection[0]': 'Cette plage chevauche une autre plage.' } },
    })
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))
    expect(await screen.findByTestId('calx244-erreur-plages_plafond_injection[0]'))
      .toHaveTextContent('chevauche')
    // Règle du fondateur (lot 22) : le bouton nomme la plage en français, jamais la clé du serveur.
    const bouton = screen.getByTestId('calx244-aller-plages_plafond_injection[0]')
    expect(bouton).toHaveTextContent('Plage horaire 1 du plafond d’injection')
    expect(screen.getByTestId('calx244-bandeau').textContent).not.toMatch(/plages_plafond_injection/)
    // ACAL2062 — l'alerte flottante (formateur commun) nomme la plage avec le MÊME libellé que le bandeau.
    const config = calepinageApi.calepinages.enregistrerRaccordement.mock.calls.at(-1)[2]
    const refus = { config: { url: '/calepinage/calepinages/12/raccordement/', ...config },
      response: { status: 400, data: { 'plages_plafond_injection[0]': ['Cette plage chevauche une autre plage.'] } } }
    expect(getApiError(refus).message).toBe('Plage horaire 1 du plafond d’injection : Cette plage chevauche une autre plage.')
  })

  it('lot22 — un refus qui ne nomme aucun champ (permission) : « un champ du raccordement » + la phrase, jamais la clé ni « [object Object] »', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 403, data: {
        detail: 'Vous n’avez pas la permission d’enregistrer ce raccordement.',
        error: { code: 'permission_denied', message: 'x', fields: {}, request_id: 'r-1' },
      } },
    })
    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    const bandeau = await screen.findByTestId('calx244-bandeau')
    expect(bandeau).toHaveTextContent('un champ du raccordement')
    expect(bandeau).toHaveTextContent('Vous n’avez pas la permission d’enregistrer ce raccordement.')
    expect(bandeau.textContent).not.toMatch(/detail|object Object|error/)
  })

  it('lot22 — un refus sans corps lisible dit la phrase générale dans le bandeau, sans « raccordement : »', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({ response: { status: 400 } })
    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    const bandeau = await screen.findByTestId('calx244-bandeau')
    expect(bandeau).toHaveTextContent('le serveur n’a pas accepté la saisie')
    expect(bandeau.textContent).not.toMatch(/raccordement\s*:/)
  })

  it('aucune plage ni valeur : null postés, section repliée ; la quatrième plage est refusée par le bouton masqué', async () => {
    servir(CONTRAT.exemple_vide)
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValue({ data: CONTRAT.exemple_vide })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(corps.plages_plafond_injection).toBeNull()
    expect(corps.plafond_injection_a).toBeNull()
    for (let i = 0; i < 3; i += 1) await userEvent.click(screen.getByTestId('acal830-ajouter-plage'))
    expect(screen.queryByTestId('acal830-ajouter-plage')).toBeNull()
  })
})

describe('Raccordement — limitation de l’injection (ACAL1188)', () => {
  // Micro-onduleurs + plafond 0 kW : le sixième verdict, tel que le serveur le prononce
  // (libellés et phrases de services/raccordement.py::_verdict_limitation_injection).
  const verdictSix = (statut, detail) => CONTRAT.exemple.verdicts.map((v) => (
    v.code === 'limitation_injection' ? { ...v, statut, detail, source: 'saisie — dispositif_limitation_injection' } : v))
  const micro = (dispositif, statut, detail) => ({
    ...CONTRAT.exemple,
    saisie: { ...CONTRAT.exemple.saisie, plafond_injection_kw: 0, dispositif_limitation_injection: dispositif },
    verdicts: verdictSix(statut, detail),
  })
  const DETAIL_ALERTE = 'Des micro-onduleurs ne limitent pas l’injection d’eux-mêmes : déclarez le dispositif qui tient ce plafond.'

  it('le sixième verdict est rendu avec son intitulé, « À surveiller » et sa phrase', async () => {
    servir(micro(null, 'alerte', DETAIL_ALERTE))

    rendre()

    await screen.findByTestId('calx244-verdicts')
    expect(screen.getByTestId('calx244-verdict-limitation_injection')).toHaveTextContent('Limitation de l\'injection')
    expect(screen.getByTestId('calx244-statut-limitation_injection')).toHaveTextContent('À surveiller')
    expect(screen.getByTestId('calx244-detail-limitation_injection')).toHaveTextContent('déclarez le dispositif')
  })

  it('ACAL1188 — le badge du sixième verdict porte le ton « warning » de TONS_STATUT (alerte)', async () => {
    servir(micro(null, 'alerte', DETAIL_ALERTE))

    rendre()

    const badge = await screen.findByTestId('calx244-statut-limitation_injection')
    expect(badge.className).toContain('bg-warning')
    expect(badge.className).not.toContain('bg-success')
  })

  it('ACAL1188 — le champ « Dispositif qui limite l’injection » suit « Plafond d’injection », dans le pli des limites', async () => {
    servir(micro(null, 'alerte', DETAIL_ALERTE))

    rendre()
    await screen.findByTestId('calx244-formulaire')

    const champDispositif = screen.getByLabelText('Dispositif qui limite l’injection')
    expect(champDispositif.id).toBe('calx244-champ-dispositif_limitation_injection')
    const champPlafond = document.getElementById('calx244-champ-plafond_injection_kw')
    expect(champPlafond.compareDocumentPosition(champDispositif) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByTestId('acal830-limites')).toContainElement(champDispositif)
  })

  it('ACAL1188 — l’alerte « À surveiller » ouvre le pli des limites et rend le champ dispositif visible ; sans alerte il reste fermé', async () => {
    servir(micro(null, 'alerte', DETAIL_ALERTE))
    const { unmount } = rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.getByTestId('acal830-limites').open).toBe(true)
    expect(document.getElementById('calx244-champ-dispositif_limitation_injection').closest('details').open).toBe(true)
    unmount()

    servir({ ...CONTRAT.exemple, verdicts: verdictSix('omis', 'aucun plafond d’injection n’est saisi.') })
    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.getByTestId('acal830-limites').open).toBe(false)
  })

  it('l’erreur du serveur s’affiche sous le champ dispositif', async () => {
    servir(micro(null, 'omis', 'sans plafond.'))
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 400, data: { 'raccordement.dispositif_limitation_injection': 'Dispositif non valide.' } },
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.click(screen.getByText(/Limites imposées par le distributeur/))
    await userEvent.type(document.getElementById('calx244-champ-dispositif_limitation_injection'), 'x')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    expect(await screen.findByTestId('calx244-erreur-dispositif_limitation_injection'))
      .toHaveTextContent('Dispositif non valide.')
  })

  it('ACAL1188 — un refus 409 sur le dispositif ouvre le pli expert et y place le focus', async () => {
    servir(micro(null, 'omis', 'sans plafond.'))
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue({
      response: { status: 409, data: { 'raccordement.dispositif_limitation_injection': 'Dispositif requis.' } },
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    expect(screen.getByTestId('acal830-limites').open).toBe(false)
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await screen.findByTestId('calx244-erreur-dispositif_limitation_injection')
    expect(screen.getByTestId('acal830-limites').open).toBe(true)
    expect(document.activeElement).toBe(document.getElementById('calx244-champ-dispositif_limitation_injection'))
  })

  it('taper un dispositif puis enregistrer passe le verdict à « Conforme »', async () => {
    servir(micro(null, 'alerte', DETAIL_ALERTE))
    calepinageApi.calepinages.enregistrerRaccordement.mockResolvedValue({
      data: micro('Passerelle de limitation', 'ok',
        'un plafond d’injection est saisi sur des micro-onduleurs ; dispositif déclaré : Passerelle de limitation.'),
    })

    rendre()
    await screen.findByTestId('calx244-formulaire')
    await userEvent.type(document.getElementById('calx244-champ-dispositif_limitation_injection'), 'Passerelle de limitation')
    await userEvent.click(screen.getByTestId('calx244-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerRaccordement).toHaveBeenCalledTimes(1))
    const [, corps] = calepinageApi.calepinages.enregistrerRaccordement.mock.calls[0]
    expect(corps.dispositif_limitation_injection).toBe('Passerelle de limitation')
    await waitFor(() => expect(screen.getByTestId('calx244-statut-limitation_injection')).toHaveTextContent('Conforme'))
  })
})

describe('Raccordement — branchement monophasé (Lot 20)', () => {
  const MOTIF = 'Branchement monophasé : pas de déséquilibre entre phases à vérifier'

  it('le « ? » du déséquilibre dit le motif servi, jamais « valeur non publiée » seule', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: registre } })
    servir({
      ...CONTRAT.exemple,
      saisie: { ...CONTRAT.exemple.saisie, phases: 1 },
      calcul: { ...CONTRAT.exemple.calcul, desequilibre_pct: null },
      verdicts: CONTRAT.exemple.verdicts.map((v) => (v.code === 'desequilibre_phases'
        ? { ...v, statut: 'omis', detail: MOTIF } : v)),
    })

    rendre()

    await screen.findByTestId('calx244-panneau')
    expect(screen.getByTestId('calx244-desequilibre')).toHaveTextContent('—')
    expect(screen.getByTestId('calx244-detail-desequilibre_phases')).toHaveTextContent(MOTIF)
    await userEvent.click(await waitFor(() => {
      const bouton = document.querySelector('[data-grandeur="electrique.desequilibre_phases"]')
      expect(bouton).not.toBeNull()
      return bouton
    }))
    const bulle = await screen.findByRole('dialog')
    expect(bulle).toHaveTextContent(MOTIF)
    expect(bulle.textContent).not.toContain('valeur non publiée')
    expect(bulle.textContent).not.toContain('Répartissez les onduleurs')
  })
})

/* Liaison DC tracée (suite ACAL1317) — la provenance de la longueur que la simulation compte, lue sur le fragment
   COMMITTÉ du contrat (`calepinage_resultat.json` › `liaison_dc_tracee`), jamais sur une charge inventée. */
describe('provenanceLiaisonDc — quelle longueur la simulation compte', () => {
  const servi = () => structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'liaison_dc_tracee'))

  const parts = ' : 3 m module le plus éloigné → départ du tracé « chA » (plan) + 19 m tracé « chA » jusqu\'à '
    + 'l\'onduleur « eq1 », à plat (plan) + 6 m descente verticale (saisie)'

  it('tracé + descente saisie (le tracé tel que l’atelier l’écrit) : la longueur comptée, ses parts et leur source', () => {
    // 28 m servis = 3 m dans le pan + 19 m de tracé (la pastille) + 6 m de descente : jamais la pastille seule.
    // Sans simulation fraîche servie (le fragment n'en porte pas), c'est la PROCHAINE qui comptera.
    expect(provenanceLiaisonDc(servi())).toBe('La simulation comptera 28 m (tracé du plan et longueurs saisies — une '
      + `longueur saisie l’emporte sur le plan)${parts}`)
    expect(provenanceLiaisonDc({ ...servi(), simule: true, simulation_perimee: false }))
      .toMatch(/^La simulation compte 28 m \(/)
  })

  it('plan seul, longueurs saisies, aucune longueur, ou rien de servi', () => {
    const plan = servi()
    plan.longueurs.source_dc = 'trace'
    expect(provenanceLiaisonDc(plan)).toBe(`La simulation comptera 28 m (relevée sur le plan)${parts}`)
    const saisie = servi()
    saisie.longueurs.source_dc = 'saisie'
    expect(provenanceLiaisonDc(saisie)).toBe(`La simulation comptera 28 m (longueurs saisies)${parts}`)
    const defaut = servi()
    defaut.longueurs = { dc: null, ac: null, source_dc: 'defaut' }
    expect(provenanceLiaisonDc(defaut))
      .toBe('Longueur inconnue de la simulation : la perte de ce câble y est supposée, ou non comptée')
    const inconnue = servi()
    inconnue.longueurs.source_dc = 'toString'
    expect(provenanceLiaisonDc(inconnue)).toBeNull()
    expect(provenanceLiaisonDc({ troncons: servi().troncons })).toBeNull()
    expect(provenanceLiaisonDc(null)).toBeNull()
  })
})

/* P102-03 — la chute de tension avec la longueur qui l'a donnée, et la longueur saisie qui ne compte pas encore. */
describe('lignesChute / saisiesNonComptees — fragment committé `longueurs_saisies_non_comptees`', () => {
  const servi = () => structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'longueurs_saisies_non_comptees'))

  it('la chute, sa longueur, sa section, et le seuil servi dépassé', () => {
    const r = servi()
    expect(lignesChute(r)).toEqual([{ cle: 'W1', texte: 'Courant continu (panneaux → onduleur) : 1,62 % sur 28 m, câble 6 mm²',
      ecart: 'au-dessus de la cible de 1,5 %' }])
    r.cables[0].chute_tension_pct = 3.2
    expect(lignesChute(r)[0].ecart).toBe('au-dessus du maximum de 3 %')
    r.cables[0].chute_tension_pct = 1.5
    expect(lignesChute(r)[0].ecart).toBeNull()
  })

  it('longueur inconnue ou rien de servi : aucune ligne, jamais « 0,00 % »', () => {
    const r = servi()
    Object.assign(r.cables[0], { longueur_m: 0, chute_tension_pct: 0 })
    expect(lignesChute(r)).toEqual([])
    expect(lignesChute(null)).toEqual([])
    expect(saisiesNonComptees({ longueurs: {} })).toEqual([])
  })

  it('la longueur saisie et la longueur utilisée viennent de la phrase servie', () => {
    expect(saisiesNonComptees(servi())[0].phrase).toContain('longueur saisie : 80,0 m ; longueur utilisée : aucune')
  })
})

describe('Raccordement — deux onglets (lot 69)', () => {
  const champ = (cle) => document.getElementById(`calx244-champ-${cle}`)
  const ouvrir = async () => {
    const serveur = serveurRaccordement(calepinageApi.calepinages, CONTRAT.exemple, CONTRAT.exemple.saisie)
    rendre()
    await screen.findByTestId('calx244-panneau')
    return serveur
  }

  it('champs différents : la valeur de l’autre onglet reste, la mienne est enregistrée', async () => {
    const { etat, ecrireAilleurs } = await ouvrir()
    ecrireAilleurs({ puissance_souscrite_kva: 18 })
    fireEvent.change(champ('tension_nominale_v'), { target: { value: '380' } })
    fireEvent.click(screen.getByTestId('calx244-enregistrer'))
    await waitFor(() => expect(String(etat.entree.tension_nominale_v)).toBe('380'))
    expect(etat.entree.puissance_souscrite_kva).toBe(18)
  })

  it('le même champ : rien n’est écrasé, l’écran montre les deux valeurs', async () => {
    const { etat, ecrireAilleurs } = await ouvrir()
    ecrireAilleurs({ puissance_souscrite_kva: 18 })
    fireEvent.change(champ('puissance_souscrite_kva'), { target: { value: '9' } })
    fireEvent.click(screen.getByTestId('calx244-enregistrer'))
    expect(await screen.findByTestId('acal153-conflit')).toHaveTextContent('18 enregistré, 9 saisi ici')
    expect(etat.entree.puissance_souscrite_kva).toBe(18)
  })

  // Lot 80 — sans réponse, l'écran ne sait pas si c'est refusé : la phrase seule, jamais « à corriger : un champ ».
  it.each([
    ['la relecture échoue aussi', true, SANS_REPONSE],
    ['relu : pas enregistré', false, PAS_RETROUVE],
  ])('délai dépassé, %s : une seule phrase, sans intitulé de refus', async (_cas, coupee, phrase) => {
    await ouvrir()
    calepinageApi.calepinages.enregistrerRaccordement.mockRejectedValue(
      Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }))
    if (coupee) calepinageApi.calepinages.raccordement.mockRejectedValue(new Error('coupé'))
    fireEvent.change(champ('tension_nominale_v'), { target: { value: '380' } })
    fireEvent.click(screen.getByTestId('calx244-enregistrer'))
    const bandeau = await screen.findByTestId('calx244-bandeau')
    expect(bandeau.textContent).toBe(phrase)
    expect(screen.getAllByRole('alert')).toEqual([bandeau])
  })

  it('délai dépassé, texte tapé avec une espace finale : le serveur l’a rangé sans elle, c’est enregistré', async () => {
    const { etat, ecrireAilleurs } = await ouvrir()
    calepinageApi.calepinages.enregistrerRaccordement.mockImplementation(async (_id, corps) => {
      ecrireAilleurs({ source_limite: corps.source_limite.trim() })
      throw Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
    })
    fireEvent.change(champ('source_limite'), { target: { value: 'Contrat du distributeur ' } })
    fireEvent.click(screen.getByTestId('calx244-enregistrer'))
    await waitFor(() => expect(champ('source_limite')).toHaveValue('Contrat du distributeur'))
    expect(etat.entree.source_limite).toBe('Contrat du distributeur')
    expect(screen.queryByTestId('calx244-bandeau')).toBeNull()
  })
})

it('lecture seule (lot 69) : aucun champ du raccordement ne se modifie, limites du distributeur comprises', async () => {
  serveurRaccordement(calepinageApi.calepinages, CONTRAT.exemple, CONTRAT.exemple.saisie)
  render(<MemoryRouter><Raccordement calepinageId={12} lectureSeule /></MemoryRouter>)
  expect(champsOuverts(await screen.findByTestId('calx244-formulaire'))).toEqual([])
})

it('FERMETURE — le bouton fermé dit la raison de l’atelier, pas « conception figée » hors devis figé', async () => {
  serveurRaccordement(calepinageApi.calepinages, CONTRAT.exemple, CONTRAT.exemple.saisie)
  const fermeture = fermetureAtelier({ variante: { id: 1 } })
  render(<MemoryRouter><Raccordement calepinageId={12} lectureSeule fermeture={fermeture} /></MemoryRouter>)
  await screen.findByTestId('calx244-formulaire')
  expect(screen.getByTestId('calx244-enregistrer')).toHaveAttribute('title', motifFermeture(fermeture))
})
