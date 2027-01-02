import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react'
import { ThemeProvider } from '../design/ThemeProvider'
import PagePublique from '../pages/ged/PagePublique'
import { Toaster, toast, TOASTER_ETROIT, ANNONCE_ASSERTIVE_MS } from './Toaster'
import { annonceAnnulable } from '../components/annonceAnnulable'
import { toastError, toastSuccess, toastInfo, toastWarning } from '../lib/toast'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './Sheet'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './Dialog'

describe('Toaster (VX196 — announceur assertif des erreurs)', () => {
  it('relaie toastError vers une région role="alert"/aria-live="assertive"', async () => {
    render(
      <ThemeProvider>
        <Toaster />
      </ThemeProvider>,
    )
    const region = screen.getByRole('alert')
    expect(region).toHaveAttribute('aria-live', 'assertive')
    await act(async () => {
      toastError('Le changement d’étape n’a pas pu être enregistré')
    })
    expect(region).toHaveTextContent('Le changement d’étape n’a pas pu être enregistré')
  })

  it('R44-4 — l’annonce d’une erreur ne reste pas dans la région assertive après le toast', async () => {
    vi.useFakeTimers()
    try {
      const { unmount } = render(<ThemeProvider><Toaster /></ThemeProvider>)
      const region = screen.getByRole('alert')
      await act(async () => { toastError('« Heure de fin » : une plage de 0 h n’existe pas') })
      expect(region).toHaveTextContent('plage de 0 h')
      await act(async () => { vi.advanceTimersByTime(ANNONCE_ASSERTIVE_MS + 10) })
      expect(region).toHaveTextContent('')
      unmount()
      await act(async () => { toast.dismiss() })
    } finally {
      vi.useRealTimers()
    }
  })

  it('DT-05 — « Annuler » a la taille d’un doigt', async () => {
    const annuler = vi.fn()
    render(<ThemeProvider><Toaster /></ThemeProvider>)
    await act(async () => { annonceAnnulable('« plan.pdf » est dans la corbeille.', annuler) })
    const bouton = await screen.findByRole('button', { name: 'Annuler' })
    expect(bouton).toHaveClass('min-h-11', 'min-w-11')
    fireEvent.click(bouton)
    expect(annuler).toHaveBeenCalledTimes(1)
    await act(async () => { toast.dismiss() })
  })

  it('toastSuccess ne touche pas la région assertive', async () => {
    render(
      <ThemeProvider>
        <Toaster />
      </ThemeProvider>,
    )
    const region = screen.getByRole('alert')
    await act(async () => {
      toastSuccess('Enregistré.')
    })
    expect(region).toHaveTextContent('')
  })
})

// VX130 — le toast devient un objet de marque : 4 variantes distinctes,
// chacune dérivée des MÊMES tokens sémantiques que Badge (parité clair/
// sombre automatique), plus richColors (couleurs génériques hors thème).
describe('VX130 — Toaster : 4 variantes de type dérivées des tokens (parité Badge)', () => {
  function renderToaster() {
    return render(
      <ThemeProvider>
        <Toaster />
      </ThemeProvider>,
    )
  }

  it('toastSuccess : classe success dérivée de --success (bg-success/12 border-success/40)', async () => {
    renderToaster()
    await act(async () => { toastSuccess('Enregistré.') })
    await waitFor(() => {
      const el = document.querySelector('[data-sonner-toast][data-type="success"]')
      expect(el).toBeTruthy()
      expect(el.className).toMatch(/bg-success\/12/)
      expect(el.className).toMatch(/border-success\/40/)
      expect(el.className).toMatch(/text-success/)
    })
  })

  it('toastError : classe error dérivée de --destructive', async () => {
    renderToaster()
    await act(async () => { toastError('Échec.') })
    await waitFor(() => {
      const el = document.querySelector('[data-sonner-toast][data-type="error"]')
      expect(el).toBeTruthy()
      expect(el.className).toMatch(/bg-destructive\/12/)
      expect(el.className).toMatch(/text-destructive/)
    })
  })

  it('toastWarning : classe warning dérivée de --warning', async () => {
    renderToaster()
    await act(async () => { toastWarning('Stock bas.') })
    await waitFor(() => {
      const el = document.querySelector('[data-sonner-toast][data-type="warning"]')
      expect(el).toBeTruthy()
      expect(el.className).toMatch(/bg-warning\/12/)
      expect(el.className).toMatch(/text-warning/)
    })
  })

  it('toastInfo : classe info dérivée de --info', async () => {
    renderToaster()
    await act(async () => { toastInfo('Nouvelle version.') })
    await waitFor(() => {
      const el = document.querySelector('[data-sonner-toast][data-type="info"]')
      expect(el).toBeTruthy()
      expect(el.className).toMatch(/bg-info\/12/)
      expect(el.className).toMatch(/text-info/)
    })
  })

})

