/* TR-77 — le nom affiché d'un rôle livré sous un nom anglais ; le nom enregistré ne change pas. */
const EN_FRANCAIS = { Viewer: 'Lecture seule' }

export const nomDuRole = (nom) => EN_FRANCAIS[nom] ?? nom
