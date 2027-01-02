import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MessagesSection from './MessagesSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

// TP-13 — l'aperçu d'un modèle montre une valeur d'exemple pour chaque variable.
// Le contrat publié par le serveur (gardé à jour par tests_apar12) les liste toutes.
const { exemple: { variables: VARIABLES } } = JSON.parse(readFileSync(resolve(
  globalThis.process.cwd(), '..', 'backend', 'django_core', 'apps', 'parametres',
  'contract_samples', 'messages_variables.json'), 'utf8'))

const apercus = (messages) => {
  afficher(<MessagesSection niveaux={[]} messages={messages} />)
  return screen.getAllByText('Aperçu (exemple)').map((el) => el.nextElementSibling.textContent)
}
const message = (cle, champs) => ({
  cle, label: cle, corps_fr: '', corps_darija: '', placeholders: [], ...champs,
})

describe('TP-13 — aperçu des messages', () => {
  afterEach(cleanup)

  it('aucune variable permise ne garde d’accolade à l’aperçu', () => {
    expect(VARIABLES.length).toBeGreaterThan(10)
    const rendus = apercus(VARIABLES.map((variable) => message(variable, {
      corps_fr: `Bonjour ${variable}`, placeholders: [variable],
    })))
    expect(rendus.filter((r) => /[{}]/.test(r))).toEqual([])
    expect(screen.queryByText(/n’est pas reconnu/)).toBeNull()
  })

  it('une variable inconnue reste telle quelle et l’écran le dit', () => {
    const [rendu] = apercus([message('devis_unique', {
      corps_fr: 'Bonjour {nom} {xyz}', corps_darija: 'Salam {ville} {nom}',
      placeholders: ['{nom}'],
    })])
    expect(rendu).toBe('Salam {ville} Alami')
    expect(screen.getByText(/n’est pas reconnu/).textContent).toContain('{xyz}, {ville}')
  })
})

