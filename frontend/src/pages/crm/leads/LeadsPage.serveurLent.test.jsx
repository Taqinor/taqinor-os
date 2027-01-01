// Nouveau fichier car : LeadsPage.parcours.test.jsx dépassait 2 000 lignes (garde FICHIER_MUR) ; le bloc
// « un geste suit son lead » en sort tel quel.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE } from '../../../features/crm/stages'
import { RAISONS_FROID } from '../../../features/crm/raisonsFroid'
import crmApi from '../../../api/crmApi'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import { dnd } from '../../../test/dndCapte'
import {
  LISTE, lead, monter, attendreLead, attendreCarte, VUE_LISTE_, barreMasse, coche, colonne, installerCadreLeadsPage,
} from '../../../test/leadsPageHarness'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

vi.mock('@dnd-kit/core', async (charger) => (await import('../../../test/dndCapte')).dndKitCapte(charger))

installerCadreLeadsPage()

const [PREMIERE] = PIPELINE_STAGES

/* Le geste vise SON lead et la liste DEMANDÉE, même si le serveur traîne :
   chaque réponse est figée au départ de la requête, puis retenue par sa porte. */
// L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
beforeEach(() => {
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
})

describe('LeadsPage — un geste suit son lead et la liste demandée quand le serveur traîne', () => {
  const [, SECONDE, TROISIEME] = PIPELINE_STAGES
  const porte = () => {
    let ouvrir
    const attente = new Promise((resolve) => { ouvrir = resolve })
    return { attente, ouvrir: () => act(async () => { ouvrir() }) }
  }
  let fiches
  let portes
  const ranger = (id, plus) => {
    fiches.set(id, { ...fiches.get(id), ...plus })
    return { ...fiches.get(id) }
  }
  const serveur = (...liste) => {
    installerShimsJsdom({ pointerCapture: true })
    fiches = new Map(liste.map((l) => [l.id, l]))
    portes = {}
    const repondre = async (quoi, data) => {
      await portes[quoi]?.attente
      return { data }
    }
    crmApi.getLead.mockImplementation((id) => repondre('fiche', { ...fiches.get(id) }))
    crmApi.getLeads.mockImplementation(({ archived }) => {
      const results = [...fiches.values()]
        .filter((l) => archived === 'all' || l.is_archived === (archived === 'only'))
      return repondre('liste', { ...LISTE, count: results.length, results, next: null })
    })
    // Comme le vrai serveur : la réponse du PATCH porte la touche lue AVANT l'écriture ; le Froid l'annule.
    crmApi.updateLead.mockImplementation((id, { stage }) => {
      const { prochaine_touche_at, touche_en_retard } = fiches.get(id)
      const froid = stage === COLD_STAGE ? { prochaine_touche_at: null, touche_en_retard: false } : {}
      return repondre('etape', { ...ranger(id, { stage, ...froid }), prochaine_touche_at, touche_en_retard })
    })
    crmApi.bulkLeads.mockImplementation(async ({ ids, action, stage }) => {
      ids.forEach((id) => ranger(id, action === 'set_stage' ? { stage } : { is_archived: action === 'archive' }))
      return { data: { updated: ids.length, unchanged: 0, skipped: [] } }
    })
  }
  afterEach(() => {
    vi.useRealTimers()
    for (const nom of ['getLead', 'getLeads', 'updateLead', 'bulkLeads', 'getDoublons', 'mergeLeads', 'createLead']) crmApi[nom].mockReset()
  })
  const bouton = (nom) => screen.queryByRole('button', { name: nom })
  const nomLie = (nom) => screen.queryByRole('link', { name: nom })
  // Fiche ouverte, le reste de la page est masqué aux rôles : la ligne se lit par son texte.
  const ligne = (nom) => screen.getByText(nom, { selector: 'tr a .lv-nom-texte' }).closest('tr')
  const reposer = (ms = 60) => act(() => new Promise((resolve) => { setTimeout(resolve, ms) }))
  const etapeAuTableau = async (vers) => {
    await userEvent.click(within(ligne('Alpha')).getByText(STAGE_LABELS[PREMIERE]))
    await userEvent.selectOptions(within(ligne('Alpha')).getByRole('combobox'), vers)
    await userEvent.tab()
  }
  const ouvrirEtapesDeLaFiche = async () => {
    await userEvent.click(await attendreLead('Alpha'))
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    await userEvent.click(await within(fiche).findByTitle('Changer l\'étape du lead'))
  }
  const leadSuivant = async () => {
    await userEvent.click(screen.getByLabelText(/^Lead (suivant|précédent)/, { selector: 'button:not([disabled])' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Bravo'))
    await reposer()
  }

  describe('l\'étape changée dans la fiche d\'Alpha, puis « lead suivant »', () => {
    const changerEtapeDansLaFiche = async () => {
      // Identifiants propres à ce bloc : la fiche garde en cache les leads déjà ouverts plus haut.
      serveur(lead(41, 'Alpha'), lead(42, 'Bravo'))
      monter({ url: VUE_LISTE_ })
      await ouvrirEtapesDeLaFiche()
      portes.etape = porte()
      await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[SECONDE]} »`))
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(41, { stage: SECONDE }))
    }

    it('pendant l\'écriture : la ligne d\'Alpha prend la nouvelle étape', async () => {
      await changerEtapeDansLaFiche()
      await leadSuivant()
      await portes.etape.ouvrir()
      await reposer()
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
      expect(ligne('Bravo')).toHaveTextContent(STAGE_LABELS[PREMIERE])
    })

    it('puis « Annuler » : la ligne d\'Alpha reprend l\'étape d\'origine', async () => {
      await changerEtapeDansLaFiche()
      // L'annonce, et son « Annuler », vivent 10 s (L5F-253) : ce temps est simulé, la lenteur de la machine ne compte pas.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const passer = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
      await portes.etape.ouvrir()
      await passer(100)
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
      const annonce = screen.getAllByText(`Passée de ${STAGE_LABELS[PREMIERE]} à ${STAGE_LABELS[SECONDE]}`)[0]
      fireEvent.click(screen.getByLabelText(/^Lead (suivant|précédent)/, { selector: 'button:not([disabled])' }))
      await passer(5000)
      expect(screen.getByRole('dialog')).toHaveTextContent('Bravo')
      expect(annonce).toBeInTheDocument()
      fireEvent.click(within(annonce.closest('li')).getByRole('button', { name: 'Annuler' }))
      await passer(500)
      expect(fiches.get(41).stage).toBe(PREMIERE)
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[PREMIERE])
      expect(ligne('Bravo')).toHaveTextContent(STAGE_LABELS[PREMIERE])
    })
  })

  const masse = async (geste) => {
    if (geste === 'Archiver') {
      await userEvent.click(within(barreMasse()).getByRole('button', { name: geste }))
    } else {
      await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Plus d\'actions en masse' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: geste }))
    }
  }
  const versTous = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Plus de filtres' }))
    await userEvent.click(within(await screen.findByRole('radiogroup', { name: 'Filtre leads archivés' }))
      .getByRole('radio', { name: 'Tous' }))
    await userEvent.keyboard('{Escape}')
  }
  // La barre de sélection tient la place des filtres : Échap les rend.
  const rendreLesFiltres = () => userEvent.keyboard('{Escape}')
  const versBouton = (nom) => () => userEvent.click(bouton(nom))

  it.each([
    ['« Actifs » → « Archivés »', '', 'Archiver', versBouton('Voir les leads archivés'), 'only'],
    ['« Archivés » → « Actifs »', '&archived=seuls', 'Restaurer', versBouton('Revenir aux leads actifs'), undefined],
    ['« Actifs » → « Tous »', '', 'Archiver', versTous, 'all'],
  ])('%s pendant la relecture d\'une action de masse : le lead touché est à l\'écran', async (_, url, geste, changerDeListe, demande) => {
    const archives = geste === 'Restaurer'
    serveur(lead(1, 'Alpha', { is_archived: archives }), lead(2, 'Bravo', { is_archived: archives }))
    monter({ url: VUE_LISTE_ + url })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes = { fiche: porte(), liste: porte() }
    await masse(geste)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1, expect.anything()))
    await rendreLesFiltres()
    await changerDeListe()
    await waitFor(() => expect(crmApi.getLeads.mock.lastCall[0].archived).toBe(demande))

    await portes.fiche.ouvrir()
    await reposer()
    await portes.liste.ouvrir()
    await waitFor(() => expect(nomLie('Alpha')).not.toBeNull())
    await reposer()
    expect(nomLie('Alpha')).not.toBeNull()
    expect(Boolean(nomLie('Bravo'))).toBe(demande === 'all')
  })

  it('relecture en échec après un changement de liste : la liste demandée, déjà à jour, n\'est pas relue', async () => {
    serveur(lead(1, 'Alpha'), lead(2, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes.fiche = porte()
    crmApi.getLead.mockImplementation(async () => {
      await portes.fiche.attente
      throw { response: { status: 500 } }
    })
    await masse('Archiver')
    await rendreLesFiltres()
    await versBouton('Voir les leads archivés')()
    await waitFor(() => expect(nomLie('Bravo')).toBeNull())
    const avant = crmApi.getLeads.mock.calls.length
    await portes.fiche.ouvrir()
    await reposer()
    expect(crmApi.getLeads.mock.calls).toHaveLength(avant)
    expect(crmApi.getLeads.mock.lastCall[0].archived).toBe('only')
    expect(nomLie('Bravo')).toBeNull()
    expect(nomLie('Alpha')).not.toBeNull()
  })

  it('une relecture partie avant un changement d\'étape ne l\'efface pas', async () => {
    serveur(lead(1, 'Alpha'), lead(2, 'Bravo'))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    portes.fiche = porte()
    await masse('Archiver')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1, expect.anything()))

    await etapeAuTableau(SECONDE)
    await waitFor(() => expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE]))
    await portes.fiche.ouvrir()
    await reposer()
    expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
    expect(within(ligne('Alpha')).getByRole('button', { name: 'Restaurer' })).toBeInTheDocument()
  })

  /* La ligne finit toujours sur ce que dit le serveur : relu après la fin de l'écriture. */
  const compte = (etape) => colonne(etape).querySelector('.kb-col-count').textContent
  const versKanban = () => userEvent.click(
    within(screen.getByRole('radiogroup', { name: 'Changer de vue' })).getByRole('radio', { name: 'Par étape' }))
  const fermerLaFiche = async () => {
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  const etapeEnMasse = async (vers) => {
    const dans = within(barreMasse())
    await userEvent.click(dans.getByRole('button', { name: 'Étape' }))
    await userEvent.click(dans.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[vers] }))
    await userEvent.click(dans.getByRole('button', { name: 'Appliquer' }))
  }

  it('fiche passée au Froid, « lead suivant » avant la réponse : la touche annulée quitte la carte', async () => {
    serveur(lead(201, 'Alpha', { prochaine_touche_at: '2026-11-02T10:30:00Z', touche_en_retard: true }), lead(202, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await ouvrirEtapesDeLaFiche()
    const lente = portes.etape = porte()
    await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[COLD_STAGE]} »`))
    const motif = await waitFor(() => {
      const fenetre = screen.getAllByRole('dialog').find((d) => d.textContent.startsWith('Mettre'))
      expect(fenetre).toBeTruthy()
      return within(fenetre)
    })
    await userEvent.selectOptions(motif.getByRole('combobox'), RAISONS_FROID[0][0])
    await userEvent.click(motif.getByRole('button', { name: 'Mettre au Froid' }))
    await waitFor(() => expect(fiches.get(201).stage).toBe(COLD_STAGE))
    // L5F-308 — le dialogue attend la réponse ; serveur lent, on le ferme et l'envoi continue.
    await userEvent.click(motif.getByRole('button', { name: 'Fermer' }))
    await leadSuivant()
    await lente.ouvrir()
    await reposer(200)
    await fermerLaFiche()
    await versKanban()
    const carte = document.querySelector('[data-lead-id="201"]')
    expect(colonne(COLD_STAGE).contains(carte)).toBe(true)
    expect(carte.querySelector('.kb-card-touche-micro')).toBeNull()
  })

  it('fiche lente, « lead suivant », puis étape au tableau, rapide : la dernière étape reste', async () => {
    serveur(lead(211, 'Alpha'), lead(212, 'Bravo'))
    monter({ url: VUE_LISTE_ })
    await ouvrirEtapesDeLaFiche()
    const lente = portes.etape = porte()
    await userEvent.click(await screen.findByTitle(`Passer à « ${STAGE_LABELS[SECONDE]} »`))
    await waitFor(() => expect(fiches.get(211).stage).toBe(SECONDE))
    await leadSuivant()
    await fermerLaFiche()
    portes.etape = undefined
    await etapeAuTableau(TROISIEME)
    await waitFor(() => expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[TROISIEME]))
    await lente.ouvrir()
    await reposer(200)
    expect(fiches.get(211).stage).toBe(TROISIEME)
    expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[TROISIEME])
  })

  describe('étape en masse, puis un changement REFUSÉ pendant la relecture', () => {
    const enMassePuisRefus = async (changer) => {
      serveur(lead(121, 'Alpha'), lead(122, 'Bravo'))
      monter({ url: VUE_LISTE_ })
      await attendreLead('Alpha')
      await userEvent.click(coche('Alpha'))
      portes = { fiche: porte(), liste: porte() }
      await etapeEnMasse(SECONDE)
      await waitFor(() => expect(fiches.get(121).stage).toBe(SECONDE))
      await reposer()
      const refus = porte()
      crmApi.updateLead.mockImplementation(async () => {
        await refus.attente
        throw { response: { status: 400, data: { stage: ['Refusé.'] } } }
      })
      await changer()
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalled())
      await portes.fiche.ouvrir()
      await portes.liste.ouvrir()
      await reposer()
      await refus.ouvrir()
      await reposer(200)
    }

    it('au tableau : la ligne porte l\'étape du serveur', async () => {
      await enMassePuisRefus(() => etapeAuTableau(TROISIEME))
      expect(ligne('Alpha')).toHaveTextContent(STAGE_LABELS[SECONDE])
    })

    it('au kanban : les compteurs disent un lead dans chaque étape', async () => {
      await enMassePuisRefus(async () => {
        await rendreLesFiltres()
        await versKanban()
        await waitFor(() => expect(compte(PREMIERE)).toBe('2'))
        await act(async () => {
          dnd.onDragEnd({ active: { data: { current: { lead: lead(121, 'Alpha') } } }, over: { id: TROISIEME } })
        })
      })
      expect([compte(PREMIERE), compte(SECONDE), compte(TROISIEME)]).toEqual(['1', '1', '0'])
    })
  })

  it('saisie express pendant que la page 2 charge : ni carte en double, ni total doublé', async () => {
    const devis = [{ id: 3, reference: 'DEV-3', statut: 'envoye', total_ttc: 90000, total_ttc_affiche: 90000, date_creation: '2026-09-01', retenu: true }]
    serveur(...[1, 2, 3, 4, 5].map((id) => lead(id, `Fiche ${id}`, id === 3 ? { devis } : {})))
    portes.page2 = porte()
    crmApi.getLeads.mockImplementation(async ({ page }) => {
      await portes[`page${page}`]?.attente
      const tous = [...fiches.values()].sort((a, b) => b.id - a.id)
      return { data: { ...LISTE, count: tous.length, results: tous.slice((page - 1) * 3, page * 3), next: null } }
    })
    crmApi.createLead.mockImplementation(async ({ nom }) => {
      fiches.set(6, lead(6, nom))
      return { data: fiches.get(6) }
    })
    monter()
    await attendreCarte('Fiche 3')
    // Page 2 en route : ni nombre ni total.
    expect(document.querySelectorAll('.kb-col-count, .kb-col-money')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Saisie express' }))
    const saisie = await screen.findByRole('dialog')
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^Nom/ }), 'Neuf')
    // L5F-182 : un nom et un moyen de contact.
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^E-mail/ }), 'neuf@exemple.ma')
    await userEvent.click(within(saisie).getByRole('button', { name: 'Créer le lead' }))
    // L5F-184 : la fiche créée s'ouvre ; on la ferme pour revoir le tableau.
    const fiche = await screen.findByRole('dialog', { name: /Neuf/ }, { timeout: 10000 })
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await attendreCarte('Neuf')
    await portes.page2.ouvrir()
    // La sixième fiche est celle qu'on vient de créer : elle est montée au-delà du plafond.
    await attendreCarte('Fiche 1')
    await reposer(300)

    expect([...document.querySelectorAll('[data-lead-id]')].map((c) => c.dataset.leadId).sort())
      .toEqual(['1', '2', '3', '4', '5', '6'])
    expect(compte(PREMIERE)).toBe('6')
    const total = document.querySelector('.lp-pipeline-total')
    expect(total).toHaveTextContent(/90/)
    expect(total).not.toHaveTextContent(/180/)
  })

  /* La relecture de TOUTE la liste échoue : les lignes déjà là restent, et l'écran le dit. */
  describe('liste entière non relue après un geste : rien ne disparaît, « Liste pas à jour »', () => {
    const lignes = () => document.querySelectorAll('tr.lv-row').length
    const relectureEnPanne = () => {
      const attente = porte()
      crmApi.getLeads.mockClear()
      crmApi.getLeads.mockImplementation(async () => {
        await attente.attente
        throw Object.assign(new Error('Request failed with status code 500'), { response: { status: 500 } })
      })
      return attente
    }
    const constater = async (attente, nombre) => {
      await waitFor(() => expect(crmApi.getLeads).toHaveBeenCalled())
      await reposer()
      expect(lignes()).toBe(nombre)
      await attente.ouvrir()
      expect(await screen.findByTestId('leads-pas-a-jour')).toHaveTextContent(/^Liste pas à jour — /)
      await reposer(200)
      expect(lignes()).toBe(nombre)
    }

    it('fusion de doublons', async () => {
      serveur(lead(301, 'Alpha'), lead(302, 'Bravo'), lead(303, 'Delta'))
      crmApi.getDoublons.mockImplementation(async () => ({
        data: [{ members: [fiches.get(301), fiches.get(302)], reasons: ['telephone'], suggested_survivor_id: 301 }],
      }))
      crmApi.mergeLeads.mockImplementation(async (garde) => ({ data: fiches.get(garde) }))
      monter({ url: VUE_LISTE_ })
      await attendreLead('Alpha')
      const attente = relectureEnPanne()
      await fusionnerLeGroupe()
      await constater(attente, 3)
    })

    it.each(['Archiver', 'Étape'])('« %s » en masse sur 26 leads', async (geste) => {
      serveur(...Array.from({ length: 26 }, (_, i) => lead(400 + i, `Fiche ${i}`)))
      monter({ url: VUE_LISTE_ })
      await attendreLead('Fiche 0')
      await userEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
      const attente = relectureEnPanne()
      await (geste === 'Étape' ? etapeEnMasse(SECONDE) : masse(geste))
      await constater(attente, 26)
      expect(crmApi.bulkLeads.mock.lastCall[0].ids).toHaveLength(26)
      expect(crmApi.getLead).not.toHaveBeenCalled()
    })
  })

  const fusionnerLeGroupe = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Fusionner' }))
    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalled())
    await userEvent.click(document.querySelector('.modal-close'))
  }

  describe('doublons fusionnés : les devis de l\'absorbé passent au lead gardé', () => {
    const devis = [{ id: 9, reference: 'DEV-9', statut: 'envoye', total_ttc: 90000, total_ttc_affiche: 90000, date_creation: '2026-09-01', retenu: true }]
    const fusionner = async (url, afficher, ...autres) => {
      serveur(lead(221, 'Alpha'), lead(222, 'Bravo', { devis }), ...autres)
      crmApi.getDoublons.mockImplementation(async () => ({
        data: [{ members: [fiches.get(221), fiches.get(222)], reasons: ['telephone'], suggested_survivor_id: 221 }],
      }))
      crmApi.mergeLeads.mockImplementation(async (garde, absorbes) => {
        absorbes.forEach((id) => ranger(id, { is_archived: true, devis: [] }))
        return { data: ranger(garde, { devis }) }
      })
      monter({ url })
      await afficher()
      const avant = document.querySelector('.lp-pipeline-total')?.textContent
      await fusionnerLeGroupe()
      await reposer(200)
      return avant
    }

    it('vue « Tous », kanban : le total Pipeline ne compte pas le devis deux fois', async () => {
      const avant = await fusionner('/crm/leads?archived=tous', () => attendreCarte('Alpha'))
      expect(avant).toMatch(/90/)
      expect(document.querySelector('.lp-pipeline-total')).toHaveProperty('textContent', avant)
    })

    it('vue « Archivés » : l\'absorbé y apparaît', async () => {
      await fusionner(VUE_LISTE_ + '&archived=seuls', () => attendreLead('Zoulou'), lead(223, 'Zoulou', { is_archived: true }))
      expect(nomLie('Bravo')).not.toBeNull()
    })
  })
})

