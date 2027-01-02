# Demandes nées de la revue des écrans (02/01/2027)

Fichiers qui ne sont pas au portail : rien n'y est changé. Chaque point a été vu dans l'application construite.

| À qui | Où | Ce qu'on voit | À changer |
|---|---|---|---|
| Composants communs | `frontend/src/ui/datatable/DataTable.jsx:1623` | Au téléphone, les titres de carte sont coupés : deux documents du même client se lisent pareil | `truncate` → `[overflow-wrap:anywhere]` sur le titre |
| Composants communs | `frontend/src/ui/OfflineState.jsx:46` | Hors ligne, le bandeau promet « les changements seront synchronisés ». « Marquer traité » n'est pas repris au retour du réseau | « Hors ligne : ce que vous faites maintenant n'est pas enregistré. » partout où aucune file d'attente n'existe |
| Connexion | `frontend/src/features/auth/LienEnvoye.jsx:95` | Un client qui a oublié son mot de passe lit « demandez à la personne qui gère Taqinor dans votre entreprise » | Ajouter « Vous êtes client ? » et le numéro de la société |
| Connexion | `frontend/src/pages/Login.jsx:170` | « Contactez-nous » sans numéro ni adresse | Le téléphone publié de la société, s'il existe |
| Stock | `stock/services.py:7992` (`_valider_confirmation_bcf`) | Par son lien public, un fournisseur confirme une livraison pour le 01/01/2020 et la date est gardée. L'espace fournisseur la refuse déjà | Refuser une date passée ici, pour les deux portes ; la phrase est dans `mes_bcf_confirmation.json` |
