import { describe, it, expect } from 'vitest'
import { PAGES_REGLAGES, SETTINGS_SEARCH_INDEX, searchSettings } from './rechercheReglages'
import { TOUS_LES_ONGLETS } from './peConstants'
import { idBloc } from './ancres'
import configParametres from '../../features/parametres/module.config'

const trouves = (mot) => searchSettings(mot).map(r => r.tab)
const premier = (mot) => {
  const r = searchSettings(mot)[0]
  return r && [r.tab, r.champ ? r.libelles[r.champ] : null]
}

// Ce qu'une personne tape → la section qui s'ouvre en premier et le réglage visé.
// Le même tableau est rejoué à l'écran (rapport du lot).
const QUARANTE = [
  ['relance', 'messages', 'Niveaux de relance des impayés'],
  ['relances impayés', 'messages', 'Niveaux de relance des impayés'],
  ['factures en retard', 'messages', 'Niveaux de relance des impayés'],
  ['TVA', 'devis', 'Taux standard de TVA'],
  ['logo', 'societe', 'Logo de l’entreprise'],
  ['changer le logo', 'societe', 'Logo de l’entreprise'],
  ['RIB', 'societe', 'RIB / IBAN'],
  ['compte bancaire', 'societe', 'RIB / IBAN'],
  ['mot de passe', 'securite_compte', 'Mot de passe'],
  ['changer mon mot de passe', 'securite_compte', 'Mot de passe'],
  ['horaires', 'leads', 'Début des appels'],
  ['heures d’appel', 'leads', 'Début des appels'],
  ['WhatsApp', 'messages', 'Messages WhatsApp'],
  ['whats app', 'messages', 'Messages WhatsApp'],
  ['message whatsapp', 'messages', 'Messages WhatsApp'],
  ['numéro de devis', 'devis', 'Numérotation des pièces'],
  ['numero facture', 'devis', 'Numérotation des pièces'],
  ['remise maximum', 'avance', 'Limite de remise conseillée (%)'],
  ['validité', 'devis', 'Validité du devis'],
  ['acompte', 'devis', 'Échéancier de paiement'],
  ['tampon', 'societe', 'Signature électronique'],
  ['e-mail', 'societe', 'Email'],
  ['smtp', 'email', 'Compte d’envoi'],
  ['créer un compte', '/admin/users', null],
  ['droits', '/admin/roles', null],
  ['jours fériés', 'notifications', 'Jours fériés'],
  ['ramadhan', 'leads', 'Ramadan : début'],
  ['motif de perte', 'leads', 'Étiquettes et motifs de perte'],
  ['commission', 'devis', 'Commission commerciale'],
  ['corbeille', '/parametres/corbeille', null],
  ['importer excel', '/parametres/export', null],
  ['retenue à la source', '/parametres/achats', 'Retenue à la source sur la TVA (RAS-TVA)'],
  ['tarif électricité', 'tarification', 'Barème ONEE résidentiel'],
  ['délai de paiement', 'referentiels', 'Conditions de paiement'],
  ['double facteur', 'securite_compte', 'Double vérification'],
  ['langue', 'traductions', 'Traductions'],
  ['qui a modifié', '/parametres/journal', null],
  ['cgv', 'societe', 'Conditions générales'],
  ['rendez-vous', 'messages', 'Message de rappel de rendez-vous'],
  ['forme juridique', 'societe', 'Forme juridique'],
]

describe('recherche des réglages : 40 recherches de tous les jours', () => {
  it('le tableau compte bien 40 recherches différentes', () => {
    expect(new Set(QUARANTE.map(([mot]) => mot)).size).toBe(40)
  })
  it.each(QUARANTE)('« %s » → %s, %s', (mot, tab, libelle) => {
    expect(premier(mot)).toEqual([tab, libelle])
  })
  it.each(QUARANTE)('« %s » sans accent ni majuscule donne la même chose', (mot) => {
    const nu = mot.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    expect(searchSettings(nu)).toEqual(searchSettings(mot))
  })
})

// Deuxième essai (02/01/2027) : des mots qui ne menaient nulle part, ou ailleurs.
const DEUXIEME_ESSAI = [
  ['prix', 'avance', 'Prix cible par kWc (MAD)'],
  ['onduleur', '/parametres/gammes', null],
  ['notifications', 'notifications', 'Qui reçoit quoi'],
  ['mentions légales', 'societe', 'ICE'],
  ['ajouter un utilisateur', '/admin/users', null],
  ['supprimer un utilisateur', '/admin/users', null],
  ['supprimer un client', 'confidentialite', 'Demandes de personnes'],
  ['exporter les clients', '/parametres/export', null],
  ['sms', 'messages', 'Messages WhatsApp'],
  ['samedi', 'notifications', 'Heures de travail par jour'],
  ['vacances', 'notifications', 'Jours fériés'],
  ['déconnexion', '/mes-appareils', null],
  ['facebook', 'leads', 'Canaux et sources'],
  ['relancer un client', 'referentiels', 'Cadences de relance commerciale'],
  ['bloquer les mails clients', 'envois', null],
  ['entête facture', 'societe', null],
  ['remise max commercial', 'avance', 'Limite de remise conseillée (%)'],
  ['tva de mon devis', 'devis', 'Taux standard de TVA'],
  ['comment changer le numéro de mes factures', 'devis', 'Numérotation des pièces'],
  ['logo facture', 'societe', 'Logo de l’entreprise'],
]

