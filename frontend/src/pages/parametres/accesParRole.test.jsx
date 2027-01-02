import { definirProfil, rendreParametresEntreprise } from '../../test/parametresEntrepriseHarness'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import accesParRole from '../../../../backend/django_core/apps/parametres/contract_samples/tables/acces_par_role.json'
import { registrePermissions } from '../../test/fixtures/contractSamples'
import moduleConfig from '../../features/parametres/module.config'
import parametresApi from '../../api/parametresApi'
import contratEnvois from '../../../../backend/django_core/apps/parametres/contract_samples/envois_clients.json'
import { estAutoriseEntree } from '../../router/moduleGating'

/* Qui voit quoi dans Paramètres, rôle par rôle : le tableau lu ici est celui que
   le serveur joue (apps/parametres/tests_acces_par_role.py). Une section
   « cachée » n'est ni au menu ni à son adresse ; « voit » ne laisse rien saisir. */
const PALIERS = {
  Directeur: 'admin',
  'Commercial responsable': 'responsable',
  'Technicien responsable': 'responsable',
  Commercial: 'normal',
  Technicien: 'normal',
}
const CODES = Object.fromEntries(registrePermissions().registres_roles.CANONICAL_SYSTEM_ROLES)
const auth = (nom) => ({
  role: PALIERS[nom], role_nom: nom, permissions: CODES[nom],
  user: { company_est_demo: true, company_id: 1 },
})
const onglets = accesParRole.filter((s) => !s.cle.startsWith('/'))
const pages = accesParRole.filter((s) => s.cle.startsWith('/'))
const routes = Object.fromEntries(moduleConfig.routes.map((r) => [r.path, r]))
// Sans rôle ni droit déclaré, une page s'ouvre à tout compte connecté.
const ouvre = (route, nom) => (!route.roles && !route.perm && !route.permModule)
  || estAutoriseEntree(route, PALIERS[nom], CODES[nom], nom)
const menu = async () => within(
  await screen.findByRole('navigation', { name: 'Sections des paramètres' }))

describe.each(Object.keys(PALIERS))('%s', (nom) => {
  const entre = ouvre(routes['/parametres'], nom)

  it('les pages : ouvertes ou refusées comme le tableau le dit', () => {
    const ouvertes = pages.filter((p) => ouvre(routes[p.cle], nom)).map((p) => p.cle)
    expect(ouvertes).toEqual(pages.filter((p) => p.acces[nom] !== 'cache').map((p) => p.cle))
    for (const entree of moduleConfig.nav.items.filter((e) => ouvre(e, nom))) {
      const page = pages.find((p) => p.cle === entree.to)
      if (page) expect(page.acces[nom], entree.to).not.toBe('cache')
    }
  })

  it('les onglets : au menu quand le tableau les ouvre, absents sinon', async () => {
    const attendus = onglets.filter((s) => s.acces[nom] !== 'cache').map((s) => s.nom)
    if (!entre) {
      expect(attendus).toEqual([])
      return
    }
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    rendreParametresEntreprise(auth(nom))
    const boutons = (await menu()).getAllByRole('button').map((b) => b.textContent.trim())
    expect(onglets.map((s) => s.nom).filter((n) => boutons.includes(n))).toEqual(attendus)
  })
})

describe.each(['Commercial responsable', 'Technicien responsable'])('%s, section par section', (nom) => {
  beforeEach(() => {
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    parametresApi.getEnvoisClients.mockResolvedValue({ data: contratEnvois.exemple })
  })
  afterEach(cleanup)

  it.each(onglets.filter((s) => s.acces[nom] === 'cache').map((s) => s.cle))(
    '« %s » cachée : son adresse ouvre l’accueil des réglages', async (cle) => {
      rendreParametresEntreprise(auth(nom), `/?onglet=${cle}`)
      expect((await menu()).getByRole('button', { name: 'Accueil des réglages' }))
        .toHaveAttribute('aria-current', 'page')
    })

  // Rien à régler, ou phrase propre à la section, rendue une fois sa liste lue.
  const SANS_COMMANDE = ['i18n_couverture', 'monitoring', 'securite']
  // Recherche, filtre, export, raccourci ou choix de la cadence affichée ne changent rien : ils restent ouverts en lecture.
  const LECTURES = /recherche|exporter|réessayer|^kit$|choisir un kit|quantité|voir le contenu|ex\. 1\.67|^(régler |après|contact|générique|réveil|visite technique)/i
  it.each(onglets.filter((s) => s.acces[nom] === 'voit').map((s) => s.cle))(
    '« %s » en lecture : rien ne s’y saisit ni ne s’y enregistre', async (cle) => {
      rendreParametresEntreprise(auth(nom), `/?onglet=${cle}`)
      await menu()
      await act(() => new Promise((fin) => { setTimeout(fin, 60) }))
      const actifs = [...document.querySelectorAll('form button, form input, form select, form textarea')]
        .filter((e) => !e.matches(':disabled') && !e.closest('[hidden]'))
        .map((e) => e.getAttribute('aria-label') || e.placeholder || e.textContent.trim() || e.type)
      expect(actifs.filter((n) => !LECTURES.test(n))).toEqual([])
      // Vrai même si la liste de la section n'a pas pu être lue ici.
      const inerte = document.querySelector('form fieldset').disabled
        || screen.queryAllByTestId('section-lecture-seule').length > 0
      expect(inerte || SANS_COMMANDE.includes(cle)).toBe(true)
    })
})

it.each([['Technicien responsable', false], ['Commercial responsable', true]])(
  'un prix réservé ne se cherche pas : %s', async (nom, trouve) => {
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    rendreParametresEntreprise(auth(nom))
    await menu()
    fireEvent.change(screen.getAllByLabelText('Rechercher un réglage')[0], { target: { value: 'forfait' } })
    expect(screen.queryAllByRole('button', { name: /Forfait :/ }).length > 0).toBe(trouve)
    cleanup()
  })