/* Essai du 28/12 sur 1 579 leads : pendant que les pages suivantes arrivent, « Par étape » se disait vide
   (« Déposer un lead ici ») dans des colonnes qui avaient des leads. Tant que la lecture dure, l'écran n'affirme rien. */
describe('LeadsPage — la liste se lit page après page : rien n’est affirmé avant la fin', () => {
  const [, SECONDE] = PIPELINE_STAGES
  let ouvrirSuite
  beforeEach(() => {
    installerShimsJsdom({ pointerCapture: true })
    const suite = new Promise((resolve) => { ouvrirSuite = resolve })
    crmApi.getLeads.mockImplementation(async ({ page }) => {
      if (page === 1) {
        return { data: { ...LISTE, count: 2, next: 'suite', results: [lead(1, 'Premier Exemple', { stage: PREMIERE })] } }
      }
      await suite
      return { data: { ...LISTE, count: 2, next: null, results: [lead(2, 'Second Exemple', { stage: SECONDE })] } }
    })
  })

  it('« Par étape » : ni colonne vide ni nombre tant que la suite n’est pas lue, et l’état de lecture est écrit', async () => {
    monter({ url: '/crm/leads?view=kanban' })
    await attendreCarte('Premier Exemple')
    expect(screen.queryByText('Déposer un lead ici')).toBeNull()
    expect(screen.getAllByText('Lecture en cours…').length).toBeGreaterThan(0)
    expect(screen.getByText(/Lecture des leads en cours/)).toBeInTheDocument()
    expect(document.querySelector('.kb-col-count')).toBeNull()
    await act(async () => { ouvrirSuite() })
    await attendreCarte('Second Exemple')
    await waitFor(() => expect(screen.queryByText(/Lecture des leads en cours/)).toBeNull())
    expect(screen.queryByText('Lecture en cours…')).toBeNull()
    expect(screen.getAllByText('Déposer un lead ici').length).toBeGreaterThan(0)
  })

  it('tableau : l’état de lecture est écrit tant que la suite n’est pas lue', async () => {
    monter({ url: VUE_LISTE_ })
    await attendreLead('Premier Exemple')
    expect(screen.getByText(/Lecture des leads en cours/)).toBeInTheDocument()
    await act(async () => { ouvrirSuite() })
    await attendreLead('Second Exemple')
    await waitFor(() => expect(screen.queryByText(/Lecture des leads en cours/)).toBeNull())
  })
})