describe('recherche des réglages : deuxième essai, 20 recherches', () => {
  it.each(DEUXIEME_ESSAI)('« %s » → %s, %s', (mot, tab, libelle) => {
    expect(premier(mot)).toEqual([tab, libelle])
  })
  it.each(['mode sombre', 'choix', 'xqzt'])('« %s » n’existe pas : rien, plutôt qu’un réglage au hasard', (mot) => {
    expect(searchSettings(mot)).toEqual([])
  })
})

describe('recherche des réglages : règles', () => {
  it.each([
    ['cadence', 'referentiels'], ['2FA', 'securite_compte'], ['notification', 'notifications'],
    ['référentiel', 'referentiels'], ['application', 'applications'], ['heure d’appel', 'leads'],
    ['double authentification', 'securite_compte'], ['taux de tva', 'referentiels'],
  ])('« %s » trouve %s', (mot, cle) => expect(trouves(mot)).toContain(cle))

  it('« relance » : les impayés d’abord, leur envoi, leur texte, puis les cadences commerciales', () => {
    expect([...trouves('relance')].sort()).toEqual(['email', 'envois', 'messages', 'referentiels'])
    expect(trouves('relance')[0]).toBe('messages')
  })
  it('un mot se cherche depuis son début : « ICE » ne trouve pas « services »', () => {
    expect(trouves('ICE')).toEqual(['societe'])
  })
  it('une faute de frappe est rattrapée, seulement quand rien ne correspond', () => {
    expect(trouves('notificaton')).toEqual(trouves('notification'))
    expect(trouves('valdité')[0]).toBe('devis')
    expect(trouves('zzzzzz')).toEqual([])
  })
  it('une seule lettre, ou rien, ne cherche pas', () => {
    expect(searchSettings('a')).toEqual([])
    expect(searchSettings('  ')).toEqual([])
  })
})

describe('recherche des réglages : rien d’oublié, rien de mort', () => {
  const sources = Object.values(import.meta.glob(
    ['./*.jsx', './*.js', '../../features/parametres/*.js', '!./*.test.*', '!./rechercheReglages.js'],
    { query: '?raw', import: 'default', eager: true })).join('\n')
  const titres = new Set([...sources.matchAll(/(?:<SectionTitle[\s\S]{0,120}?label=|<Pli titre=|ancre\()(?:"([^"]+)"|'([^']+)'|\{sobre \? '[^']+' : '([^']+)'\})/gs)]
    .map(m => idBloc(m[1] ?? m[2] ?? m[3])))

  it.each(TOUS_LES_ONGLETS.map(t => t.key))('la section « %s » se trouve par son propre nom', (cle) => {
    expect(trouves(TOUS_LES_ONGLETS.find(t => t.key === cle).label)).toContain(cle)
  })
  it('chaque page de réglages du menu de l’application se trouve aussi', () => {
    const cherchables = new Set(SETTINGS_SEARCH_INDEX.map(e => e.tab))
    const oubliees = configParametres.nav.items.map(i => i.to).filter(to => to !== '/parametres' && !cherchables.has(to))
    expect(oubliees).toEqual([])
    const connues = new Set([...configParametres.nav.items.map(i => i.to), ...configParametres.routes.map(r => r.path)])
    expect(PAGES_REGLAGES.filter(p => !p.pourTous && !connues.has(p.to))).toEqual([])
  })
  it('chaque endroit désigné existe dans un écran', () => {
    const morts = SETTINGS_SEARCH_INDEX.flatMap(e => (e.reglages ?? []).map(r => r[0])).filter((champ) => {
      if (champ.startsWith('#bloc-')) return !titres.has(champ.slice(1))
      const aria = champ.match(/^\[aria-label="(.+)"\]$/)?.[1]
      if (aria) return !sources.includes(aria.replace(/^Envoyer : .*/, 'Envoyer : '))
      const id = champ.match(/(?:#|id\^=")([\w-]+)/)[1]
      // `id` écrit en toutes lettres, ou composé (`pe-${champ}`) depuis une clé.
      return !sources.includes(id) && !/^(pe|tarif)-/.test(id)
    })
    expect(morts.join(' | ')).toBe('')
  })
  it('chaque champ nommé d’un écran se trouve par son nom, dans sa section', () => {
    const SECTIONS = { societe: 'SocieteSection', leads: 'LeadsSection', devis: 'DevisSection', avance: 'AvanceSection' }
    const fichiers = import.meta.glob('./{Societe,Leads,Devis,Avance}Section.jsx', { query: '?raw', import: 'default', eager: true })
    const oublies = Object.entries(SECTIONS).flatMap(([tab, fichier]) => [
      ...fichiers[`./${fichier}.jsx`].matchAll(/<Field label="([^"]+)"[^>]*htmlFor="pe-/gs),
    ].map(m => m[1].replace(/\(.*?\)/g, '')).filter(nom => !trouves(nom).includes(tab)).map(nom => `${tab} : ${nom}`))
    expect(oublies).toEqual([])
  })
})
