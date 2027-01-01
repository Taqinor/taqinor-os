// L5F-201 — validation du formulaire de création de la fiche, PURE (aucun
// React) : nom requis, un moyen de contact (L5F-182), e-mail, perdu → motif.
// SIGNED est structurellement impossible en création (pas de StageControl,
// stage=NEW par défaut). Testable avec node --test.

// Validation e-mail minimale (le formulaire est noValidate) — miroir LeadForm.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** `champ(cle)` lit la valeur saisie ; rend `{ cle: message }`, vide si tout va. */
export function validerCreation(champ) {
  const erreurs = {}
  if (!String(champ('nom') || '').trim()) erreurs.nom = 'Nom requis'
  const email = String(champ('email') || '').trim()
  // L5F-182 — sans téléphone, e-mail ni WhatsApp, la fiche serait injoignable.
  if (!email && !['telephone', 'whatsapp'].some((cle) => String(champ(cle) || '').trim())) {
    erreurs.telephone = 'Indiquez un téléphone, un e-mail ou un WhatsApp'
  }
  if (email && !EMAIL_RE.test(email)) erreurs.email = 'Email invalide'
  if (champ('perdu') && !String(champ('motif_perte') || '').trim()) {
    erreurs.motif_perte = 'Indiquez le motif de perte'
  }
  return erreurs
}
