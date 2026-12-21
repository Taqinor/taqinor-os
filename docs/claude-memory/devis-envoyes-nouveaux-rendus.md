---
name: devis-envoyes-nouveaux-rendus
description: Décision fondateur 08/10/2026 — les correctifs de chiffres du moteur (audit AMOT) ne s'appliquent qu'aux NOUVEAUX rendus ; un devis déjà envoyé garde ce que le client a reçu
metadata:
  type: project
---
Décision du fondateur (08/10/2026, question interactive) sur 19 correctifs de l'audit moteur
(ADEV28, AMOT8–11, 15, 16, 19, 24, 26, 29–33, 35, 45, 58, 59 + dépendants) qui changent des
chiffres imprimés (retour sur investissement, économies…) au re-rendu d'un devis déjà envoyé :
**on les construit, mais « nouveaux rendus seulement »** — un devis envoyé continue de montrer
exactement ce que le client a reçu ; seuls les brouillons et les nouveaux rendus prennent le calcul
corrigé. Mécanisme : `Devis.regles_calcul` (1 = règles d'origine, posé sur tout devis non brouillon
par la migration ventes 0138 ; 2 = corrigé, défaut des nouveaux devis et révisions), lu via
`domain/regles_calcul.calcul_corrige(devis)` aux seuls points où un correctif change un chiffre.
Dry-run en lecture seule : `manage.py regles_calcul_ecarts_dryrun` (aucune écriture, aucune
réparation sans nouvel accord).
Niveau 3 (27/10/2026, D-RES-2710-1/2) : la migration ventes 0142 laisse à 2 tout devis non
brouillon et passe brouillons + devis neufs à 3 (nouveau défaut) ; les corrections du 27/10 se
branchent sur `regles_au_moins(devis, REGLES_CORRIGEES_2710)`, jamais sur `calcul_corrige` (vrai dès 2).

**Why:** un client ne doit jamais voir changer les chiffres d'une offre qu'il a déjà reçue.
**How to apply:** tout futur correctif de chiffres du moteur passe par `calcul_corrige` ; voir aussi
[[reconfirm-client-visible-repairs]].

## 05/12/2026 — règle REMPLACÉE par Reda (D-ACAL-181)

Reda, 05/12/2026 : « j'ai pas du tout de probleme que les devis envoyer change », puis, à la question posée, « Partout, à partir de maintenant ».
Pour toute correction FUTURE : plus de date de coupure ; une correction de chiffre s'applique à tous les devis, envoyés compris, dès qu'on régénère leur PDF. Dire quand même à Reda, dans le rapport, quels chiffres vus par des clients bougent.
Non couvert par cette réponse (à lui redemander avant d'y toucher) : réécrire les niveaux de règles 1 à 14 déjà rangés sur les anciens devis ; toute réparation de données en production (règle « liste montrée d'abord » inchangée) ; un devis signé électroniquement.

## 21/12/2026 — accord PERMANENT de Reda : changer les devis envoyés

Reda, 21/12/2026 : « ne te soucie pas tant de changer les devis envoyés, change-les, tu as mon accord permanent, mais vérifie toujours deux fois pour ne pas faire de grosse erreur chez les clients ».
**Règle d'application :** une correction qui touche des devis envoyés se fait SANS lui montrer la liste d'abord, MAIS avec un double contrôle obligatoire : liste à blanc relue par l'orchestrateur, et tout écart gros ou inattendu = arrêt et question à Reda.
Restent hors de portée sauf demande explicite : les devis signés, la réécriture des niveaux de règles déjà rangés, toute réparation hors de ce cadre. Le rapport dit toujours quels chiffres vus par des clients ont bougé.
