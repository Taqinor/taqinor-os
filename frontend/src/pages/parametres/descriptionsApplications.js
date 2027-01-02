// « À quoi ça sert », en mots simples, pour les applications dont la phrase
// servie (manifeste de chaque app) parle au développeur. Les autres gardent la leur.
const EN_CLAIR = {
  adminops: 'État de santé de l’ERP, espace d’essai, nouveautés et aide au diagnostic.',
  adsengine: 'Publicités Meta : l’outil propose, vous approuvez. Une campagne naît toujours en pause.',
  agent: 'Ce que l’assistant a le droit de faire dans l’ERP.',
  automation: 'Des règles qui agissent seules, et les demandes d’approbation.',
  entites: 'Holding, filiales et agences d’une même société.',
  monitoring: 'Suivi de la production des installations.',
  onboarding: 'Les premiers pas dans l’ERP et leur avancement.',
  portail: 'L’espace du client : devis, factures, chantier, signature, paiement, documents et demandes.',
  tiers: 'Un seul répertoire : clients, fournisseurs, partenaires et sous-traitants.',
  visites: 'Visite technique : photos, mesures, puis accord ou refus du bureau d’études.',
}

export const aQuoiSert = (mod) => EN_CLAIR[mod.key] ?? mod.description