// Le serveur nomme le même mot (tests_accolade_messages.py).
describe('accolade seule ou doublée', () => {
  afterEach(cleanup)
  it.each([
    ['Bonjour {nom du client', '{nom'], ['Salam nom}, merci', 'nom}'],
    ['Devis {{reference}}', '{{reference}}'], ['Reste 5 }', '}'],
  ])('%s : le mot fautif est nommé', (corps_fr, fautif) => {
    afficher(<MessagesSection niveaux={[]} messages={[message('facture', { corps_fr })]} />)
    expect(screen.getByText(/Accolade seule/).textContent).toContain(`« ${fautif} »`)
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement (la phrase est dite par la page).
describe('TP-42 MessagesSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', () => {
    afficher(<MessagesSection niveaux={[]} messages={[message('relance', {})]} />, LECTEUR)
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })
})

// TP-58 — même vocabulaire que les e-mails : « Remettre le texte d'origine » et
// la marque « Modifié ».
describe('TP-58 — texte d’origine des messages WhatsApp', () => {
  afterEach(cleanup)
  const modele = (champs) => message('devis_unique', {
    corps_fr: 'Bonjour {nom}', default_fr: 'Bonjour {nom}',
    default_darija: 'Salam {nom}', ...champs,
  })

  it('le bouton dit « Remettre le texte d’origine »', () => {
    afficher(<MessagesSection niveaux={[]} messages={[modele({})]} resetMessage={() => {}} />)
    expect(screen.getByRole('button', { name: /Remettre le texte d'origine/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Réinitialiser/ })).toBeNull()
  })

  it.each([
    ['textes d’origine', {}, 0],
    ['darija d’origine recopiée', { corps_darija: 'Salam {nom}' }, 0],
    ['français vidé : le texte d’origine part', { corps_fr: '' }, 0],
    ['français changé', { corps_fr: 'Salut {nom}' }, 1],
    ['darija changée', { corps_darija: 'Ahlan {nom}' }, 1],
  ])('marque « Modifié » : %s', (_cas, champs, attendu) => {
    afficher(<MessagesSection niveaux={[]} messages={[modele(champs)]} />)
    expect(screen.queryAllByText('Modifié')).toHaveLength(attendu)
  })
})

describe('Aperçu en arabe : numéros lisibles de gauche à droite', () => {
  afterEach(cleanup)

  it('pose la marque invisible devant le numéro et le RIB, comme à l’envoi', () => {
    const [rendu] = apercus([message('devis_unique', {
      corps_darija: 'اتصلوا بنا على +212 661 23 45 67 أو 011 780 123 {lien}',
      placeholders: ['{lien}'],
    })])
    expect(rendu).toContain('\u200e+212 661 23 45 67')
    expect(rendu).toContain('\u200e011 780 123')
    expect(screen.getByText('Aperçu (exemple)').nextElementSibling).toHaveAttribute('dir', 'auto')
  })

  it('laisse un aperçu en français tel quel', () => {
    const [rendu] = apercus([message('devis_unique', { corps_fr: 'Tél. +212 661 23 45 67' })])
    expect(rendu).toBe('Tél. +212 661 23 45 67')
  })
})

describe('TP-40 — portée des messages et des niveaux de relance', () => {
  afterEach(cleanup)
  const phrases = [/Un message déjà envoyé ne change pas/, /Les relances déjà faites gardent leur trace/]

  it('une phrase par groupe ; aucune en lecture seule', () => {
    const ecran = <MessagesSection niveaux={[]} messages={[message('relance', {})]} />
    const { unmount } = afficher(ecran)
    phrases.forEach((p) => expect(screen.getByText(p)).toBeInTheDocument())
    unmount()
    afficher(ecran, LECTEUR)
    phrases.forEach((p) => expect(screen.queryByText(p)).toBeNull())
  })
})

describe('C13 — mots simples et vrai nom de la société', () => {
  afterEach(cleanup)

  it('l’aperçu porte le nom de la société et aucun mot technique ne s’affiche', () => {
    afficher(<MessagesSection niveaux={[]} profile={{ nom: 'Soleil Atlas' }} messages={[message('devis_unique', {
      corps_fr: 'Voici votre devis {marque}', placeholders: ['{marque}'],
    })]} />)
    // Sur la ligne repliée, puis dans l'aperçu une fois le message ouvert.
    expect(screen.getAllByText('Voici votre devis Soleil Atlas')).toHaveLength(2)
    expect(screen.queryByText(/placeholder/i)).toBeNull()
  })
})

describe('un message par ligne', () => {
  afterEach(cleanup)

  it('les messages arrivent repliés ; celui qui attend d’être enregistré le dit', () => {
    afficher(<MessagesSection niveaux={[]} messageModifie={(m) => m.cle === 'b'}
      messages={[message('a', { corps_fr: 'Un' }), message('b', { corps_fr: 'Deux' })]} />)
    const lignes = ['a', 'b'].map((cle) => screen.getByText(cle).closest('details'))
    expect(lignes.map((l) => l.open)).toEqual([false, false])
    expect(lignes.map((l) => l.textContent.includes('À enregistrer'))).toEqual([false, true])
  })
})

describe('les messages rangés par moment', () => {
  afterEach(cleanup)
  it('un moment replié dit combien et ce qui est modifié ; un moment inconnu reste visible', () => {
    const m = (cle, label, extra = {}) => ({ ...message(cle, { corps_fr: 'x', default_fr: 'x', ...extra }), label })
    afficher(<MessagesSection niveaux={[]} messageModifie={(x) => x.cle === 'n'} messages={[
      m('j1_pdf', 'Après devis — le PDF s’ouvre bien ? (J1)', { corps_fr: 'y' }),
      m('j4', 'Après devis — chantier comparable (J4)'),
      m('n', 'Nouveauté — sans rang connu'),
      m('facture', 'Facture'),
    ]} />)
    const pli = (titre) => screen.getByRole('heading', { name: titre }).closest('details')
    expect(pli('Après le devis').open).toBe(false)
    expect(pli('Après le devis')).toHaveTextContent('2 messages, 1 modifié')
    expect(pli('Autres messages').querySelector('summary')).toHaveTextContent('À enregistrer')
    expect(pli('Devis, factures et service')).toHaveTextContent('Facture')
  })
})

describe('D-PP-45 — la relance réglée à deux endroits', () => {
  afterEach(cleanup)
  it('dit près des niveaux que le niveau passe avant le modèle', () => {
    afficher(<MessagesSection niveaux={[]} messages={[]} />)
    expect(screen.getByText(/passe avant le modèle « Rappel de paiement »/)).toBeInTheDocument()
  })
})
