import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { apercu, oublierApercus } from '../lib/fiche'
import CaseRonde from './CaseRonde'
import Etoile from './Etoile'
import LigneTache from './LigneTache'

/* TCH44 — la ligne de tâche rend l'`exemple` d'item.json ; Tab → Actions → item ; un échec
   réseau remet la case en arrière ; la 4e étoile est refusée. Les 44 px se mesurent en TCH134. */

const AUJOURDHUI = '2026-11-17'
const item = () => structuredClone(exempleContrat('taches', 'item'))

function trouverActivite(noeud) {
  if (Array.isArray(noeud)) {
    for (const x of noeud) { const r = trouverActivite(x); if (r) return r }
  } else if (noeud && typeof noeud === 'object') {
    if (noeud.type === 'activite') return noeud
    for (const x of Object.values(noeud)) { const r = trouverActivite(x); if (r) return r }
  }
  return null
}

const monter = (props = {}) => render(
  <div role="list"><LigneTache item={item()} aujourdhui={AUJOURDHUI} {...props} /></div>,
)

describe('TCH44 — LigneTache rend l\'ITEM du contrat', () => {
  it('titre, projet, échéance, durée, heure et étoile viennent des données', () => {
    const { container } = monter()
    const ligne = container.querySelector('.ligne')
    expect(within(ligne).getByRole('button', { name: 'Devis Settat' })).toBeInTheDocument()
    expect(ligne.querySelector('.titre')).toHaveTextContent('Devis Settat')
    expect(ligne.querySelector('.meta')).toHaveTextContent('échéance jeu. 19')
    expect(ligne.querySelector('.meta')).toHaveTextContent('1 h')
    expect(ligne.querySelector('.meta [data-p="vert"] .projet-nom')).toHaveTextContent('Ventes')
    expect(ligne.querySelector('.heure')).toHaveTextContent('10:00')
    expect(screen.getByRole('img', { name: 'Essentielle' })).toBeInTheDocument()
    // une liste à plat : aucune bordure ni carte par tâche, une seule ligne d'élément de liste
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('la case a pour nom « Marquer « titre » comme faite » et la ligne faite reste barrée', () => {
    const faite = { ...item(), statut: 'fait' }
    const { container } = render(<LigneTache item={faite} aujourdhui={AUJOURDHUI} />)
    expect(container.querySelector('.ligne')).toHaveClass('faite')
    expect(screen.getByRole('checkbox', { name: 'Marquer « Devis Settat » comme faite' })).toBeChecked()
  })

  it('priorité haute = drapeau (jamais une teinte), échéance du jour = rouge (le retard : TT-112)', () => {
    const urgente = { ...item(), priorite: 3, essentielle: false, echeance: AUJOURDHUI }
    const { container } = render(<LigneTache item={urgente} aujourdhui={AUJOURDHUI} />)
    expect(screen.getByRole('img', { name: 'Priorité haute' })).toBeInTheDocument()
    expect(container.querySelector('.meta .alerte')).toHaveTextContent("échéance aujourd'hui")
  })

  it('passe visuelle n° 53 — fin de ligne « heure, ★ ou drapeau » : drapeau avant l\'heure, jamais à côté de ★', () => {
    const { container, unmount } = render(<LigneTache item={{ ...item(), priorite: 3, essentielle: false }} aujourdhui={AUJOURDHUI} />)
    const fin = [...container.querySelector('.ligne-fin .ligne-fin-masque').children] // couture L7 : l'enveloppe qui se cache sous la pastille
    expect(fin[0]).toHaveClass('drapeau')
    expect(fin[1]).toHaveClass('heure')
    unmount()
    render(<LigneTache item={{ ...item(), priorite: 3, essentielle: true }} aujourdhui={AUJOURDHUI} />)
    expect(screen.getByRole('img', { name: 'Essentielle' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Priorité haute' })).toBeNull()
  })

  it('une activité de l\'ERP porte « Activité ERP » et son lien', () => {
    const activite = trouverActivite(exempleContrat('taches', 'aujourdhui'))
    expect(activite).not.toBeNull()
    const { container } = render(<LigneTache item={activite} aujourdhui={AUJOURDHUI} />)
    const meta = container.querySelector('.meta')
    expect(meta).toHaveTextContent('Activité ERP')
    expect(meta).toHaveTextContent(activite.lien.libelle)
    expect(screen.queryByRole('button', { name: /Essentielle/ })).toBeNull()
  })

  it('en vue Projet la méta montre le Quand ; la puce « Aujourd\'hui » d\'une ligne proposée appelle onGarder', async () => {
    const onGarder = vi.fn()
    render(<LigneTache item={item()} aujourdhui={AUJOURDHUI} contexte="projet" propose onGarder={onGarder} />)
    expect(document.querySelector('.meta .fort')).toHaveTextContent("aujourd'hui")
    await userEvent.setup().click(screen.getByRole('button', { name: `Mettre « ${item().titre} » aujourd'hui` }))
    expect(onGarder).toHaveBeenCalledWith(expect.objectContaining({ id: 20 }))
  })

  it('R3-151 (C-20) — la puce de Proposé dit « Aujourd\'hui », le mot seul, sans « + » ; son nom lu nomme la tâche', () => {
    render(<LigneTache item={item()} aujourdhui={AUJOURDHUI} propose onGarder={() => {}} />)
    const garder = screen.getByRole('button', { name: `Mettre « ${item().titre} » aujourd'hui` })
    expect(garder.querySelector('svg')).toBeNull()
    expect(garder).toHaveTextContent(/^Aujourd'hui$/)
  })
})

describe('R3-061 — chaque ligne dépose ce qu\'elle sait de sa tâche : la fiche s\'ouvre dessus sans attendre', () => {
  afterEach(() => { oublierApercus() })

  it('une ligne de tâche rendue : son item est l\'aperçu de la fiche ; changé, l\'aperçu suit', () => {
    const { rerender } = monter()
    expect(apercu(20)).toMatchObject({ id: 20, titre: 'Devis Settat', lock_version: 4 })
    rerender(<div role="list"><LigneTache item={{ ...item(), titre: 'Devis Settat signé', lock_version: 5 }} aujourdhui={AUJOURDHUI} /></div>)
    expect(apercu(20)).toMatchObject({ titre: 'Devis Settat signé', lock_version: 5 })
  })
})

describe('TCH44 — clavier : Tab → Actions → item (sans balayage ni glisser)', () => {
  it('Tab parcourt case, titre puis Actions ; Entrée ouvre le menu de l\'appui long', async () => {
    const onAction = vi.fn()
    const onReporter = vi.fn()
    const user = userEvent.setup()
    monter({ onAction, onReporter, reporterLibelle: 'lun. 23' })

    await user.tab()
    expect(screen.getByRole('checkbox', { name: /Marquer/ })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Devis Settat' })).toHaveFocus()
    await user.tab()
    const actions = screen.getByRole('button', { name: 'Actions pour « Devis Settat »' })
    expect(actions).toHaveFocus()

    await user.keyboard('{Enter}')
    const menu = await screen.findByRole('menu')
    const libelles = within(menu).getAllByRole('menuitem').map((el) => el.textContent)
    expect(libelles).toEqual([
      'Reporter à lun. 23', 'Choisir un jour', 'Plus tard', 'Changer de projet…', 'Plus essentielle', 'En attente de…', 'Priorité', 'Abandonner', 'Supprimer',
    ])
    await user.click(within(menu).getByRole('menuitem', { name: 'Choisir un jour' }))
    expect(onAction).toHaveBeenCalledWith('choisir_jour', expect.objectContaining({ id: 20 }))
  })

  it('« Reporter à lun. 23 » du menu vaut le balayage gauche complet', async () => {
    const onReporter = vi.fn()
    const onAnnonce = vi.fn()
    const user = userEvent.setup()
    monter({ onReporter, onAnnonce, reporterLibelle: 'lun. 23' })
    await user.click(screen.getByRole('button', { name: 'Actions pour « Devis Settat »' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Reporter à lun. 23' }))
    expect(onReporter).toHaveBeenCalledTimes(1)
    expect(onAnnonce).toHaveBeenCalledWith('Reportée à lun. 23')
  })

  it('C16 — une tâche faite n\'offre « Reporter » ni au menu ni au balayage', async () => {
    const user = userEvent.setup()
    const { container } = monter({ item: { ...item(), statut: 'fait' }, reporterLibelle: 'lun. 23' })
    await user.click(screen.getByRole('button', { name: 'Actions pour « Devis Settat »' }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: /^Reporter/ })).toBeNull()
    expect(container.querySelector('.action.reporter')).toBeNull()
  })

  it('le clic-droit ouvre le même menu', async () => {
    monter()
    fireEvent.contextMenu(document.querySelector('.ligne'))
    expect(await screen.findByRole('menu')).toBeInTheDocument()
  })
})

describe('TCH44 — case ronde : optimiste, retour arrière si échec', () => {
  it('cocher annonce « Fait : titre » et garde la case cochée', async () => {
    const onTerminer = vi.fn().mockResolvedValue({})
    const onAnnonce = vi.fn()
    const user = userEvent.setup()
    monter({ onTerminer, onAnnonce })
    const case_ = screen.getByRole('checkbox', { name: /Marquer/ })
    await user.click(case_)
    expect(case_).toBeChecked()
    expect(onTerminer).toHaveBeenCalledWith(expect.objectContaining({ id: 20 }), true)
    await waitFor(() => expect(onAnnonce).toHaveBeenCalledWith('Fait : Devis Settat'))
  })

  it('échec réseau : la case revient, rien n\'est annoncé', async () => {
    const onTerminer = vi.fn().mockRejectedValue(new Error('Network Error'))
    const onAnnonce = vi.fn()
    const user = userEvent.setup()
    monter({ onTerminer, onAnnonce })
    const case_ = screen.getByRole('checkbox', { name: /Marquer/ })
    await user.click(case_)
    await waitFor(() => expect(onTerminer).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(case_).not.toBeChecked())
    expect(onAnnonce).not.toHaveBeenCalled()
  })

  it('l\'optimiste se règle sur la prop dès que le parent change `coche`', async () => {
    const { rerender } = render(<CaseRonde coche={false} titre="T" onBasculer={() => Promise.resolve()} />)
    await userEvent.setup().click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).toBeChecked()
    rerender(<CaseRonde coche titre="T" onBasculer={() => Promise.resolve()} />)
    expect(screen.getByRole('checkbox')).toBeChecked()
    rerender(<CaseRonde coche={false} titre="T" onBasculer={() => Promise.resolve()} />)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('sélection : la case se nomme « Sélectionner : titre » ; une ligne de liste n\'a pas d\'aria-selected (interdit sur listitem)', async () => {
    const onBasculer = vi.fn()
    const user = userEvent.setup()
    const onOuvrir = vi.fn()
    const { container } = monter({ selection: { actif: true, selectionnee: false, onBasculer }, onOuvrir })
    await userEvent.click(container.querySelector('.ligne-corps-bouton')) // le nom coche aussi, sans ouvrir la fiche
    expect(onOuvrir).not.toHaveBeenCalled()
    expect(onBasculer).toHaveBeenCalledTimes(1)
    onBasculer.mockClear()
    await user.click(screen.getByRole('checkbox', { name: 'Sélectionner : Devis Settat' }))
    expect(onBasculer).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('listitem')).not.toHaveAttribute('aria-selected')
  })
})

describe('TCH44 — Étoile : 3 au plus', () => {
  it('la 4e est refusée : onRefus, jamais onBasculer', async () => {
    const onBasculer = vi.fn()
    const onRefus = vi.fn()
    render(<Etoile active={false} nbEssentielles={3} onBasculer={onBasculer} onRefus={onRefus} titre="T" />)
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Essentielle : T' }))
    expect(onRefus).toHaveBeenCalledTimes(1)
    expect(onBasculer).not.toHaveBeenCalled()
  })

  it('la 3e passe ; retirer une étoile posée passe toujours', async () => {
    const onBasculer = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(<Etoile active={false} nbEssentielles={2} onBasculer={onBasculer} titre="T" />)
    await user.click(screen.getByRole('checkbox'))
    expect(onBasculer).toHaveBeenLastCalledWith(true)
    rerender(<Etoile active nbEssentielles={3} onBasculer={onBasculer} titre="T" />)
    await user.click(screen.getByRole('checkbox'))
    expect(onBasculer).toHaveBeenLastCalledWith(false)
  })
})

describe('TCH44 — balayage tactile', () => {
  const poser = (cible, type, x, y = 100) => {
    const e = new Event(type, { bubbles: true })
    Object.assign(e, { clientX: x, clientY: y, pointerType: 'touch', pointerId: 1 })
    fireEvent(cible, e)
  }

  it('un balayage gauche COMPLET reporte ; un balayage court révèle Reporter et Choisir un jour', () => {
    const onReporter = vi.fn()
    const { container } = monter({ onReporter, reporterLibelle: 'lun. 23' })
    const ligne = container.querySelector('.ligne')
    // court : révèle
    poser(ligne, 'pointerdown', 300)
    poser(ligne, 'pointermove', 220)
    poser(ligne, 'pointerup', 220)
    expect(onReporter).not.toHaveBeenCalled()
    expect(ligne).toHaveClass('glisse-gauche')
    expect(screen.getByRole('button', { name: 'Reporter à lun. 23' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choisir un jour' })).toBeInTheDocument()
  })

  it('un balayage gauche complet déclenche Reporter et la ligne reste en place', () => {
    const onReporter = vi.fn()
    const { container } = monter({ onReporter, reporterLibelle: 'lun. 23' })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 340)
    poser(ligne, 'pointermove', 100)
    poser(ligne, 'pointerup', 100)
    expect(onReporter).toHaveBeenCalledTimes(1)
    expect(ligne).not.toHaveClass('glisse-gauche')
  })
})

describe('R3-063 (choix C-23) — l\'appui long au doigt ouvre une feuille du bas TITRÉE de la tâche, pas un menu de bureau', () => {
  const poser = (cible, type, x, y = 100) => {
    const e = new Event(type, { bubbles: true })
    Object.assign(e, { clientX: x, clientY: y, pointerType: 'touch', pointerId: 1 })
    fireEvent(cible, e)
  }
  const appuiLong = async (ligne) => {
    poser(ligne, 'pointerdown', 200)
    await act(async () => { vi.advanceTimersByTime(520) })
  }
  afterEach(() => { vi.useRealTimers() })

  it('feuille « Devis Settat » : les mêmes actions que ⋯, rangées pleine largeur ; la ligne reste surlignée tant qu\'elle est ouverte', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const onAction = vi.fn()
    const { container } = render(
      <div className="tch"><div role="list"><LigneTache item={item()} aujourdhui={AUJOURDHUI} onAction={onAction} onReporter={() => {}} reporterLibelle="lun. 23" /></div></div>,
    )
    const ligne = container.querySelector('.ligne')
    await appuiLong(ligne)
    const feuille = screen.getByRole('dialog', { name: 'Devis Settat' })
    expect(screen.queryByRole('menu')).toBeNull() // plus le menu déroulant du bureau
    expect(within(feuille).getByText('Devis Settat')).toHaveClass('feuille-titre')
    expect(within(feuille).getAllByRole('button').filter((b) => b.classList.contains('action-ligne')).map((b) => b.textContent)).toEqual([
      'Reporter à lun. 23', 'Choisir un jour', 'Plus tard', 'Changer de projet…', 'Plus essentielle', 'En attente de…', 'Priorité', 'Abandonner', 'Supprimer',
    ])
    expect(ligne).toHaveClass('en-actions')
    // un NOUVEAU toucher (le doigt qui a ouvert la feuille a été levé) : pointerdown puis click
    const choisir = within(feuille).getByRole('button', { name: 'Choisir un jour' })
    poser(choisir, 'pointerdown', 200, 300)
    fireEvent.click(choisir)
    // la feuille se ferme d'abord (son entrée d'historique retirée), PUIS le geste ouvre la sienne
    await waitFor(() => expect(onAction).toHaveBeenCalledWith('choisir_jour', expect.objectContaining({ id: 20 })))
    expect(screen.queryByRole('dialog', { name: 'Devis Settat' })).toBeNull()
    expect(ligne).not.toHaveClass('en-actions')
  })

  it('le clic droit (souris) ouvre toujours le menu ⋯ ; au doigt, Android qui envoie aussi `contextmenu` n\'ouvre pas les deux', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { container } = monter()
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 200)
    fireEvent.contextMenu(ligne)
    await act(async () => { vi.advanceTimersByTime(520) })
    expect(screen.getByRole('dialog', { name: 'Devis Settat' })).toBeInTheDocument()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  /* R4-21 — le relâcher du doigt qui a OUVERT la feuille ne déclenche rien : le navigateur envoie, dans un ordre qui
     varie (Chromium : pointerup, touchend, puis un click sur ce qui est passé sous le doigt ; Safari : parfois aucun
     click), un click sur « Choisir un jour », « Priorité » ou le voile. Seul un NOUVEAU toucher agit. */
  const ordres = {
    'pointerup, touchend, click': (ligne, cible) => {
      poser(ligne, 'pointerup', 200)
      fireEvent.touchEnd(ligne)
      fireEvent.click(cible)
    },
    'click avant pointerup': (ligne, cible) => {
      fireEvent.click(cible)
      poser(ligne, 'pointerup', 200)
    },
    'click seul (sans pointerup)': (ligne, cible) => { fireEvent.click(cible) },
  }
  for (const [ordre, relacher] of Object.entries(ordres)) {
    for (const nom of ['Choisir un jour', 'Priorité', 'voile']) {
      it(`R4-21 — relâcher (${ordre}) sur « ${nom} » : rien ne part, la feuille reste ouverte ; un nouveau toucher agit`, async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const onAction = vi.fn()
        const { container } = render(
          <div className="tch"><div role="list"><LigneTache item={item()} aujourdhui={AUJOURDHUI} onAction={onAction} onReporter={() => {}} reporterLibelle="lun. 23" /></div></div>,
        )
        const ligne = container.querySelector('.ligne')
        await appuiLong(ligne)
        const feuille = screen.getByRole('dialog', { name: 'Devis Settat' })
        const cible = nom === 'voile' ? container.querySelector('.voile') : within(feuille).getByRole('button', { name: nom })
        await act(async () => { relacher(ligne, cible) })
        expect(onAction).not.toHaveBeenCalled()
        expect(screen.getByRole('dialog', { name: 'Devis Settat' })).toBeInTheDocument()
        // un vrai toucher ensuite : le geste part
        const priorite = within(feuille).getByRole('button', { name: 'Priorité' })
        poser(priorite, 'pointerdown', 200, 400)
        fireEvent.click(priorite)
        await waitFor(() => expect(onAction).toHaveBeenCalledWith('priorite', expect.objectContaining({ id: 20 })))
        expect(onAction).toHaveBeenCalledTimes(1)
      })
    }
  }
})

describe('R2-016 — balayer vers la droite coche (le plafond du glissement ne bloque plus le seuil)', () => {
  const poser = (cible, type, x, y = 100) => {
    const e = new Event(type, { bubbles: true })
    Object.assign(e, { clientX: x, clientY: y, pointerType: 'touch', pointerId: 1 })
    fireEvent(cible, e)
  }

  it('un balayage droit COMPLET (au-delà de la moitié de la ligne) coche, et la ligne reste en place', async () => {
    const onTerminer = vi.fn().mockResolvedValue({})
    const onAnnonce = vi.fn()
    const { container } = monter({ onTerminer, onAnnonce })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 20)
    poser(ligne, 'pointermove', 120)
    poser(ligne, 'pointermove', 220)
    poser(ligne, 'pointermove', 300) // 280 px de doigt : le plafond d'affichage (172) ne doit pas compter
    poser(ligne, 'pointerup', 300)
    expect(onTerminer).toHaveBeenCalledWith(expect.objectContaining({ id: 20 }), true)
    expect(ligne).not.toHaveClass('glisse-droite')
    await waitFor(() => expect(onAnnonce).toHaveBeenCalledWith('Fait : Devis Settat'))
  })

  it('un balayage droit court révèle « Fait » sans cocher ; un petit mouvement involontaire ne révèle ni ne coche rien', () => {
    const onTerminer = vi.fn().mockResolvedValue({})
    const { container } = monter({ onTerminer })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 20)
    poser(ligne, 'pointermove', 110)
    poser(ligne, 'pointerup', 110)
    expect(onTerminer).not.toHaveBeenCalled()
    expect(ligne).toHaveClass('glisse-droite')
    expect(screen.getByRole('button', { name: 'Fait : Devis Settat' })).toBeInTheDocument()
    // refermée, puis un décalage de 30 px lâché : rien
    fireEvent.click(screen.getByRole('button', { name: 'Devis Settat' }))
    poser(ligne, 'pointerdown', 20)
    poser(ligne, 'pointermove', 50)
    poser(ligne, 'pointerup', 50)
    expect(onTerminer).not.toHaveBeenCalled()
    expect(ligne).not.toHaveClass('glisse-droite')
  })

  it("un mouvement surtout vertical (défilement de la liste) n'est jamais pris pour un balayage", () => {
    const onTerminer = vi.fn()
    const onReporter = vi.fn()
    const { container } = monter({ onTerminer, onReporter })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 100, 100)
    poser(ligne, 'pointermove', 140, 200) // 40 px de côté, 100 px de haut : c'est du défilement
    poser(ligne, 'pointermove', 300, 400)
    poser(ligne, 'pointerup', 300, 400)
    expect(onTerminer).not.toHaveBeenCalled()
    expect(onReporter).not.toHaveBeenCalled()
    expect(ligne.getAttribute('style')).toBeNull()
  })
})

describe("R2-017 — la pastille « → ven. 20 » prend la place de la colonne de fin : la ligne ne change pas de hauteur", () => {
  it("avec une estampille, la colonne de fin ne MONTRE que la pastille : l'heure, le drapeau et l'étoile restent à leur place, cachés (la ligne ne bouge pas)", () => {
    const { container } = monter({ item: { ...item(), priorite: 3, essentielle: false }, estampille: '→ ven. 20' })
    const fin = container.querySelector('.ligne-fin')
    expect(fin.querySelector('.estampille')).toHaveTextContent('→ ven. 20')
    // couture L7 : cachés (visibility: hidden, inertes), jamais retirés — au bureau la ligne passait de 80 à 58 px
    const masque = fin.querySelector('.ligne-fin-masque')
    expect(masque).toHaveClass('masquee')
    expect(masque).toHaveAttribute('aria-hidden', 'true')
    expect(masque).toHaveAttribute('inert')
    expect(masque.querySelector('.heure')).toHaveTextContent('10:00')
    expect(screen.queryByRole('img', { name: 'Priorité haute' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /Essentielle/ })).toBeNull()
    expect(screen.queryByRole('img', { name: 'Essentielle' })).toBeNull()
  })

  it("sans estampille, l'heure, le drapeau et l'étoile reviennent", () => {
    const { container } = monter({ item: { ...item(), priorite: 3, essentielle: false } })
    const fin = container.querySelector('.ligne-fin')
    expect(fin.querySelector('.estampille')).toBeNull()
    expect(fin.querySelector('.ligne-fin-masque')).not.toHaveClass('masquee')
    expect(fin.querySelector('.ligne-fin-masque')).not.toHaveAttribute('inert')
    expect(fin.querySelector('.heure')).toHaveTextContent('10:00')
    expect(screen.getByRole('img', { name: 'Priorité haute' })).toBeInTheDocument()
  })
})

describe('R2-018 — « 2 h » se lit comme une durée, pas comme « à 2 h »', () => {
  it('la durée porte un sablier et se lit « Durée : 1 h »', () => {
    const { container } = monter()
    const duree = [...container.querySelectorAll('.meta > span')].find((s) => s.textContent.includes('1 h'))
    expect(duree.querySelector('svg')).not.toBeNull()
    expect(duree).toHaveTextContent('Durée : 1 h')
    expect(duree.querySelector('.sr')).toHaveTextContent('Durée :')
  })

  it('dans un groupe titré du nom du projet, le nom n\'est pas répété sur la ligne ; ailleurs il reste', () => {
    const { container, unmount } = monter({ groupeTitre: 'Ventes' })
    expect(container.querySelector('.meta .projet-nom')).toBeNull()
    expect(container.querySelector('.meta')).toHaveTextContent('échéance jeu. 19')
    unmount()
    const { container: autre } = monter({ groupeTitre: 'Salon Solaire Expo' })
    expect(autre.querySelector('.meta .projet-nom')).toHaveTextContent('Ventes')
  })

  it('une méta courte (au plus deux puces brèves) pose `meta-courte` : la méta peut tenir sur la ligne du titre', () => {
    const courte = { ...item(), projet: null }
    const { container, unmount } = monter({ item: courte })
    expect(container.querySelector('.ligne-corps')).toHaveClass('meta-courte')
    unmount()
    // trois puces (échéance, durée, projet) : trop pour la ligne du titre
    const { container: longue, unmount: u2 } = monter()
    expect(longue.querySelector('.ligne-corps')).not.toHaveClass('meta-courte')
    u2()
    // un lien ou une raison longue : jamais courte
    const { container: lien } = monter({ item: { ...courte, lien: { cible: 'ventes.devis', id: 1, libelle: 'DEV-2026-11-0042', url: '/x', etat: 'ok' } } })
    expect(lien.querySelector('.ligne-corps')).not.toHaveClass('meta-courte')
  })
})

describe('R2-032 — balayage : actions dévoilées proportionnellement, ligne ouverte qui se referme', () => {
  const poser = (cible, type, x, y = 100) => {
    const e = new Event(type, { bubbles: true })
    Object.assign(e, { clientX: x, clientY: y, pointerType: 'touch', pointerId: 1 })
    fireEvent(cible, e)
  }

  it('à mi-course, les actions se partagent la largeur découverte : plus de bande grise seule à côté de la ligne', () => {
    const { container } = monter({ reporterLibelle: 'lun. 23' })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 300)
    poser(ligne, 'pointermove', 200)
    const actions = container.querySelector('.actions.droite')
    expect(actions.style.width).toBe('100px')
    expect(actions.style.left).toBe('auto')
    const boutons = [...actions.querySelectorAll('.action')]
    expect(boutons).toHaveLength(2)
    boutons.forEach((b) => { expect(b.style.flexGrow).toBe('1'); expect(b.style.flexBasis).toBe('0px'); expect(b.style.width).toBe('auto') })
    poser(ligne, 'pointerup', 200)
  })

  it('un balayage vers la droite dévoile « Fait » à la largeur du doigt', () => {
    const { container } = monter()
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 20)
    poser(ligne, 'pointermove', 90)
    const actions = container.querySelector('.actions:not(.droite)')
    expect(actions.style.width).toBe('70px')
    expect(actions.style.right).toBe('auto')
    poser(ligne, 'pointerup', 90)
  })

  it("une ligne ouverte se referme au premier toucher ailleurs, et ce toucher n'ouvre rien d'autre", async () => {
    const onOuvrir = vi.fn()
    render(
      <div role="list">
        <LigneTache item={{ ...item(), id: 1, titre: 'Première' }} aujourdhui={AUJOURDHUI} reporterLibelle="lun. 23" onOuvrir={onOuvrir} />
        <LigneTache item={{ ...item(), id: 2, titre: 'Seconde' }} aujourdhui={AUJOURDHUI} onOuvrir={onOuvrir} />
      </div>,
    )
    const [premiere] = document.querySelectorAll('.ligne')
    poser(premiere, 'pointerdown', 300)
    poser(premiere, 'pointermove', 220)
    poser(premiere, 'pointerup', 220)
    expect(premiere).toHaveClass('glisse-gauche')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Seconde' }))
    expect(premiere).not.toHaveClass('glisse-gauche')
    expect(onOuvrir).not.toHaveBeenCalled() // le toucher a refermé la première, il n'a pas ouvert la seconde
    // et le toucher d'après, lui, ouvre normalement
    await userEvent.setup().click(screen.getByRole('button', { name: 'Seconde' }))
    expect(onOuvrir).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }))
  })

  it("toucher la ligne ouverte elle-même ne la referme pas par le toucher « ailleurs » (ses boutons restent actifs)", async () => {
    const onChoisirJour = vi.fn()
    const { container } = monter({ onChoisirJour, reporterLibelle: 'lun. 23' })
    const ligne = container.querySelector('.ligne')
    poser(ligne, 'pointerdown', 300)
    poser(ligne, 'pointermove', 220)
    poser(ligne, 'pointerup', 220)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Choisir un jour' }))
    expect(onChoisirJour).toHaveBeenCalledWith(expect.objectContaining({ id: 20 }))
  })
})

describe('R2-028 — la ligne dit qu\'il y a une note, une check-list, un rappel (comme Things)', () => {
  const indices = (container) => [...container.querySelectorAll('.meta .indice')].map((e) => e.textContent)

  it('une tâche avec note, check-list et rappel porte trois indices discrets, dans cet ordre', () => {
    const riche = { ...item(), notes: 'Appeler avant 11 h.', checklist: { faits: 1, total: 2 }, rappel: { jour: AUJOURDHUI, heure: '09:45' } }
    const { container } = monter({ item: riche })
    expect(indices(container)).toEqual(['Note', 'Check-list : 1/2', 'Rappel à 09:45'])
    // des icônes décoratives : la lecture d'écran n'entend que les libellés
    container.querySelectorAll('.meta .indice svg').forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'))
  })

  it('la note se lit aussi du drapeau `a_notes` d\'une liste (les notes elles-mêmes ne sont servies que par la fiche)', () => {
    // l'ITEM servi par la liste (item.json) : la tâche 20 porte une note, `notes` absent, `a_notes: true`
    expect(item()).not.toHaveProperty('notes')
    expect(item().a_notes).toBe(true)
    const { container } = monter()
    expect(indices(container)).toEqual(['Note'])
  })

  it('rien à dire, rien d\'affiché : ni note vide, ni check-list absente, ni rappel d\'une tâche faite', () => {
    const { container, unmount } = monter({ item: { ...item(), a_notes: false, notes: '', checklist: null, rappel: null } })
    expect(indices(container)).toEqual([])
    unmount()
    const faite = { ...item(), a_notes: false, statut: 'fait', rappel: { jour: AUJOURDHUI, heure: '09:45' } }
    expect(indices(monter({ item: faite }).container)).toEqual([])
  })

  it('un rappel d\'un autre jour dit son jour ; les indices ne comptent pas dans la méta brève', () => {
    const autre = { ...item(), a_notes: false, projet: null, rappel: { jour: '2026-11-20', heure: '09:45' }, checklist: { faits: 0, total: 3 } }
    const { container } = monter({ item: autre })
    expect(indices(container)).toEqual(['Check-list : 0/3', 'Rappel ven. 20 à 09:45'])
    expect(container.querySelector('.ligne-corps')).toHaveClass('meta-courte') // échéance + durée seulement
  })
})

describe('Passe visuelle n° 46 — résultats de la Recherche (mot surligné, méta de statut)', () => {
  // le balisage d'une ligne SANS les props de la recherche, figé AVANT leur ajout (ids de Radix et tracés des icônes retirés)
  // (les alias de classe d'icône changent d'une version de lucide à l'autre : `lucide-more-horizontal` n'est pas comparé)
  const balisage = (container) => container.innerHTML.replace(/ (id|aria-controls|d)="[^"]*"/g, '').replace(/ lucide-more-horizontal/g, '')

  it('une ligne sans ces props rend exactement comme avant (balisage figé)', () => {
    const { container } = monter({ item: { ...item(), a_notes: false } }) // figé sans l'indice « note » (R2-028)
    expect(balisage(container)).toMatchInlineSnapshot(`"<div role="list"><div class="ligne-cadre" role="listitem" data-ligne="tache:20"><div class="ligne"><button type="button" role="checkbox" aria-checked="false" aria-label="Marquer « Devis Settat » comme faite" class="case"><span class="rond"><svg viewBox="0 0 24 24" aria-hidden="true"><path></path></svg></span></button><div class="ligne-corps"><button type="button" class="ligne-corps-bouton"><span class="titre" dir="auto">Devis Settat</span></button><div class="meta"><span class="fort chiffres">échéance jeu. 19</span><span class="meta-duree chiffres"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-hourglass i i-14" aria-hidden="true"><path></path><path></path><path></path><path></path></svg><span class="sr">Durée : </span>1 h</span><span data-p="vert"><i class="point"></i><span class="projet-nom">Ventes</span></span></div></div><div class="ligne-fin"><span class="ligne-fin-masque"><span class="heure chiffres">10:00</span><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-star i i-16 etoile" aria-label="Essentielle" role="img"><path></path></svg></span></div><button type="button" class="ligne-actions" aria-label="Actions pour « Devis Settat »" aria-haspopup="menu" aria-expanded="false" data-state="closed"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-ellipsis i" aria-hidden="true"><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle><circle cx="5" cy="12" r="1"></circle></svg></button></div></div></div>"`)
  })

  it('le mot cherché est surligné dans le titre, sans tenir compte de la casse ni des accents', () => {
    const { container } = monter({ item: { ...item(), titre: 'Préparer le DEVIS accepté' }, surligne: 'devis' })
    const titre = container.querySelector('.titre')
    expect([...titre.querySelectorAll('b.es-trouve')].map((b) => b.textContent)).toEqual(['DEVIS'])
    expect(titre).toHaveTextContent('Préparer le DEVIS accepté')
    const { container: c2 } = monter({ item: { ...item(), titre: "Relancer l'Électricien et l'electricien" }, surligne: 'ELECTRICIEN' })
    expect([...c2.querySelectorAll('.titre b.es-trouve')].map((b) => b.textContent)).toEqual(['Électricien', 'electricien'])
  })

  it('chaque mot de la recherche est surligné ; aucun HTML du titre n\'est jamais interprété', () => {
    const titre = '<img src=x onerror="alert(1)"> devis <b>signé</b>'
    const { container } = monter({ item: { ...item(), titre }, surligne: 'devis signe' })
    const t = container.querySelector('.titre')
    expect(t.querySelector('img')).toBeNull()
    expect(t).toHaveTextContent(titre)
    expect([...t.querySelectorAll('b.es-trouve')].map((b) => b.textContent)).toEqual(['devis', 'signé'])
  })

  it('variante « recherche » : méta de statut lue des données (À trier, Plus tard, jour) puis « Suggéré par l\'ERP »', () => {
    const sansRien = { ...item(), a_notes: false, jour_prevu: null, quelque_jour: false, projet: null, echeance: null, heure_debut: null }
    const textes = (container) => [...container.querySelector('.meta').children].map((e) => e.textContent)
    const { container: aTrier } = monter({ item: { ...sansRien, source: 'suggestion' }, contexte: 'recherche' })
    expect(textes(aTrier)).toEqual(['À trier', "Suggéré par l'ERP"])
    const reserve = { ...sansRien, quelque_jour: true, projet: { id: 3, nom: 'Salon Solaire Expo', couleur: 'indigo', priorite: 2 } }
    const { container: enReserve } = monter({ item: reserve, contexte: 'recherche' })
    expect(textes(enReserve)).toEqual(['Plus tard', 'Salon Solaire Expo'])
    // une tâche qui a un jour le dit (« aujourd'hui », « lun. 16 ») à la place du statut
    const { container: duJour } = monter({ item: { ...sansRien, statut: 'fait', jour_prevu: AUJOURDHUI }, contexte: 'recherche' })
    expect(textes(duJour)).toEqual(["aujourd'hui"])
    // une tâche faite n'est jamais « À trier »
    const { container: faite } = monter({ item: { ...sansRien, statut: 'fait', source: 'suggestion' }, contexte: 'recherche' })
    expect(textes(faite)).toEqual(["Suggéré par l'ERP"])
  })

  it('hors de la recherche, ni statut ni « Suggéré par l\'ERP » ne s\'ajoutent à la méta', () => {
    const sansRien = { ...item(), jour_prevu: null, quelque_jour: false, projet: null, source: 'suggestion' }
    const { container } = monter({ item: sansRien })
    expect(container.querySelector('.meta')).not.toHaveTextContent('À trier')
    expect(container.querySelector('.meta')).not.toHaveTextContent("Suggéré par l'ERP")
  })
})

describe('TT-102 — un titre tapé en arabe se lit de droite à gauche', () => {
  const TITRE = 'اتصل بالسيد بنعلي 0612345678'

  it('le titre de la ligne porte dir="auto" ; ce que l\'écran écrit lui-même n\'en porte pas', () => {
    const { container } = render(<LigneTache item={{ ...item(), titre: TITRE }} aujourdhui={AUJOURDHUI} />)
    expect(container.querySelector('.titre')).toHaveAttribute('dir', 'auto')
    expect(container.querySelector('.meta')).not.toHaveAttribute('dir')
  })
})

describe('TT-112 — le retard se dit en mots, sans mur rouge', () => {
  it('dix lignes en retard : dix échéances dites « dépassée le … », aucune en rouge gras', () => {
    const { container } = render(
      <div role="list">
        {Array.from({ length: 10 }, (_, i) => (
          <LigneTache key={i} item={{ ...item(), id: i + 1, echeance: '2026-11-12' }} aujourdhui={AUJOURDHUI} />
        ))}
      </div>,
    )
    expect(container.querySelectorAll('.meta .alerte')).toHaveLength(0)
    const dites = [...container.querySelectorAll('.meta .fort')].filter((el) => el.textContent === 'échéance dépassée le 12/11')
    expect(dites).toHaveLength(10)
  })
})

describe('TT-78 — en attente : le jour venu, la ligne dit qui relancer', () => {
  const enAttente = (jour_prevu) => ({ ...item(), statut: 'en_attente', en_attente_de: 'Lydec', bloquee_par: null, jour_prevu })

  it('avant le jour « En attente de : … », le jour même et après « relancer … »', () => {
    const { rerender } = monter({ item: enAttente('2026-11-18') })
    expect(screen.getByText('En attente de : Lydec')).toBeInTheDocument()
    rerender(<div role="list"><LigneTache item={enAttente(AUJOURDHUI)} aujourdhui={AUJOURDHUI} /></div>)
    expect(screen.getByText('relancer Lydec')).toBeInTheDocument()
    rerender(<div role="list"><LigneTache item={enAttente(null)} aujourdhui={AUJOURDHUI} /></div>)
    expect(screen.getByText('En attente de : Lydec')).toBeInTheDocument()
  })
})

describe('Menu d\'une ligne — « Abandonner » avant « Supprimer », jamais sur une tâche close', () => {
  it.each(['fait', 'annule'])('tâche %s : pas d\'« Abandonner »', async (statut) => {
    const user = userEvent.setup()
    monter({ item: { ...item(), statut } })
    await user.click(screen.getByRole('button', { name: /^Actions pour/ }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).queryByRole('menuitem', { name: 'Abandonner' })).toBeNull()
    expect(within(menu).getByRole('menuitem', { name: 'Supprimer' })).toBeInTheDocument()
  })
})
