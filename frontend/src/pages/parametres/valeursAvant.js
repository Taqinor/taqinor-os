import { createContext } from 'react'

/** `{ champ: valeur d'avant }` des champs changés et pas encore enregistrés ;
    `null` = changé, mais l'ancienne valeur ne se dit pas (une personne, un groupe). */
export const ValeursAvant = createContext(null)
