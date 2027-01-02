// Nouveau fichier car : RondCanal est un composant neuf : un cas par type d'entrée du fil, sans monter le fil.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import RondCanal from './RondCanal'
import { canalDeEntree } from './timelineFiltres'

/* L5F-262 — le rond de 28 px par canal : un cas par type d'entrée que l'API sert
   (historique/ : creation, modification, note, appel, email, whatsapp ; jalons-devis/ :
   les quatre devis_*), un type inconnu compris. */

afterEach(cleanup)

const CAS = [
  ['appel joint', { kind: 'appel', outcome: 'joint' }, 'appel-repondu', 'Appel répondu'],
  ['appel intéressé', { kind: 'appel', outcome: 'interesse' }, 'appel-repondu', 'Appel répondu'],
  ['appel refus', { kind: 'appel', outcome: 'refuse' }, 'appel-repondu', 'Appel répondu'],
  ['appel visite acceptée', { kind: 'appel', outcome: 'visite_acceptee' }, 'appel-repondu', 'Appel répondu'],
  ['appel non joint', { kind: 'appel', outcome: 'non_joint' }, 'appel-sans-reponse', 'Appel sans réponse'],
  ['appel à rappeler', { kind: 'appel', outcome: 'rappel' }, 'appel', 'Appel'],
  ['appel sans résultat saisi', { kind: 'appel', outcome: '' }, 'appel', 'Appel'],
  ['WhatsApp', { kind: 'whatsapp' }, 'whatsapp', 'WhatsApp'],
  ['e-mail', { kind: 'email' }, 'email', 'E-mail'],
  ['note', { kind: 'note', user_nom: 'Commercial 1' }, 'note', 'Note'],
  ['note épinglée', { kind: 'note', user_nom: 'Commercial 1', pinned: true }, 'epinglee', 'Note épinglée'],
  ['note système', { kind: 'note', user_nom: null, body: 'Cadence lancée' }, 'auto', 'Événement automatique'],
  ['conception recalculée', { kind: 'note', user_nom: null, field: 'conception_version' }, 'auto', 'Événement automatique'],
  ['champ modifié', { kind: 'modification', user_nom: 'Commercial 1' }, 'auto', 'Événement automatique'],
  ['création', { kind: 'creation', user_nom: null }, 'creation', 'Création du lead'],
  ['devis envoyé', { kind: 'devis_sent' }, 'devis-envoye', 'Devis envoyé'],
  ['devis ouvert', { kind: 'devis_opened' }, 'devis-ouvert', 'Proposition ouverte'],
  ['devis signé', { kind: 'devis_signed' }, 'devis-signe', 'Devis signé'],
  ['devis refusé', { kind: 'devis_refused' }, 'devis-refuse', 'Devis refusé'],
  ['type inconnu', { kind: 'pigeon_voyageur' }, 'inconnu', 'Autre événement'],
  ['type absent', {}, 'inconnu', 'Autre événement'],
]

describe('L5F-262 — un rond par type d’entrée', () => {
  it.each(CAS)('%s', (_, entree, canal, mot) => {
    expect(canalDeEntree(entree)).toBe(canal)
    const { container } = render(<RondCanal canal={canalDeEntree(entree)} />)
    expect(screen.getByRole('img', { name: mot })).toBeInTheDocument()
    expect(container.firstChild).toHaveClass('lw-rond', `lw-rond--${canal}`)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('un canal inconnu passé tel quel ne plante pas : repli neutre', () => {
    render(<RondCanal canal="n_importe_quoi" />)
    expect(screen.getByRole('img', { name: 'Autre événement' })).toHaveClass('lw-rond--inconnu')
  })

  it('un appel sans réponse ne ressemble pas à un appel répondu : signe et contour différents', () => {
    const repondu = render(<RondCanal canal="appel-repondu" />)
    const a = repondu.container.querySelector('svg').innerHTML
    repondu.unmount()
    const sans = render(<RondCanal canal="appel-sans-reponse" />)
    expect(sans.container.querySelector('svg').innerHTML).not.toBe(a)
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/lead/104-fiche-fil.css`, 'utf8')
    const regle = (sel) => new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
    expect(regle('lw-rond--appel-sans-reponse')).toMatch(/dashed/)
    expect(regle('lw-rond--appel-repondu')).not.toMatch(/dashed|border/)
    expect(regle('lw-rond')).toMatch(/width: 28px/)
    expect(regle('lw-rond')).toMatch(/height: 28px/)
  })
})