// J3 — un écran lent faisait expirer 4 lectures : 4 toasts identiques s'empilaient par-dessus la barre
// d'actions du téléphone. Un id fixe = UN toast ; sur écran étroit, les toasts vont en haut.
describe('J3 — toasts d’expiration : un seul à la fois, jamais sur la barre du bas au téléphone', () => {
  it('le même id rend un seul toast, même émis quatre fois', async () => {
    render(<ThemeProvider><Toaster /></ThemeProvider>)
    await act(async () => {
      for (let i = 0; i < 4; i += 1) toastError('La connexion a expiré.', { id: 'connexion-expiree' })
    })
    await waitFor(() => expect(document.querySelectorAll('[data-sonner-toast]').length).toBe(1))
  })

  it('écran étroit : position en haut ; large : en bas à droite', async () => {
    const original = window.matchMedia
    for (const [etroit, attendu] of [[true, ['top', 'center']], [false, ['bottom', 'right']]]) {
      window.matchMedia = (q) => ({ matches: etroit && q === TOASTER_ETROIT, addEventListener() {}, removeEventListener() {} })
      const { unmount } = render(<ThemeProvider><Toaster /></ThemeProvider>)
      await act(async () => { toastInfo('Position.') })
      const li = await waitFor(() => {
        const el = document.querySelector('[data-sonner-toast]')
        expect(el).not.toBeNull()
        return el
      })
      expect([li.getAttribute('data-y-position'), li.getAttribute('data-x-position')]).toEqual(attendu)
      unmount()
      await act(async () => { toast.dismiss() })
    }
    window.matchMedia = original
  })
})

// AERR179 — toast à action « Annuler » cliquable sous une modale (Radix pose
// pointer-events: none sur le body) ; le test jsdom ne calcule pas le style, il
// vérifie la couche posée et que l'action est appelée une fois.
describe('AERR179 — toast cliquable sous une modale', () => {
  it('le toast pose pointer-events:auto et l’action « Annuler » reçoit le clic', async () => {
    const onClick = vi.fn()
    document.body.style.pointerEvents = 'none'
    render(
      <ThemeProvider>
        <Toaster />
      </ThemeProvider>,
    )
    await act(async () => {
      toast('Karim B. → Devis envoyé', { action: { label: 'Annuler', onClick } })
    })
    const li = await waitFor(() => {
      const el = document.querySelector('[data-sonner-toast]')
      expect(el).not.toBeNull()
      return el
    })
    expect(li.style.pointerEvents).toBe('auto')
    fireEvent.click(screen.getByText('Annuler'))
    expect(onClick).toHaveBeenCalledTimes(1)
    document.body.style.pointerEvents = ''
  })
})

// D3 — la croix d'un toast fermait la fiche ouverte dessous (l'appui, hors de la fenêtre pour Radix,
// passait pour un clic sur le fond) et s'annonçait « Close toast ».
describe('la croix d’un toast ne ferme que le toast', () => {
  const FENETRES = {
    fiche: [Sheet, SheetContent, SheetTitle, SheetDescription],
    dialogue: [Dialog, DialogContent, DialogTitle, DialogDescription],
  }
  // Un vrai clic : appui, relâchement, clic (Radix écoute l'appui sur document).
  const cliquer = (el) => {
    fireEvent.pointerDown(el, { button: 0 })
    fireEvent.pointerUp(el, { button: 0 })
    fireEvent.click(el)
  }

  it.each(Object.keys(FENETRES))('%s : reste ouverte ; un appui sur le fond la ferme toujours', async (nom) => {
    const [Racine, Contenu, Titre, Description] = FENETRES[nom]
    const onOpenChange = vi.fn()
    render(
      <ThemeProvider>
        <Racine open onOpenChange={onOpenChange}>
          <Contenu showClose={false}><Titre>Chantier</Titre><Description>Contrats</Description></Contenu>
        </Racine>
        <Toaster />
      </ThemeProvider>,
    )
    await act(async () => { toastError(`Refus, ${nom} ouverte.`) })
    // Radix pose son écouteur au tour suivant.
    await act(async () => { await new Promise((r) => { setTimeout(r, 0) }) })
    // Les toasts des tests précédents restent dans le magasin de sonner : seul le nôtre compte.
    const leToast = () => [...document.querySelectorAll('[data-sonner-toast]')]
      .find((el) => el.textContent.includes(`Refus, ${nom} ouverte.`))
    await waitFor(() => expect(leToast()).toBeTruthy())
    const croix = leToast().querySelector('[data-close-button]')
    expect(croix).toHaveAttribute('aria-label', 'Fermer')
    await act(async () => { cliquer(croix) })
    expect(onOpenChange).not.toHaveBeenCalled()
    await waitFor(() => expect(leToast()).toBeUndefined())
    await act(async () => { cliquer(document.body) })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

// DT-18 — mesuré au navigateur (390 px) ; ici, la vraie feuille de style appliquée.
describe('DT-18 — page publique au téléphone', () => {
  it('le message passe sous le contenu, et la croix reste ronde au doigt', () => {
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync('src/styles/deploy/28-marque-loader.css', 'utf8')
    document.head.append(feuille)
    try {
      const message = (
        <ol data-sonner-toaster="" data-y-position="top" data-testid="pile">
          <li data-sonner-toast="" data-styled="true"><button type="button" data-close-button="">Fermer</button></li>
        </ol>
      )
      const { rerender } = render(<div>{message}</div>)
      const style = (el) => getComputedStyle(el)
      const croix = style(screen.getByRole('button', { name: 'Fermer' }))
      expect([croix.width, croix.height]).toEqual(['24px', '24px'])
      expect(parseFloat(croix.minHeight)).toBe(0)
      expect(style(screen.getByTestId('pile')).top).not.toBe('auto')
      rerender(<div><PagePublique titre="Lien">ici</PagePublique>{message}</div>)
      expect(style(screen.getByTestId('pile')).top).toBe('auto')
    } finally { feuille.remove() }
  })
})
