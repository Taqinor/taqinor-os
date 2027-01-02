import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import api from './axios'
import { ThemeProvider } from '../design/ThemeProvider'
import { toast, Toaster } from '../ui/Toaster'

// C12 — une panne du serveur fait échouer toutes les lectures d'une page : le
// même message ne s'affiche qu'une fois ; deux messages différents restent deux.
const refuser = (detail) => api.get('/essai/', {
  adapter: (config) => Promise.reject(Object.assign(new Error('refus'), {
    config, isAxiosError: true, response: { status: 400, data: { detail }, config },
  })),
}).catch(() => {})
const avis = () => [...document.querySelectorAll('[data-sonner-toast]')].map((n) => n.textContent)

describe('C12 — avis d’erreur identiques', () => {
  afterEach(() => { toast.dismiss(); cleanup() })

  it('dix échecs au même message donnent un seul avis', async () => {
    render(<ThemeProvider><Toaster /></ThemeProvider>)
    await act(async () => { await Promise.all(Array.from({ length: 10 }, () => refuser('Panne A.'))) })
    await screen.findAllByText('Panne A.')
    expect(avis()).toHaveLength(1)
    await act(async () => { await refuser('Panne B.') })
    await screen.findAllByText('Panne B.')
    expect(avis()).toHaveLength(2)
  })
})
