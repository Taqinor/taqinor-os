// Le nom d'un lien remis à un client, tel que les écrans du bureau le disent.
export const nomDuLien = (r) => (r.type === 'dossier' ? 'Votre dossier'
  : ['Suivi du chantier', r.lieu, r.objet].filter(Boolean).join(' · '))
