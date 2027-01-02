# Demande aux sessions Ventes et Site : le devis signé ouvre la page de suivi de l'ERP

Origine : session Portail client, 02/01/2027. Décision du fondateur (question O) : **une seule page de suivi, celle de l'ERP**, ouverte aussi par le devis signé. C'est là que le client signale une panne.

**Fait de mon côté** : `apps/installations/suivi_client.py::page_de_suivi_du_devis(company, devis_id)` rend `/intervention/<jeton>`, ou `None` (pas de chantier, chantier annulé, aucun lien en service). Elle ne crée aucun lien : un lien coupé par le bureau ne revient pas. Test : `apps/portail/tests/test_lo_annulation_et_suivi.py::test_o_…`.

## 1. Ventes
`apps/ventes/public_views.py:2249` (`suivi_public`) : ajouter à la réponse `page_suivi`, l'adresse absolue (`installations.field_services.url_page_client(chemin, request)`) ou `null`, **après** la garde du code de lecture. Devis révisé : passer le devis en vigueur, celui du chantier. Contrat à compléter : `apps/ventes/contract_samples/suivi_public.json`.

## 2. Site
`apps/web/src/pages/suivi/[token].astro` : si `data.page_suivi` est rempli, rediriger (302) vers cette adresse. Les trois liens du devis (`pages/proposition/[...token].astro:591, 2849, 6333`) mènent déjà à `/suivi/<jeton>` : rien à y changer.
Ne suivre que l'adresse servie par l'API, jamais un paramètre de l'adresse.

## Ce qui reste
Entre la signature et le premier lien de suivi, il n'y a pas encore de page de l'ERP : la page du site reste affichée, puis s'efface toute seule. Le sens inverse reste interdit (D-CHL5-47) : la page de suivi ne mène ni au devis ni à un montant.

**Essai** : devis signé sans lien de suivi → page du site ; lien de suivi créé → page de l'ERP ; lien coupé ou chantier annulé → page du site ; code de lecture demandé → aucun lien servi.
