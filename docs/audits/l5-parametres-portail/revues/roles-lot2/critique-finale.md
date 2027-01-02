# Critique finale du lot Rôles 2 (PR 1831)

Branche `l5-pp/pr2-roles`, tête `692b380124`, base `2ec2f39288`. Lecture seule : aucun fichier du produit modifié.
Chemins relatifs à `backend/django_core` sauf mention.

**Verdict : un point bloque le merge (une ligne à ajouter). Aucune faille trouvée dans le mot de passe oublié.**

## Constats

### C1. Les trois routes publiques neuves ne sont pas déclarées : le test YRBAC1 échoue — BLOQUE LE MERGE

- Où : `core/rbac_inventory.py:50-205` (`PUBLIC_ALLOWLIST_PREFIXES`) ; routes `authentication/urls.py:85-90` ; vues `authentication/views_mot_de_passe_oublie.py:58-60` (`AllowAny`).
- Scénario : `core/tests/test_endpoint_permission_inventory.py::test_no_unallowlisted_allow_any` exige que toute vue `AllowAny` soit dans la liste ou porte un segment `public`. Aucun préfixe de la liste ne couvre `auth/mot-de-passe-oublie`. Le test sera rouge en CI.
- Preuve : `rbac_inventory.offending_allow_any(build_inventory())` exécuté sur la branche (vraies URL, réglages `dev`, seule la bibliothèque `weasyprint` remplacée par un leurre car absente du poste). 9612 routes lues, 6 fautives :

```
OFFENDER api/django/auth/mot-de-passe-oublie/ DemanderLienView ('AllowAny',)
OFFENDER api/django/auth/mot-de-passe-oublie/choisir/ ChoisirMotDePasseView ('AllowAny',)
OFFENDER api/django/auth/mot-de-passe-oublie/lien/ EtatDuLienView ('AllowAny',)
OFFENDER api/v1/auth/mot-de-passe-oublie/ DemanderLienView ('AllowAny',)
OFFENDER api/v1/auth/mot-de-passe-oublie/choisir/ ChoisirMotDePasseView ('AllowAny',)
OFFENDER api/v1/auth/mot-de-passe-oublie/lien/ EtatDuLienView ('AllowAny',)
```

- Le test lui-même n'a pas pu tourner sur ce poste (`No module named 'weasyprint'`) ; la CI de la PR était encore en cours à la lecture.
- Correction minimale : ajouter `"api/django/auth/mot-de-passe-oublie",` à la liste, avec sa justification (POST JSON, jeton opaque à usage unique, limité par IP). Le miroir `api/v1` est couvert par la même ligne.

### C2. La clé d'accès d'une société suspendue répond encore — À CORRIGER VITE (déjà vrai avant le lot)

- Où : `apps/publicapi/auth.py:96`, `:164`, `:203` et `apps/publicapi/public_oauth_views.py:131`. Ces quatre endroits vérifient `auteur_desactive`, aucun ne vérifie `company.est_operationnel`.
- Scénario : le fondateur suspend une société dans la console (`authentication/views_console.py`). Ses utilisateurs reçoivent 403 (`authentication/cookie_auth.py:197`), mais sa clé continue de lire, et d'écrire si elle en a le droit, sur `/api/public/v1/`. Le modèle promet l'inverse : « Un tenant suspendu ou en fermeture n'est pas opérationnel », « login + API autorisés » aux seuls actifs (`authentication/models.py:122-125`).
- Preuve : `git grep est_operationnel` hors tests ne rend que `taches/auth_jeton.py:134`, `cookie_auth.py:197`, `models.py:122`, `serializers.py:68`, `services.py:324`. Lu dans le code, aucun appel réel fait.
- Même trou, même origine : SCIM (`apps/identity/scim.py::_authenticate`, l. 64-86) laisse l'annuaire d'une société suspendue créer et modifier des comptes ; le calendrier ICS (`apps/reporting/calendar.py:540`) ne vérifie que le compte.
- Correction minimale : une propriété `ApiKey.coupee` (auteur désactivé OU société non opérationnelle) lue aux quatre endroits à la place de `auteur_desactive`. `company` est déjà joint dans `auth.py` ; à vérifier dans la vue OAuth. Une ligne équivalente dans `scim.py` et `calendar.py`.
- L'exit de TR-07 ne parle que du compte désactivé : il est tenu sur les quatre chemins.

