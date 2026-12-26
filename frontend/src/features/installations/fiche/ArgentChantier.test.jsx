// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import ArgentChantier from './ArgentChantier'

/* ACHT1203 — la carte rend exactement la réponse `argent` servie : une variante
   du contrat chantier_argent.json par cas, jamais un mock inventé. */
const variante = (nom) => reponseContrat('installations', 'chantier_argent', nom).data
const directeur = variante('exemple')
const commercial = variante('exemple_sans_cout_pour_non_directeur')
const sansDevis = variante('exemple_sans_devis')
const refus = variante('exemple_technicien_refus')

const montant = (container, libelle) => container.querySelector(`[data-montant="${libelle}"]`).textContent
const ESPACE = '[\\u00a0\\u202f]'

describe('ACHT1203 — ArgentChantier', () => {
  it('Directeur : trois montants servis, échéance à facturer, ligne de coût', () => {
    const { container } = render(<ArgentChantier argent={directeur} />)
    expect(montant(container, 'Vendu')).toMatch(new RegExp(`^Vendu62${ESPACE}000 DH$`))
    expect(montant(container, 'Encaissé')).toMatch(new RegExp(`^Encaissé18${ESPACE}600 DH$`))
    expect(montant(container, 'Reste')).toMatch(new RegExp(`^Reste43${ESPACE}400 DH$`))
    expect(screen.getByRole('img', { name: '30 % encaissé' })).toBeInTheDocument()
    expect(container.textContent).toContain(
      `Prochaine échéance : ${directeur.prochaine_echeance.libelle}, à facturer.`)
    expect(screen.getByText('à facturer')).toBeInTheDocument()
    const cout = container.querySelector('[data-cout]').textContent
    expect(cout).toMatch(new RegExp(`Coût prévu 41${ESPACE}300 DH · dépensé à ce jour 38${ESPACE}900 DH`))
    expect(cout).toContain('(vous seul le voyez)')
    expect(container.textContent).not.toMatch(/marge/i)
  })

  it('ACHT1401 — « à facturer » est un lien vers la vente quand l’appelant la donne ; sinon du texte', async () => {
    const onClick = vi.fn()
    render(<ArgentChantier argent={directeur} facturer={{ href: '/ventes/devis?devis=7', onClick }} />)
    const lien = screen.getByRole('link', { name: 'à facturer' })
    expect(lien).toHaveAttribute('href', '/ventes/devis?devis=7')
    await userEvent.click(lien)
    expect(onClick).toHaveBeenCalledTimes(1)
    cleanup()
    render(<ArgentChantier argent={directeur} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('à facturer')).toBeInTheDocument()
  })

  it('défaut B — acompte seulement en brouillon : c’est lui, la prochaine échéance', () => {
    const { container } = render(<ArgentChantier argent={variante('exemple_acompte_en_brouillon')} />)
    expect(montant(container, 'Encaissé')).toMatch(/^Encaissé0 DH$/)
    expect(container.textContent).toContain('Prochaine échéance : 30\u00a0% d\'acompte, à facturer.')
  })

  it('le devis a bougé après le brouillon : pourcentage convenu et « brouillon à mettre à jour »', () => {
    const { container } = render(<ArgentChantier argent={variante('exemple_brouillon_a_mettre_a_jour')} />)
    expect(container.textContent).toContain(
      'Prochaine échéance : 30\u00a0% d\'acompte, à facturer (brouillon à mettre à jour).')
  })

  it('sans clé cout aucune ligne de coût', () => {
    const { container } = render(<ArgentChantier argent={commercial} />)
    expect(container.querySelector('[data-cout]')).toBeNull()
    expect(container.textContent).not.toMatch(/Coût|dépensé|41/)
    expect(montant(container, 'Vendu')).toMatch(/62/)
  })

  it('cout.depense nul ⇒ « à renseigner », jamais 0', () => {
    const { container } = render(<ArgentChantier argent={{ ...directeur, cout: { ...directeur.cout, depense: null } }} />)
    const cout = container.querySelector('[data-cout]').textContent
    expect(cout).toContain('dépensé à ce jour à renseigner')
    expect(cout).not.toMatch(/\b0 DH/)
  })

  it('sans devis : chaque valeur nulle dit « à renseigner », aucune barre, aucun 0', () => {
    const { container } = render(<ArgentChantier argent={sansDevis} />)
    for (const libelle of ['Vendu', 'Encaissé', 'Reste']) {
      expect(montant(container, libelle)).toBe(`${libelle}à renseigner`)
    }
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.textContent).toContain('Prochaine échéance : à renseigner.')
    expect(container.textContent).not.toMatch(/\d/)
  })

  it('403 ⇒ rien (aucun chiffre, aucune erreur)', () => {
    const { container } = render(<ArgentChantier argent={refus} />)
    expect(container).toBeEmptyDOMElement()
    const vide = render(<ArgentChantier argent={null} />)
    expect(vide.container).toBeEmptyDOMElement()
  })

  // ACHT1401 — même cause que le pas de « Prêt à poser » : la maquette n'a
  // aucun interligne (« normal » ≈ 1,3), la page en héritait 1,5. La colonne
  // des trois cartes et la frise prennent 1,3 (règle de la feuille ; à juger à l'écran).
  it('interligne de la maquette (1,3) sur la colonne des cartes et la frise', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/62-fiche.css`, 'utf8')
    expect(css).toMatch(/\.chantiers-v2 \.ch-fiche__colonne,\s*\.chantiers-v2 \.ch-fiche__haut > \.ch-frise \{ line-height: 1\.3; \}/)
  })

  it('ACHT1510 — pourcentage servi à part : dit devant le libellé, jamais deux fois, absent s’il est nul', () => {
    const avec = (e) => ({ ...directeur, prochaine_echeance: { ...directeur.prochaine_echeance, ...e } })
    const { container, rerender } = render(<ArgentChantier argent={avec({ libelle: 'À la livraison', pourcentage: 40 })} />)
    expect(container.textContent).toContain('Prochaine échéance : 40\u00a0% · À la livraison')
    rerender(<ArgentChantier argent={avec({ libelle: '40 % à la livraison du matériel', pourcentage: 40 })} />)
    expect(container.textContent).toContain('Prochaine échéance : 40 % à la livraison du matériel,')
    rerender(<ArgentChantier argent={avec({ libelle: 'À la livraison', pourcentage: null })} />)
    expect(container.textContent).toContain('Prochaine échéance : À la livraison,')
  })

  it.each([
    ['Livraison du matériel', 'à la livraison du matériel'],
    ['Mise en service', 'à la mise en service'],
    ['Réception définitive', 'à la réception définitive'],
    ['Commande', 'à la commande'],
    ['Acompte', "d'acompte"],
    ['Solde', 'de solde'],
    ['Libération de la retenue de garantie', '· Libération de la retenue de garantie'],
  ])('échéance « %s » dite en phrase derrière le pourcentage, seule sans lui', (libelle, suite) => {
    const avec = (e) => ({ ...directeur, prochaine_echeance: { ...directeur.prochaine_echeance, ...e } })
    const { container, rerender } = render(<ArgentChantier argent={avec({ libelle })} />)
    expect(container.textContent).toContain(
      `Prochaine échéance : ${directeur.prochaine_echeance.pourcentage}\u00a0% ${suite},`)
    rerender(<ArgentChantier argent={avec({ libelle, pourcentage: null })} />)
    expect(container.textContent).toContain(`Prochaine échéance : ${libelle},`)
  })
})
