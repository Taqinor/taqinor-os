// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import { heureMaroc } from '../../../lib/dateLocale'
import FilChantier from './FilChantier'
import Verifications from '../reception/Verifications'

/* ACHT1201 — le fil servi est rendu tel quel, du plus récent au plus ancien. */
const fil = reponseContrat('installations', 'chantier_fil').data
const vide = reponseContrat('installations', 'chantier_fil', 'exemple_vide').data
const technicien = reponseContrat('installations', 'chantier_fil', 'exemple_technicien').data
const titres = () => within(screen.getByRole('list')).getAllByRole('listitem')
  .map((li) => li.querySelector('span + div > span').textContent)

describe('ACHT1201 — FilChantier', () => {
  it('ACHT1413 — une entrée photo rend deux vignettes puis « +7 » (maquette, le titre servi compte 9 photos) ; les autres entrées aucune image', () => {
    render(<FilChantier fil={fil} />)
    const photo = fil.entrees.find((e) => e.genre === 'photo')
    const li = screen.getByText(photo.titre).closest('li')
    const images = within(li).getAllByRole('img')
    expect(images).toHaveLength(2)
    expect(li.querySelector('.ch-fil__reste').textContent).toBe('+7')
    expect(images[0]).toHaveAttribute('src', photo.vignettes[0].url)
    expect(within(screen.getByRole('list')).getAllByRole('img')).toHaveLength(images.length)
  })

  it('passe 2 bureau — date ISO dite en mots ; pastille Matériel nourrie par « Prêt à poser » quand le fil n’a pas de compteur', () => {
    const f = structuredClone(fil)
    f.compteurs.materiel = null
    f.entrees[0].titre = 'Date de pose prévue : — → 2026-12-21'
    render(<FilChantier fil={f} materielPret="6 / 6" />)
    expect(screen.getByText('Date de pose prévue : — → 21 déc. 2026')).toBeInTheDocument()
    expect(screen.queryByText(/2026-12-21/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Matériel 6 / 6' })).toBeInTheDocument()
  })

  it('passe 2 bureau — valeur « Prêt à poser » non chiffrée ⇒ aucun nombre sur la pastille', () => {
    render(<FilChantier fil={vide} materielPret="en attente" />)
    expect(screen.getByRole('button', { name: 'Matériel' })).toBeInTheDocument()
  })

  it('exemple_vide ⇒ phrase vide explicite, aucun compteur matériel inventé', () => {
    render(<FilChantier fil={vide} />)
    expect(screen.getByText(/Rien dans le fil pour l’instant/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.getByRole('button', { name: 'Matériel' })).toBeInTheDocument()
    expect(screen.queryByText('0 / 0')).toBeNull()
    expect(screen.queryByText(/plus ancienne/)).toBeNull()
  })

  it('exemple ⇒ entrées triées du plus récent au plus ancien, même servies dans le désordre', () => {
    const attendu = [...fil.entrees].sort((a, b) => Date.parse(b.date_heure) - Date.parse(a.date_heure)).map((e) => e.titre)
    render(<FilChantier fil={{ ...fil, entrees: [...fil.entrees].reverse() }} />)
    expect(titres()).toEqual(attendu)
    expect(titres()[0]).toBe(fil.entrees[0].titre)
  })

  it('date et heure lues dans la chaîne servie ; minuit local ⇒ pas d’heure', () => {
    const minuit = { ...fil.entrees[3], id: 'minuit', date_heure: '2026-12-01T00:00:00+01:00' }
    render(<FilChantier fil={{ ...fil, entrees: [fil.entrees[0], minuit] }} />)
    const [premiere, seconde] = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(premiere.firstChild.textContent).toBe('Mer. 1616:05')
    expect(seconde.firstChild.textContent).toBe('Mar. 1er')
  })

  // Rejeu P4, défaut 5 — le Maroc est à UTC+0 toute l'année depuis le 20/09/2026 (core/checks_tz.py) : 00:28Z s'y lit
  // 00:28. Le fil dit la même heure que le formateur commun, quel que soit le fuseau du poste ; 01:28 serait faux.
  // Été 2026 : encore UTC+1 ; été 2027 : UTC+0. La chaîne est servie à l'heure de Casablanca (fil_chantier.py).
  it.each([
    ['hiver 2026', '2026-12-24T00:28:00+00:00', '00:28', 'Jeu. 24'],
    ['été 2026, avant le décret', '2026-07-15T09:12:00+01:00', '09:12', 'Mer. 15'],
    ['été 2027', '2027-07-15T09:12:00+00:00', '09:12', 'Jeu. 15'],
  ])('rejeu P4 — %s : l’heure du fil est celle de heureMaroc, pas celle du poste', (_, date_heure, heure, jour) => {
    render(<FilChantier fil={{ ...fil, entrees: [{ ...fil.entrees[0], id: 'mot', date_heure }] }} />)
    expect(heureMaroc(date_heure)).toBe(heure)
    expect(within(screen.getByRole('list')).getByRole('listitem').firstChild.textContent).toBe(`${jour}${heure}`)
  })

  it('détail et auteur sur la ligne grise ; compteurs servis ; la suite est un BOUTON qui demande la page 2', async () => {
    const onVoirPlus = vi.fn().mockResolvedValue(undefined)
    render(<FilChantier fil={fil} onVoirPlus={onVoirPlus} />)
    expect(screen.getByText('WhatsApp · lu, pas encore de réponse · par Salma')).toBeInTheDocument()
    expect(screen.getByText('par Reda')).toBeInTheDocument()
    expect(screen.getByText('14 / 14')).toBeInTheDocument()
    // Plus de texte mort « +7 plus anciennes » : un bouton, une seule fois.
    expect(screen.queryByText(`+${fil.suite} plus anciennes`)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: `Voir les ${fil.suite} entrées plus anciennes` }))
    expect(onVoirPlus).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('page suivante en échec : refus dit en clair, le bouton reste là pour réessayer', async () => {
    const onVoirPlus = vi.fn().mockRejectedValue(new Error('réseau'))
    render(<FilChantier fil={{ ...fil, suite: 1 }} onVoirPlus={onVoirPlus} />)
    await userEvent.click(screen.getByRole('button', { name: 'Voir l’entrée plus ancienne' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Les entrées plus anciennes n’ont pas pu être chargées')
    expect(screen.getByRole('button', { name: 'Voir l’entrée plus ancienne' })).toBeEnabled()
  })

  it('le fil technicien ne contient aucun paiement : rien n’est ajouté', () => {
    render(<FilChantier fil={technicien} />)
    expect(titres()).toHaveLength(technicien.entrees.length)
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  it('filtre Matériel ⇒ seules les entrées matériel ; un clic remonte le code', async () => {
    const onFiltre = vi.fn()
    render(<FilChantier fil={fil} filtre="materiel" onFiltre={onFiltre} />)
    expect(titres()).toEqual(fil.entrees.filter((e) => e.genre === 'materiel').map((e) => e.titre))
    await userEvent.click(screen.getByRole('button', { name: /Photos/ }))
    expect(onFiltre).toHaveBeenCalledWith('photos')
  })

  it('pastilles de la fiche (une seule rangée) : une pastille remonte son code, le fil reste entier', async () => {
    const onPastille = vi.fn()
    render(<FilChantier fil={fil} onPastille={onPastille} />)
    const nav = screen.getByRole('navigation', { name: 'Aller au détail du chantier' })
    const photos = within(nav).getByRole('button', { name: /Photos/ })
    expect(photos).not.toHaveAttribute('aria-pressed')
    await userEvent.click(photos)
    expect(onPastille).toHaveBeenCalledWith('photos')
    expect(titres()).toHaveLength(fil.entrees.length)
  })

  it('D2 — une photo retirée depuis n’est pas promise par « +1 », et le fil dit qu’elle est partie', () => {
    const { container } = render(<FilChantier fil={{ compteurs: {}, entrees: [{
      id: 'p', genre: 'photo', date_heure: '2026-12-20T09:00:00+01:00', titre: '3 photos ajoutées', detail: 'dont 1 retirée depuis',
      vignettes: [1, 2].map((id) => ({ id, url: `/p/${id}`, nom: `p${id}` })) }] }} />)
    expect(container.querySelectorAll('.ch-fil__vignettes img')).toHaveLength(2)
    expect(container).toHaveTextContent('dont 1 retirée depuis')
    expect(container).not.toHaveTextContent('+1')
  })

  it('ACHT1401 — vignettes à droite de l’entrée (44 px), hors du bloc de texte', () => {
    render(<FilChantier fil={fil} />)
    const photo = fil.entrees.find((e) => e.genre === 'photo')
    const li = screen.getByText(photo.titre).closest('li')
    const zone = li.querySelector('.ch-fil__vignettes')
    expect(zone.parentElement).toBe(li)
    expect(zone.querySelector('img')).toHaveStyle({ width: '44px', height: '44px' })
  })

  it('ACHT1401 — avec un geste de dépôt, l’aide dit « glisser » et un fichier déposé est envoyé', async () => {
    const onDeposer = vi.fn().mockResolvedValue(undefined)
    const { container } = render(<FilChantier fil={fil} onNoter={vi.fn()} onDeposer={onDeposer} />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })
    expect(champ).toHaveAttribute('placeholder', 'Écrire une note, ou glisser une photo ou un document ici')
    const fichier = new File(['x'], 'toit.jpg', { type: 'image/jpeg' })
    fireEvent.drop(container.querySelector('form'), { dataTransfer: { files: [fichier] } })
    expect(onDeposer).toHaveBeenCalledWith([fichier])
    expect(await screen.findByText('Fichier ajouté au chantier.')).toBeInTheDocument()
  })

  it('sans geste de dépôt, l’aide ne promet pas de glisser', () => {
    render(<FilChantier fil={fil} onNoter={vi.fn()} />)
    expect(screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })).toHaveAttribute('placeholder', 'Écrire une note…')
  })

  it('dépôt permis sans la note : la zone reçoit le fichier, sans champ ni « Noter »', async () => {
    const onDeposer = vi.fn().mockResolvedValue(undefined)
    render(<FilChantier fil={fil} onDeposer={onDeposer} />)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Noter' })).toBeNull()
    const fichier = new File(['x'], 'toit.jpg', { type: 'image/jpeg' })
    fireEvent.drop(screen.getByText('Glisser une photo ou un document ici'), { dataTransfer: { files: [fichier] } })
    expect(onDeposer).toHaveBeenCalledWith([fichier])
    expect(await screen.findByText('Fichier ajouté au chantier.')).toBeInTheDocument()
  })

  it('ni note ni dépôt : aucune zone, le fil reste lisible', () => {
    const { container } = render(<FilChantier fil={fil} />)
    expect(container.querySelector('.ch-fil__note')).toBeNull()
    expect(titres()).toHaveLength(fil.entrees.length)
  })

  it('« Noter » passe le texte saisi au geste de note puis vide la zone', async () => {
    const onNoter = vi.fn().mockResolvedValue(undefined)
    render(<FilChantier fil={fil} onNoter={onNoter} />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })
    await userEvent.type(champ, '  Client absent le matin ')
    await userEvent.click(screen.getByRole('button', { name: 'Noter' }))
    expect(onNoter).toHaveBeenCalledWith('Client absent le matin')
    expect(champ).toHaveValue('')
  })

  it('une entrée de statut est dite en phrase ; un titre sans flèche et les autres genres restent tels quels', () => {
    const base = fil.entrees[0]
    render(<FilChantier fil={{ ...fil, entrees: [
      { ...base, id: 's1', genre: 'statut', titre: 'Statut : Signé → Matériel commandé' },
      { ...base, id: 's2', genre: 'statut', titre: 'Chantier rouvert' },
      { ...base, id: 'n1', genre: 'note', titre: 'Remarque : A → B' },
    ] }} />)
    expect(titres()).toEqual(['Le chantier passe de « Signé » à « Matériel commandé »', 'Chantier rouvert', 'Remarque : A → B'])
  })

  it('passe 3 — le passage à « Planifié » dit la date de pose ; la création dit le devis et le vendeur', () => {
    const base = { ...fil.entrees[0], detail: null, auteur: 'Reda' }
    render(<FilChantier vendeur="Salma" fil={{ ...fil, entrees: [
      { ...base, id: 's1', genre: 'statut', titre: 'Statut : Matériel commandé → Planifié', detail: 'Pose prévue le 23 déc.' },
      { ...base, id: 's2', genre: 'statut', titre: 'Statut : Matériel commandé → Planifié', detail: 'Date à fixer' },
      { ...base, id: 'c1', genre: 'creation', titre: 'Chantier créé', detail: "Chantier créé à l'acceptation du devis DEV-1 par Nadia", auteur: null },
      { ...base, id: 'c2', genre: 'creation', titre: 'Chantier créé', detail: "Chantier créé à l'acceptation du devis DEV-2 (acceptation client en ligne)", auteur: null },
      { ...base, id: 'c3', genre: 'creation', titre: 'Devis signé : chantier créé tout seul', detail: 'DEV-3', auteur: 'Salma' },
      { ...base, id: 'c4', genre: 'creation', titre: 'Chantier créé', detail: null },
    ] }} />)
    expect(within(screen.getByRole('list')).getAllByRole('listitem').map((li) => [...li.querySelectorAll('span + div > span')].map((s) => s.textContent))).toEqual([
      ['Pose planifiée : 23 déc.', 'par Reda'],
      ['Le chantier passe de « Matériel commandé » à « Planifié »', 'Date à fixer · par Reda'],
      ['Devis accepté : chantier créé tout seul', 'DEV-1 · accepté par Nadia · vendu par Salma'],
      ['Devis accepté : chantier créé tout seul', 'DEV-2 · accepté en ligne par le client · vendu par Salma'],
      ['Devis signé : chantier créé tout seul', 'DEV-3 · vendu par Salma'],
      ['Chantier créé', 'par Reda'],
    ])
  })

  it('note en échec : le texte tapé reste et le refus est dit', async () => {
    const onNoter = vi.fn().mockRejectedValue(new Error('réseau'))
    render(<FilChantier fil={fil} onNoter={onNoter} />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })
    await userEvent.type(champ, 'Client absent')
    await userEvent.click(screen.getByRole('button', { name: 'Noter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La note n’a pas été enregistrée')
    expect(champ).toHaveValue('Client absent')
    expect(screen.getByRole('button', { name: 'Noter' })).toBeEnabled()
  })

  it('onSaisie : true quand la note est tapée ; false quand elle est vidée, enregistrée ou au démontage', async () => {
    const onSaisie = vi.fn()
    const { unmount } = render(<FilChantier fil={fil} onNoter={vi.fn().mockResolvedValue(undefined)} onSaisie={onSaisie} />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })
    await userEvent.type(champ, '  ')
    expect(onSaisie).not.toHaveBeenCalled()
    await userEvent.type(champ, 'ok')
    expect(onSaisie.mock.calls).toEqual([[true]])
    await userEvent.clear(champ)
    expect(onSaisie).toHaveBeenLastCalledWith(false)
    await userEvent.type(champ, 'ok')
    await userEvent.click(screen.getByRole('button', { name: 'Noter' }))
    expect(onSaisie).toHaveBeenLastCalledWith(false)
    await userEvent.type(champ, 'x')
    expect(onSaisie).toHaveBeenLastCalledWith(true)
    unmount()
    expect(onSaisie).toHaveBeenLastCalledWith(false)
  })

  it.each([['14 / 14', 'var(--ch-ok)'], ['3 / 5', 'var(--ch-or-texte)']])('pastille Matériel %s : verte seulement quand tout y est', (compte, couleur) => {
    render(<FilChantier fil={{ entrees: [], compteurs: {} }} materielPret={compte} />)
    expect(screen.getByText(compte).style.color).toBe(couleur)
  })

  it('au téléphone, l’invite de la note tient dans le champ', () => {
    const mm = window.matchMedia
    window.matchMedia = (q) => ({ matches: /max-width/.test(q), media: q, addEventListener() {}, removeEventListener() {} })
    try {
      render(<FilChantier fil={fil} onNoter={vi.fn()} onDeposer={vi.fn()} />)
      expect(screen.getByRole('textbox', { name: 'Écrire une note sur ce chantier' })).toHaveAttribute('placeholder', 'Écrire une note…')
      cleanup()
      // On ne glisse rien au téléphone : le dépôt seul n'y montre aucune zone.
      const { container } = render(<FilChantier fil={fil} onDeposer={vi.fn()} />)
      expect(container.querySelector('.ch-fil__note')).toBeNull()
    } finally { window.matchMedia = mm }
  })

  it.each([['Le client propose le 27 déc. au lieu du 26 déc..', 'Le client propose le 27 déc. au lieu du 26 déc.'], ['À voir en déc...', 'À voir en déc...']])(
    'point du mois abrégé : « %s » se lit « %s »', (servi, lu) => {
      render(<FilChantier fil={{ compteurs: {}, entrees: [{ id: 'n', genre: 'note', date_heure: '2026-12-20T09:00:00+01:00', titre: servi }] }} />)
      expect(titres()).toEqual([lu])
    })

  it.each([[0, 'Photos 0'], [null, 'Photos'], [9, 'Photos 9']])('compteur de photos servi %s : la pastille dit « %s »', (photos, nom) => {
    render(<FilChantier fil={{ entrees: [], compteurs: { photos } }} />)
    expect(screen.getByRole('button', { name: nom })).toBeInTheDocument()
  })

  it('P45-06 — une vignette refusée par le serveur est dite en mots, jamais une image cassée', () => {
    render(<FilChantier fil={fil} />)
    const photo = fil.entrees.find((e) => e.genre === 'photo')
    const li = screen.getByText(photo.titre).closest('li')
    const avant = within(li).getAllByRole('img').length
    fireEvent.error(within(li).getAllByRole('img')[0])
    expect(within(li).queryAllByRole('img')).toHaveLength(avant - 1)
    expect(within(li).getByText('Photo non accessible')).toBeInTheDocument()
    within(li).getAllByRole('img').forEach((i) => fireEvent.error(i))
    expect(within(li).getByText(`${avant} photos non accessibles`)).toBeInTheDocument()
  })

  it.each([['3 photos ajoutées', 3, 3, null], ['1 photo ajoutée', 1, 1, null], ['Photos ajoutées', 4, 2, '+2'], ['12 photos ajoutées', 4, 2, '+10']])(
    '« %s » avec %i vignettes : %i montrées, reste %s', (titre, n, montrees, reste) => {
      const vignettes = Array.from({ length: n }, (_, i) => ({ id: i, url: `/p/${i}`, nom: `p${i}` }))
      render(<FilChantier fil={{ compteurs: {}, entrees: [{ id: 'p', genre: 'photo', date_heure: '2026-12-20T09:00:00+01:00', titre, vignettes }] }} />)
      expect(screen.getAllByRole('img')).toHaveLength(montrees)
      expect(document.querySelector('.ch-fil__reste')?.textContent ?? null).toBe(reste)
    })

  it('dans la fiche, « +7 » mène aux photos du chantier', async () => {
    const onPastille = vi.fn()
    render(<FilChantier fil={fil} onPastille={onPastille} />)
    await userEvent.click(screen.getByRole('button', { name: 'Voir les photos du chantier (7 de plus)' }))
    expect(onPastille).toHaveBeenCalledWith('photos')
  })

  it('maquette : la ligne d’un message WhatsApp au client est dorée, les autres restent grises', () => {
    const entree = (id, genre, detail) => ({ id, genre, date_heure: '2026-12-16T16:05:00+01:00', titre: `t-${id}`, detail })
    render(<FilChantier fil={{ compteurs: {}, entrees: [entree('a', 'message_client', 'Envoyé'), entree('b', 'note', 'WhatsApp · lu, pas encore de réponse'), entree('c', 'note', 'Rappeler demain')] }} />)
    const couleur = (t) => screen.getByText(t).getAttribute('style')
    expect(couleur('Envoyé')).toContain('--ch-or-texte')
    expect(couleur('WhatsApp · lu, pas encore de réponse')).toContain('--ch-or-texte')
    expect(couleur('Rappeler demain')).toContain('--ch-texte-2')
  })

  it('T6-6 — une vignette du fil s’ouvre en grand', () => {
    render(<FilChantier fil={fil} />)
    const photo = fil.entrees.find((e) => e.genre === 'photo')
    const liens = within(screen.getByText(photo.titre).closest('li')).getAllByRole('link', { name: /^Voir en grand/ })
    expect(liens.map((a) => a.getAttribute('href'))).toEqual(photo.vignettes.slice(0, 2).map((v) => v.url))
    expect(liens[0]).toHaveAttribute('target', '_blank')
  })
})

// Sortie de lot 5, D3 — même règle sur la fiche et sur la réception.
const ADMIN_VENTES = { user: { portee: 'interne' }, role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'ventes_creer'] }
const TECHNICIEN = { user: { portee: 'interne' }, role: 'normal', role_nom: 'Technicien', permissions: ['intervention_gerer'] }
const sous = (auth, noeud) => render(<Provider store={configureStore({ reducer: { auth: () => auth } })}>{noeud}</Provider>)

const filPhoto = {
  compteurs: {},
  entrees: [{ id: 'p1', genre: 'photo', date_heure: '2026-12-22T10:00:00+01:00', titre: '3 photos ajoutées',
    vignettes: [{ id: 1, url: '/api/django/records/attachments/1/download/', nom: 'Toit' }] }],
}
const verifs = (
  <Verifications id={101} courant="non" lecture={{ fiche: null, points: [{ cle: 'x', titre: 'Essai', etat: 'oui', mot: 'conforme' }] }}
    bilan={{ compte: null, complet: false, refuses: null }} resultat={null} dateEssai={null} agricole
    reception={{ chantier_nettoye: { id: 9, url: '/api/django/installations/interventions/7/photos/9/fichier/', ajoutee_le: '2026-12-22T10:00:00+01:00' } }} />
)

describe('D3 — une photo que le serveur refuse à ce profil n’est jamais demandée', () => {
  it.each([['fil de la fiche', <FilChantier key="f" fil={filPhoto} />], ['réception', verifs]])('Admin Ventes, %s : la phrase, aucune image ni lien', (_ou, noeud) => {
    const { container } = sous(ADMIN_VENTES, noeud)
    expect(screen.getByText('Photos réservées à l’équipe du chantier')).toBeInTheDocument()
    expect(container.querySelector('img, a[href*="attachments"], a[href*="fichier"]')).toBeNull()
  })

  it.each([['fil de la fiche', <FilChantier key="f" fil={filPhoto} />], ['réception', verifs]])('Technicien, %s : la photo est montrée', (_ou, noeud) => {
    const { container } = sous(TECHNICIEN, noeud)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(screen.queryByText('Photos réservées à l’équipe du chantier')).toBeNull()
  })
})