### C3. « Outillage » reste au menu de profils que le serveur refuse désormais — À CORRIGER VITE (effet du lot)

- Où : `frontend/src/features/installations/module.config.jsx:126` (`roles: ['normal','responsable','admin']`, sans droit exigé) face à `apps/outillage/views.py` (`LectureDuModule` sur les lectures).
- Scénario : un Commercial, un Commercial responsable, un Commercial terrain, un Admin Ventes ou un Admin RH ne porte aucun code du module chantiers (vérifié en exécutant le registre des rôles). La garde de l'entrée ne regarde que le palier, et la lecture répond maintenant 403 : l'écran affiche « Erreur ». Avant le lot, la liste s'ouvrait.
- Aucune fuite : le refus du serveur est bien celui demandé. Technicien, Technicien responsable, Magasinier, Responsable, Utilisateur, lecture seule et Directeur portent un code du module et gardent l'accès.
- Correction minimale : remplacer `roles: [...]` par `...LECTURE_MODULE`, comme « Demandes d'achat » à la ligne 116, qui a déjà eu ce même défaut.

## Attaques qui n'ont rien donné (code lu)

| Sujet | Ce qui tient |
|---|---|
| Énumération | même corps et même statut dans tous les cas ; la requête ne lit aucun compte (test à 0 requête SQL), tout se fait dans la tâche Celery ; panne de file = 503 pour tous |
| Jeton | 256 bits, seule l'empreinte est gardée, 30 minutes, usage unique sous verrou de ligne, lié au compte, fermé par tout changement de mot de passe |
| Journaux et adresses | jeton dans le fragment `#`, retiré de la barre d'adresse, envoyé en POST seulement ; la mesure de performance ne lit que `pathname` ; sans envoi configuré en production, aucun lien n'est écrit |
| Limites | par IP (Django 30/h, nginx 10/min) et par identifiant (60 s, 3/h) ; `X-Forwarded-For` falsifié sans effet (`NUM_PROXIES`, obligatoire en production) ; le miroir `/api/v1/` n'est pas servi par nginx |
| Comptes | inactif, société suspendue, sans adresse, SSO imposé, Directeur et superutilisateur : aucun lien ; revérifié à l'ouverture du lien |
| Séances | toutes fermées après le choix, double vérification toujours demandée à la connexion |
| CSRF | vues sans cookie d'authentification, JSON seul : rien à détourner |
| Changer son mot de passe | mot de passe actuel exigé, règles appliquées, autres séances fermées, 5/h |
| TR-07 | les trois lectures de clé et la délivrance OAuth vérifient l'auteur ; la rotation par un collègue pose le nouvel auteur (`apps/publicapi/views.py:514`) |
| TR-11 tiers | `verifier_doublon` ne nomme plus un client sans lecture CRM, ni un fournisseur sans lecture stock |
| Tests modifiés | les tests du routeur et de connexion suivent le nouveau comportement voulu (TR-13, TR-21) ; aucun affaibli pour passer |

## Non vérifié

- Aucun test exécuté (ni Django, ni vitest, ni Playwright) ; aucun appel HTTP réel ; pas de mesure de temps de réponse.
- Le comportement de la limite par IP derrière le vrai Caddy de production, et la valeur réelle de `PUBLIC_BASE_URL` en production.
- Le contenu envoyé par Sentry s'il est activé (adresse de page avant le retrait du fragment).
- L'assistant et le tableau de bord, cités par TR-11 mais absents du diff.
- Le rendu à l'écran (revue en direct à part).

## OPTIONNEL

- Un tiers qui connaît un identifiant peut épuiser ses 3 envois par heure ; le vrai titulaire attend alors.
- Le lien reste valable 30 minutes si l'adresse du compte est changée entre-temps ; fermer les liens à ce moment.
- `ServiceAccount` a un jeton et un auteur, mais aucun code trouvé ne l'authentifie : y poser la même règle le jour où il sert.
