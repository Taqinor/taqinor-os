import { createContext } from 'react'
import { getApiError } from '../../lib/apiError'

/** `{ champ: valeur d'avant }` des champs changés et pas encore enregistrés ;
    `null` = changé, mais l'ancienne valeur ne se dit pas (une personne, un groupe). */
export const ValeursAvant = createContext(null)

/** `{ champ: phrase }` : ce que le serveur a refusé, à dire sous le champ. */
export const ErreursChamps = createContext(null)

/** Les refus par champ d'une réponse (axios, ou corps rejeté par le store). */
export function erreursDeReponse(e) {
  if (!e || typeof e !== 'object') return {}
  // `code` est le nom du refus (« profil_modifie ») quand une phrase l'accompagne.
  const { code: _code, ...champs } = e.response?.data ?? (e.response || e instanceof Error ? {} : e)
  return getApiError({ response: { data: e.response?.data?.detail ? champs : (e.response?.data ?? champs) } })
    .fieldErrors ?? {}
}
