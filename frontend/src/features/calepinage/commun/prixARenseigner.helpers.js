/** La phrase courte du refus « prix à renseigner ». */
export const phrasePrixARenseigner = (n) => `${n} prix de prestations C&I à renseigner`

/** Les postes sans prix, quand `motif` est bien la phrase qui les nomme (sinon `[]` : le motif est dit tel quel). */
export const postesDuMotif = (motif, postes) => (
  Array.isArray(postes) && postes.length > 0 && String(motif ?? '').includes(postes.join(', ')) ? postes : [])
