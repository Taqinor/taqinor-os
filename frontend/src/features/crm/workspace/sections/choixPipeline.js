// L5F-206 — listes de choix du Suivi commercial, sorties de SectionPipeline.jsx.

// Les trois cadences nommées du gabarit (MRY4) — jamais un libellé inventé.
export const CADENCE_CHOICES = [
  { value: 'contact', label: 'Contact' },
  { value: 'apres_devis', label: 'Après devis' },
  { value: 'reveil', label: 'Réveil' },
]

// CADV26 — vocabulaires alignés sur le serveur (garde `check_choices_declares.py`).
// source-choix: crm.Lead.frein_principal
export const FREINS_PRINCIPAUX = {
  aucun: 'Aucun frein', prix: 'Prix', compare: 'Compare d’autres devis',
  timing: 'Timing', technique: 'Technique', confiance: 'Confiance',
}
// source-choix: crm.Lead.declencheur
export const DECLENCHEURS = {
  economies: 'Les économies', coupures: 'Les coupures / l’autonomie',
  ecologie: 'L’écologie', technologie: 'La technologie',
}
// Langue préférée du contact — pré-sélectionne la langue du message WhatsApp.
export const LANGUES_PREFEREES = { fr: 'Français', darija: 'Darija' }

// CAD65 — civilité du client (FACULTATIVE) : elle décide de la salutation de
// tous les messages (« Bonjour Mme Salma » / « لالة »). Vide = salutation
// NEUTRE (le prénom seul), jamais un « M. » supposé.
// source-choix: crm.Lead.civilite
export const CIVILITES = { 'M.': 'M.', Mme: 'Mme' }

// CAD150 — préférence de contact du CLIENT (vide = non renseignée).
// source-choix: crm.Lead.contact_preference
export const CONTACT_PREFERENCES = { whatsapp_only: 'WhatsApp uniquement', phone_ok: 'Rappel téléphonique OK' }
