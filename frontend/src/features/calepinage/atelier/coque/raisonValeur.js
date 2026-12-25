/* T109-1 — un chiffre absent arrive en une seule phrase (« non calculée : motif » du constructeur, « refusée — motif » de la
   surface) : la case de la carte garde le mot court, la raison entière se lit sur sa propre rangée, sous les indicateurs. */
const AVEC_MOTIF = /^\s*(non calculée|refusée)\s*[:—]\s*([\s\S]+)$/i

/** `{ court, raison }` quand la valeur porte son motif (`raison` = « libellé valeur », telle que servie), sinon `null`. */
export function separerRaison(libelle, valeur) {
  if (typeof valeur !== 'string') return null
  const trouve = AVEC_MOTIF.exec(valeur)
  return trouve ? { court: trouve[1], raison: `${libelle.split(' · ')[0]} ${valeur.trim()}` } : null
}
