// R11-20 — devis SANS lead : ce que seul le générateur peut dire (la ville et les
// phases du compteur). Une saisie ne vaut que pour le client où elle a été faite ;
// à la réouverture, le devis rend ce qu'il a enregistré (`enregistrees`).
import { useState } from 'react'

export function useSaisiesSansLead(clientId, enregistrees) {
  const client = String(clientId || '')
  const [saisie, setSaisie] = useState({ client: '' })
  const propre = saisie.client === client ? saisie : {}
  const reprise = enregistrees?.client === client ? enregistrees : {}
  const poser = (cle) => (valeur) => setSaisie({ ...propre, client, [cle]: valeur })
  return {
    ville: propre.ville ?? reprise.ville ?? '',
    phase: propre.phase ?? reprise.phase ?? '',
    setVille: poser('ville'),
    setPhase: poser('phase'),
  }
}
