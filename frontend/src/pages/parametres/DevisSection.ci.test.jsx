import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* CIQ106 — Paramètres › Devis : forfaits des prestations C&I et bande
   interne prix/kWc (CIQ105), chacun avec sa source. Aucune valeur
   pré-remplie ; un montant sans source → erreur sous le champ Source ;
   enregistrer → rouvrir → enregistrer sans toucher = rien de modifié. */

vi.mock('../../api/ventesApi', () => ({
  default: {
    getVarianteConfig: vi.fn(() => Promise.resolve({ data: { variante_pct: '20.00' } })),
    setVarianteConfig: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

const { getPretDevisCi } = vi.hoisted(() => ({ getPretDevisCi: vi.fn() }))
vi.mock('../../api/stockApi', () => ({ default: { getPretDevisCi } }))

import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import DevisSection from './DevisSection'
import { searchSettings } from './rechercheReglages'
import viserChamp from './viserChamp'
import { formDevisBase } from '../../test/fixtures/devisSectionForm'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import ventesApi from '../../api/ventesApi'

// Par défaut : le contrat sans forfait ni erreur n'est pas servi (aide muette).
beforeEach(() => {
  getPretDevisCi.mockReset()
  getPretDevisCi.mockRejectedValue(new Error('500'))
})
afterEach(() => cleanup())

const store = configureStore({
  reducer: { auth: (s = { role: 'admin', role_nom: null }) => s },
})

const baseForm = formDevisBase({ forfaits_ci: {}, bande_prix_kwc_ci: null })

// Harnais à état : `setForm` réel, et chaque nouvel état est journalisé.
function rendre(formInitial = baseForm, props = {}) {
  const journal = []
  function Harnais() {
    const [form, setFormEtat] = useState(formInitial)
    const setForm = (fn) => setFormEtat((p) => {
      const suivant = typeof fn === 'function' ? fn(p) : fn
      journal.push(suivant)
      return suivant
    })
    return (
      <DevisSection form={form} set={vi.fn()} setForm={setForm} setPT={vi.fn()}
                    setPrefix={vi.fn()} setNumbering={vi.fn()}
                    numberingPreview={() => 'DEV-1'} canManageSensitive {...props} />
    )
  }
  render(<MemoryRouter><Provider store={store}><ThemeProvider><ConfirmProvider><Harnais /></ConfirmProvider></ThemeProvider></Provider></MemoryRouter>)
  return journal
}

const LIBELLES = {
  etudes_ingenierie: 'Études et ingénierie', pose_structure: 'Pose de la structure',
  pose_modules: 'Pose des modules', raccordement_ac: 'Raccordement AC',
  mise_en_service: 'Mise en service', dossier_raccordement: 'Dossier de raccordement',
  levage_acces: 'Levage et accès', transport_ci: 'Transport C&I',
}
// Réponse serveur dérivée de l'exemple du contrat : ses postes non-forfait sont
// gardés, les 8 forfaits sont posés selon `statuts` (défaut : absent).
function reponsePret(statuts) {
  const rep = reponseContrat('stock', 'pret_devis_ci')
  const autres = rep.data.postes.filter((p) => p.groupe !== 'prestation')
  const modele = rep.data.postes.find((p) => p.groupe === 'prestation')
  const forfaits = Object.keys(LIBELLES).map((cle) => {
    const statut = statuts[cle] ?? 'absent'
    return {
      ...modele, cle: `forfait:${cle}`, statut,
      libelle: `Prestation « ${LIBELLES[cle]} »`,
      articles: [],
      action: statut === 'a_completer'
        ? { texte: `Créer l'article « ${LIBELLES[cle]} » (sinon le forfait n'apparaît pas sur le devis)`, lien: '/stock' }
        : modele.action,
    }
  })
  return { data: { ...rep.data, postes: [...autres, ...forfaits] } }
}

describe('CCAT102 — état enregistré des prestations C&I', () => {
  it('forfaits absents comptés ; forfait réglé sans article = alerte + lien Stock', async () => {
    getPretDevisCi.mockResolvedValue(reponsePret({
      pose_modules: 'a_completer', transport_ci: 'ok', mise_en_service: 'ok',
      levage_acces: 'ok', dossier_raccordement: 'ok',
    }))
    rendre()
    const resume = await screen.findByTestId('prestations-ci-resume')
    expect(resume).toHaveTextContent('État enregistré : 3 prestations sur 8 à régler · 1 sans article au catalogue')
    const ligne = screen.getByTestId('prestation-ci-pose_modules')
    expect(ligne).toHaveTextContent(
      'aucun article « Pose des modules » au catalogue — le forfait n\'apparaîtrait pas sur le devis')
    expect(within(ligne).getByRole('link', { name: 'Créer l\'article en Stock' }))
      .toHaveAttribute('href', '/stock')
    // Les autres lignes ne portent pas l'alerte.
    expect(screen.queryByTestId('prestation-ci-transport_ci-sans-article')).toBeNull()
    expect(screen.queryByTestId('prestation-ci-pose_structure-sans-article')).toBeNull()
  })

  it('un seul forfait à régler : singulier', async () => {
    const tous = Object.fromEntries(Object.keys(LIBELLES).map((c) => [c, 'ok']))
    getPretDevisCi.mockResolvedValue(reponsePret({ ...tous, transport_ci: 'absent' }))
    rendre()
    expect(await screen.findByTestId('prestations-ci-resume'))
      .toHaveTextContent('État enregistré : 1 prestation sur 8 à régler')
  })

  it('tout réglé ⇒ « 8 prestations réglées »', async () => {
    const tous = Object.fromEntries(Object.keys(LIBELLES).map((c) => [c, 'ok']))
    getPretDevisCi.mockResolvedValue(reponsePret(tous))
    rendre()
    expect(await screen.findByTestId('prestations-ci-resume'))
      .toHaveTextContent('État enregistré : 8 prestations réglées')
    expect(screen.queryByRole('link', { name: 'Créer l\'article en Stock' })).toBeNull()
  })

  it('erreur API ⇒ aucun résumé, le formulaire fonctionne comme avant', async () => {
    const journal = rendre()
    await waitFor(() => expect(getPretDevisCi).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('prestations-ci-resume')).toBeNull()
    fireEvent.change(screen.getByLabelText('Transport commerce et industrie — Par panneau HT'), { target: { value: '9' } })
    expect(journal.at(-1).forfaits_ci.transport_ci.par_panneau_ht).toBe('9')
  })
})

describe('CIQ106 — prestations C&I et bande prix/kWc', () => {
  it("CCAT101 — le titre « Prestations C&I » porte l'ancre #prestations-ci", () => {
    rendre()
    const ancre = document.getElementById('prestations-ci')
    expect(ancre).not.toBeNull()
    expect(ancre).toHaveTextContent('Prestations commerce et industrie')
  })

  // CCAT103 — un bloc replié par prestation, dont la ligne dit les montants.
  it('une prestation par bloc fermé, qui dit ses montants ou « prix à renseigner »', () => {
    rendre({
      ...baseForm,
      forfaits_ci: { pose_modules: { fixe_ht: '5000', par_kwc_ht: '120.5', source: 'Offre' } },
    })
    const bloc = screen.getByTestId('prestations-ci')
    expect(within(bloc).getAllByTestId(/^prestation-ci-/)).toHaveLength(8)
    for (const ligne of within(bloc).getAllByTestId(/^prestation-ci-/)) {
      expect(ligne.querySelector('details').open).toBe(false)
    }
    expect(screen.getByTestId('prestation-ci-pose_modules').querySelector('summary'))
      .toHaveTextContent('Pose des modulesFixe 5000 DH, 120.5 DH par kWc')
    expect(screen.getByTestId('prestation-ci-transport_ci').querySelector('summary'))
      .toHaveTextContent('prix à renseigner')
    // Les ids historiques sont conservés.
    expect(document.getElementById('pe-ci-transport_ci-par_panneau_ht')).not.toBeNull()
    expect(document.getElementById('pe-ci-etudes_ingenierie-date')).not.toBeNull()
  })

  it('« À enregistrer » sur la ligne de la seule prestation changée', () => {
    rendre(baseForm, { formLu: baseForm })
    expect(screen.queryByText('À enregistrer')).toBeNull()
    fireEvent.change(screen.getByLabelText('Transport commerce et industrie — Fixe HT'), { target: { value: '900' } })
    const ligne = screen.getByTestId('prestation-ci-transport_ci')
    expect(within(ligne.querySelector('summary')).getByText('À enregistrer')).toBeInTheDocument()
    expect(screen.getAllByText('À enregistrer')).toHaveLength(1)
  })

  it('un refus du serveur ouvre le bloc de la prestation nommée et le dit', () => {
    rendre(baseForm, {
      profileError: { forfaits_ci: ['forfaits_ci.levage_acces : la source est obligatoire.'] },
    })
    const ligne = screen.getByTestId('prestation-ci-levage_acces')
    expect(ligne.querySelector('details').open).toBe(true)
    expect(within(ligne).getByTestId('erreur-forfaits_ci')).toHaveTextContent('source est obligatoire')
    expect(screen.getByTestId('prestation-ci-transport_ci').querySelector('details').open).toBe(false)
  })

  it('CCAT103 — intro du calcul du prix et effet de la bande prix/kWc', () => {
    rendre()
    expect(screen.getByText(/Prix d'une prestation = fixe \+ par kWc × puissance \+ par panneau × nombre de panneaux/))
      .toHaveTextContent(/une seule ligne « Installation clé en main » ; le détail reste sur le devis interne\./)
    expect(screen.getByText(/Hors de cette bande, le vendeur voit une alerte interne sur le devis ; jamais montré au client\./))
      .toBeInTheDocument()
  })

  it('CCAT103 — la saisie envoie la même forme forfaits_ci qu’avant (montant, source, date)', () => {
    const journal = rendre()
    fireEvent.change(screen.getByLabelText('Transport commerce et industrie — Par panneau HT'), { target: { value: '12.5' } })
    fireEvent.change(screen.getByLabelText('Transport commerce et industrie — source'), { target: { value: 'Offre transporteur' } })
    fireEvent.change(screen.getByLabelText('Transport commerce et industrie — date'), { target: { value: '2026-10-01' } })
    expect(journal.at(-1).forfaits_ci).toEqual({
      transport_ci: { par_panneau_ht: '12.5', source: 'Offre transporteur', date: '2026-10-01' },
    })
    expect(screen.getByLabelText('Transport commerce et industrie — Par panneau HT')).toHaveAttribute('step', 'any')
  })

  it('aucune valeur pré-remplie : chaque prestation est « prix à renseigner »', () => {
    rendre()
    const montant = screen.getByLabelText('Pose des modules — Fixe HT')
    expect(montant).toHaveValue(null)
    expect(montant).toHaveAttribute('step', 'any')
    expect(screen.getByLabelText('Pose des modules — source')).toHaveValue('')
    expect(screen.getAllByText('prix à renseigner')).toHaveLength(8)
    expect(screen.getByLabelText('Minimum HT / kWc')).toHaveValue(null)
    expect(screen.getByText(/Jamais imprimé au client/)).toBeInTheDocument()
  })

  it('saisir une prestation sans source → erreur sous le champ Source', () => {
    const journal = rendre()
    fireEvent.change(screen.getByLabelText('Pose des modules — Fixe HT'),
      { target: { value: '5000' } })
    expect(journal.at(-1).forfaits_ci.pose_modules.fixe_ht).toBe('5000')
    const source = screen.getByLabelText('Pose des modules — source')
    expect(source).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent(/Source obligatoire/)
    fireEvent.change(source, { target: { value: 'Devis sous-traitant' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('la bande prix/kWc sans source affiche aussi l’erreur', () => {
    rendre()
    fireEvent.change(screen.getByLabelText('Maximum HT / kWc'), { target: { value: '6000' } })
    expect(screen.getByLabelText('Bande prix/kWc — source'))
      .toHaveAttribute('aria-invalid', 'true')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = aucune modification', () => {
    // Profil tel que le serveur (CIQ105) le sert après enregistrement.
    const serveur = {
      ...baseForm,
      forfaits_ci: {
        pose_modules: {
          fixe_ht: '5000', par_kwc_ht: '120.5', par_panneau_ht: null,
          source: 'Devis sous-traitant', date: '2026-09-15',
        },
      },
      bande_prix_kwc_ci: {
        min_ht: '4000', max_ht: '6000', source: 'Trois offres', date: null,
      },
    }
    const journal = rendre(serveur)
    expect(screen.getByLabelText('Pose des modules — Fixe HT')).toHaveValue(5000)
    expect(screen.getByLabelText('Pose des modules — Par kWc HT')).toHaveValue(120.5)
    expect(screen.getByLabelText('Minimum HT / kWc')).toHaveValue(4000)
    expect(screen.queryByRole('alert')).toBeNull()
    // Rien n'a été touché : aucun nouvel état, donc rien de neuf à envoyer.
    expect(journal).toHaveLength(0)
  })
})

describe('Contrôle du prix au kWc et numérotation repliés', () => {
  const resume = (id) => document.getElementById(id).closest('details').querySelector('summary')

  it('fermés, leurs lignes disent les valeurs en cours', () => {
    rendre({
      ...baseForm,
      bande_prix_kwc_ci: { min_ht: '4000', max_ht: '6000', source: 'Offres' },
      doc_prefixes: { devis: 'DEV' },
    })
    expect(resume('pe-bande-ci-min_ht')).toHaveTextContent('De 4000 à 6000 DH HT par kWc')
    expect(resume('pe-prefixe-devis')).toHaveTextContent('DevisDEV, 4 chiffres, repart chaque mois')
    expect(resume('pe-prefixe-devis').closest('details').open).toBe(false)
  })

  it('« À enregistrer » sur la seule pièce changée', () => {
    const lu = { ...baseForm, doc_prefixes: { facture: 'FAC' } }
    rendre({ ...baseForm, doc_prefixes: { facture: 'FA' } }, { formLu: lu })
    expect(resume('pe-prefixe-facture')).toHaveTextContent('À enregistrer')
    expect(screen.getAllByText('À enregistrer')).toHaveLength(1)
  })

  it('un refus du serveur ouvre le bloc concerné', () => {
    rendre(baseForm, {
      profileError: {
        bande_prix_kwc_ci: ['bande_prix_kwc_ci : le minimum dépasse le maximum.'],
        doc_numbering: ['La largeur du numéro (« avoir ») va de 1 à 12 chiffres.'],
      },
    })
    expect(resume('pe-bande-ci-min_ht').closest('details').open).toBe(true)
    expect(screen.getByTestId('erreur-bande_prix_kwc_ci')).toHaveTextContent('minimum dépasse')
    expect(resume('pe-prefixe-avoir').closest('details').open).toBe(true)
    expect(resume('pe-prefixe-devis').closest('details').open).toBe(false)
  })
})

describe('La recherche des réglages ouvre le bloc qui range le champ', () => {
  it.each([
    ['pompage', 'gasoil', 'pe-repere-gasoil_litre-valeur'],
    ['pompage (heures)', 'heures de pompage', 'pe-pump-hours'],
    ['prestation', 'forfait pose des modules', 'pe-ci-pose_modules-fixe_ht'],
    ['contrôle du prix', 'bande de prix au kwc', 'pe-bande-ci-min_ht'],
    ['numérotation', 'préfixe facture', 'pe-prefixe-facture'],
  ])('%s', (_bloc, recherche, id) => {
    rendre()
    const { champs } = searchSettings(recherche).find(r => r.tab === 'devis')
    expect(champs[0]).toBe(`#${id}`)
    const vise = document.getElementById(id)
    expect(vise.closest('details').open).toBe(false)
    viserChamp(champs[0])
    expect(vise.closest('details').open).toBe(true)
  })
})

describe('Échéancier refusé : le bloc du marché s’ouvre', () => {
  const jalons = (pct) => [{ jalon: 'acompte', pct }, { jalon: 'solde', pct: 40 }]
  const form = { ...baseForm, payment_terms: { residentiel: jalons(130), agricole: jalons(60) } }
  const blocDe = (mode) => screen.getByTestId(`echeancier-${mode}`).querySelector('details')

  it.each([
    'Résidentiel, ligne 1 : le pourcentage va de 0 à 100.',
    'L\'échéancier du mode « Résidentiel » doit totaliser 100 % (total 170).',
  ])('%s', (message) => {
    rendre(form, { profileError: { payment_terms: [message] } })
    expect(blocDe('residentiel').open).toBe(true)
    expect(blocDe('agricole').open).toBe(false)
  })

  it('sans marché nommé, ouvre celui qui a été modifié', () => {
    rendre(form, {
      formLu: { ...form, payment_terms: { ...form.payment_terms, residentiel: jalons(60) } },
      profileError: { payment_terms: ['Valeur refusée.'] },
    })
    expect(blocDe('residentiel').open).toBe(true)
    expect(blocDe('agricole').open).toBe(false)
    expect(within(screen.getByTestId('echeancier-residentiel')).getByText('À enregistrer')).toBeInTheDocument()
  })
})

describe('AERR74 — variante de prix servie, jamais arrondie', () => {
  it('17.50 affichée 17,5, pas 18 ; rien à enregistrer tant que rien ne change', async () => {
    ventesApi.getVarianteConfig.mockResolvedValueOnce({ data: { variante_pct: '17.50' } })
    rendre()
    const champ = await screen.findByLabelText('% de variation par défaut des variantes')
    await waitFor(() => expect(champ).toHaveValue(17.5))
    expect(within(champ.parentElement).queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    fireEvent.change(champ, { target: { value: '18' } })
    fireEvent.change(champ, { target: { value: '17.5' } })
    expect(within(champ.parentElement).queryByRole('button', { name: 'Enregistrer' })).toBeNull()
  })

  it('changée entre-temps par quelqu’un d’autre : demande laquelle garder', async () => {
    ventesApi.setVarianteConfig.mockClear()
    rendre()
    const champ = await screen.findByLabelText('% de variation par défaut des variantes')
    await waitFor(() => expect(champ).toHaveValue(20))
    ventesApi.getVarianteConfig.mockResolvedValueOnce({ data: { variante_pct: '25.00' } })
    fireEvent.change(champ, { target: { value: '12' } })
    fireEvent.click(within(champ.parentElement).getByRole('button', { name: 'Enregistrer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(ventesApi.setVarianteConfig).not.toHaveBeenCalled()
    expect(champ).toHaveValue(12)
  })
})

describe('ADRG12 — % de variante réglé par le droit parametres_modifier', () => {
  function rendreAvec(auth) {
    const st = configureStore({ reducer: { auth: (s = auth) => s } })
    render(
      <MemoryRouter><Provider store={st}>
        <DevisSection form={baseForm} set={vi.fn()} setForm={vi.fn()} setPT={vi.fn()}
                      setPrefix={vi.fn()} setNumbering={vi.fn()}
                      numberingPreview={() => 'DEV-1'} canManageSensitive />
      </Provider></MemoryRouter>,
    )
  }

  it('Commercial responsable sans parametres_modifier : % de variante en lecture seule', async () => {
    ventesApi.setVarianteConfig.mockClear()
    rendreAvec({ role: 'responsable', role_nom: 'Commercial responsable', permissions: [] })
    const champ = await screen.findByLabelText('% de variation par défaut des variantes')
    await waitFor(() => expect(champ).toHaveValue(20))
    expect(champ).toHaveAttribute('readonly')
    expect(within(champ.parentElement).queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    expect(ventesApi.setVarianteConfig).not.toHaveBeenCalled()
  })

  it('un compte qui porte parametres_modifier modifie et enregistre', async () => {
    ventesApi.setVarianteConfig.mockClear()
    rendreAvec({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['ventes_voir', 'prix_vente_voir', 'parametres_modifier'] })
    const champ = await screen.findByLabelText('% de variation par défaut des variantes')
    await waitFor(() => expect(champ).toHaveValue(20))
    expect(champ).not.toHaveAttribute('readonly')
    fireEvent.change(champ, { target: { value: '12' } })
    fireEvent.click(within(champ.parentElement).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(ventesApi.setVarianteConfig).toHaveBeenCalledWith('12'))
  })
})

describe('TP-39 variante : le résultat reste près du bouton', () => {
  it('dit « Enregistré » après succès', async () => {
    rendre()
    const champ = await screen.findByLabelText('% de variation par défaut des variantes')
    await waitFor(() => expect(champ).toHaveValue(20))
    fireEvent.change(champ, { target: { value: '12' } })
    fireEvent.click(within(champ.parentElement).getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
  })
})
