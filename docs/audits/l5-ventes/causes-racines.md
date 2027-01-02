# L5 — Causes racines des sept problèmes mesurés

Source des mesures : `docs/audits/l5-ventes/usage-prod.md`. Analyse par lecture du code uniquement : aucun test lancé, aucun serveur touché, aucun fichier produit modifié. Chemins relatifs à `backend/django_core/apps/ventes/` sauf mention contraire.

« PROUVÉ PAR LE CODE » porte sur le mécanisme. Aucune durée n'a été mesurée ici : la part de chaque étape dans les 11 à 41 s reste à mesurer.

---

## 1. `replace-lines` (médiane 11 s, p95 41 s)

**Cause principale — PROUVÉ PAR LE CODE.** Chaque enregistrement fait depuis l'écran force le recalcul de toutes les études, dans la requête.

Chaîne d'appel :

1. `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js` envoie toujours `entete` et `etude_params` en modification.
2. `views/devis_edition.py::DevisEditionActionsMixin._remplacer_lignes` calcule `geste_complet = entete_ser is not None or bool(etude_in)`, donc toujours vrai depuis l'écran.
3. Après la transaction, mais avant la réponse : `appliquer(..., mode=MODE_RAFRAICHIR, force_etudes=geste_complet)`.
4. `domain/pipeline.py::rafraichir_etudes` puis `domain/etudes.py::rafraichir_etudes_du_devis` : étude horaire, balayage de dimensionnement, profils comparatifs (`profils_comparatifs.py::_calculer_profils_comparatifs`, deux balayages et deux études horaires de plus), conception électrique, étude C&I ou pompage. `force=True` saute les contrôles d'empreinte (la conception électrique garde la sienne).

Le chemin PATCH d'en-tête a déjà réglé ce défaut (ADEV26) : il ne force que si `_entrees_etude_changees(...)` trouve un vrai changement. `replace-lines` n'a pas suivi.

**Coûts secondaires — PROUVÉ (mécanisme).**
- `domain/lignes.py::remplacer_lignes` : suppression puis un `create` par ligne et une requête produit par ligne (médiane 20 lignes, maximum 39).
- PVGIS est appelé de façon synchrone si le cache (30 jours) est froid (`apps/parametres/pvgis_profils.py::_appel_pvgis`, délai 6 s, série 30 s).
- La réponse passe par `DevisSerializer`, qui peut appeler `build_quote_data` (`get_comparaison_options`).

**Part des études dans les 11 s — HYPOTHÈSE.** `balayage_adaptatif.py` note 4,1 s pour 39 tailles ; trois balayages donnent environ 12 s. Mesure qui tranche : chronométrer chaque étape de `rafraichir_etudes_du_devis` et compter les requêtes SQL d'un `replace-lines` sur un devis de 20 lignes.

**Correctif minimal.** Dans `_remplacer_lignes`, forcer seulement si `_entrees_etude_changees(devis, entete_ser.validated_data)` n'est pas vide (à lire avant `entete_ser.save`) ou si une clé de `etude_in` diffère de la valeur rangée. Sinon `force_etudes=False` : les empreintes décident (`_blocs_horaires_deja_a_jour` contrôle composition, entrées et batterie).

**Limite.** Si le nombre de panneaux ou la batterie change, les profils comparatifs (le calcul le plus lourd) se recalculent quand même. Second temps possible : les passer en tâche Celery après commit, comme l'écrêtage, après avoir vérifié que la page publique masque un bloc périmé.

**Test.** Espion sur `recommander_taille` : un `replace-lines` avec le même en-tête, les mêmes choix d'étude et un seul prix changé donne zéro appel. Un `remise_globale` changé donne au moins un appel. Comparer ensuite les blocs d'étude à ceux d'un recalcul forcé (identiques).

**Risque.** Moyen : un bloc qui dépendrait d'une donnée absente de son empreinte resterait périmé. Le test de comparaison ci-dessus le couvre ; à faire aussi pour l'étude C&I et le pompage, dont je n'ai pas lu les empreintes.

---

## 2. `conception/apercu` (p95 20 s, 40 abandons sur 108)

**L'absence d'anti-rebond est FAUSSE.** `frontend/src/pages/ventes/generator/hooks/useConceptionEcran.js` a un délai de 500 ms (`DELAI_APERCU_MS`) et un `AbortController`.

**Cause — PROUVÉ PAR LE CODE (mécanisme).**
- Chaque appel refait le calcul complet, sans cache serveur : `views/conception.py::apercu_conception` → `conception/service.py::apercu_conception` → `conception/moteur.py::_residentiel` → `_etudes` → `_dimensionnement` (sur un devis en mémoire, sans empreinte rangée : balayage complet à chaque fois).
- Le corps contient `investissement` (totaux des lignes, `corpsApercuConception`) : tout changement de prix, de quantité ou de remise relance le calcul entier, alors que seul le retour sur investissement en dépend.
- Un écran à deux options peut envoyer jusqu'à trois POST par changement.
- L'abandon coupe le navigateur, pas le serveur : le calcul continue et occupe un fil (production : 3 processus × 4 fils, `docker-compose.prod.yml`).

**Part de la file d'attente et de la mémoire pleine dans le p95 — HYPOTHÈSE.** Mesure : durée côté serveur par requête, comparée au temps vu par nginx, et nombre de calculs simultanés.

**Correctif minimal.** Mémoriser côté serveur (cache Redis, durée courte) le résultat du balayage, clé = société + empreinte des entrées + composition imposée, sans `investissement`. Un changement de prix ne recalcule alors que le retour sur investissement.

**Test.** Deux aperçus identiques sauf `investissement` : un seul appel à `recommander_taille`, retour sur investissement différent. Deux sociétés : jamais de partage.

**Risque.** Moyen : un prix catalogue modifié pendant la durée de vie du cache. Garder la durée courte ou inclure la date de dernière modification du catalogue dans la clé.

---

## 3. PDF : `/proposal` (11 s) et PDF public (12 s)

**Cause — PROUVÉ PAR LE CODE.** Les deux chemins de lecture re-rendent le PDF à chaque appel.
- `views/devis_pdf.py::proposal` et `public_views.py::proposal_pdf` appellent `generate_premium_devis_pdf(..., persist=False)`, envoient le fichier dans MinIO puis le retéléchargent.
- Seul un devis accepté avec exemplaire signé est servi sans rendu (`public_views.py::_octets_pdf_signe`).
- Un mécanisme de réutilisation existe déjà : `quote_engine/builder.py::cle_pdf_a_jour` (empreinte des données et des options, dans `devis.pdf_render_meta`). Il n'est pas utilisé par ces deux chemins ; le bouton « Télécharger » l'utilise.
- `quote_engine/residential/renderer.py::_PDF_CACHE` garde 32 PDF en mémoire, par processus (donc 3 caches séparés, vidés à chaque déploiement), et seulement après `build_quote_data`.

**Ce qui invalide.** Tout changement du dictionnaire de données du rendu ou des options change l'empreinte.

**Répartition des 11 s — HYPOTHÈSE.** `build_quote_data`, graphiques, jusqu'à plusieurs passes WeasyPrint, aller-retour MinIO. Mesure : chronométrer ces étapes, et vérifier que deux appels de suite dans le même processus touchent `_PDF_CACHE` (une donnée variable dans le dictionnaire le rendrait inopérant).

**Correctif proposé (zone à risque, sans refonte).** Mesurer d'abord. Puis, dans les deux vues seulement : calculer l'empreinte, chercher dans Redis la clé MinIO rangée sous (société, devis, options, empreinte, version du code), et servir le fichier sans rendu s'il existe. Aucune écriture sur le devis. La variante publique filigranée a sa propre clé.

**Test.** Deux GET d'un devis inchangé : un seul appel au moteur. Après modification d'une ligne : nouveau rendu. Options ou niveau de lien différents : jamais le même fichier.

**Risque.** Moyen à élevé : un PDF périmé montre de faux chiffres au client. La version du code dans la clé est obligatoire, sinon un correctif du moteur ne se voit pas. Le gain reste limité au coût après `build_quote_data`.

---

## 4. 895 notes « à facturer » sur 13 devis

**Cause — PROUVÉ PAR LE CODE.** La règle anti-doublon porte sur le jour, pas sur l'acceptation.
- Tâche quotidienne à 7 h 25 : `erp_agentique/celery.py` (`ventes-devis-a-facturer-reminder`) → `scheduled.py::devis_a_facturer_reminder` → `activity.py::log_devis_a_facturer_reminder`.
- La garde est `filter(field='a_facturer', new_value=<date du jour>)` : une note par devis et par jour, sans fin, tant qu'aucune facture n'existe.

**Correctif minimal.** Chercher une note `a_facturer` créée depuis `devis.date_acceptation` (une seule note par acceptation ; une nouvelle acceptation en refait une). La file « à facturer » (`selectors_facturation.py::devis_a_facturer`) garde le devis visible. Le nettoyage des notes déjà écrites est une décision à part.

**Test.** Deux passages à deux dates différentes : une seule note. `tests/test_zfac12_devis_a_facturer.py` (deux passages le même jour) doit rester vert.

**Risque.** Faible.

---

## 5. 11 e-mails de devis en échec sur 21, dont 10 sans adresse

**Cause 1 — PROUVÉ PAR LE CODE.** La fenêtre d'envoi de la liste des devis ne préremplit jamais l'adresse.
- `frontend/src/pages/ventes/devisList/useDevisEnvoi.js::openEmailModal` lit `d.client_email`.
- Aucun sérialiseur de devis ne sert ce champ : la case est toujours vide.
- `DevisList.flux.golden.test.jsx` invente `client_email`, d'où un test vert à tort.

**Cause 2 — PROUVÉ PAR LE CODE.** Le bouton « Envoyer » reste actif case vide (`EnvoiDialogs.jsx`), avec l'aide « Laissez vide pour utiliser l'email du client enregistré ».

**Ce que voit l'utilisateur.** Après le clic, une erreur « Aucune adresse email destinataire. » (409, `views/devis_envoi.py::envoyer_email`), et une ligne en échec au journal des e-mails. Le serveur regarde `client.email`, jamais l'e-mail du lead.

La fenêtre d'envoi de la fiche lead (`EnvoiDevisDialog.jsx`) désactive le bouton quand le lead n'a pas d'adresse.

**Origine des 10 échecs — HYPOTHÈSE.** Mesure : pour chaque échec, le lead avait-il une adresse, et de quel écran venait l'appel (referer nginx).

**Correctif minimal.** Servir l'adresse effective du client dans le sérialiseur de devis (contrat à mettre à jour), préremplir la case, désactiver « Envoyer » si elle est vide et qu'aucune adresse client n'existe, avec la phrase « Aucune adresse e-mail : saisissez-en une ».

**Test.** Sérialiseur : le champ est servi, borné à la société. Front : client sans adresse, bouton désactivé. Corriger le golden pour qu'il suive le contrat réel.

**Risque.** Faible.

**Remarque.** Le retour « sans adresse » est fait à l'intérieur de la transaction : le lien client créé et le mode de gamme sont enregistrés malgré l'échec.

---

## 6. 145 brouillons, dont 143 de plus de 14 jours

**Cause — PROUVÉ PAR LE CODE.** Aucun parcours ne sort un brouillon de son état.
- `domain/recouvrement.py::expire_stale_devis` ne traite que les devis envoyés.
- Je n'ai trouvé aucune tâche d'archivage ni de nettoyage des brouillons (recherche par noms et par filtres de date). La suppression est manuelle.
- La liste ne les masque pas : le filtre par défaut est « tous » (`DevisList.jsx`).

**Nuance.** `utils/expiry.py::is_expired` compte le brouillon comme « en attente » : passé sa validité (ou création + durée de validité société), la liste l'affiche « Expiré » sans changer son statut. Le filtre « Brouillon » les exclut.

**Correctif minimal (décision du fondateur).** Sans suppression : masquer par défaut les brouillons expirés dans la liste, avec un filtre pour les revoir ; ajouter ensuite un archivage groupé si voulu. Ne pas réutiliser `is_active=False` sans le vérifier, il sert aux versions remplacées.

**Test.** La vue par défaut n'affiche pas un brouillon expiré ; le filtre le montre ; la recherche par référence le retrouve.

**Risque.** Faible, mais un devis que le commercial cherche peut paraître disparu.

---

## 7. Signatures sans navigateur

**Une acceptation saisie par l'équipe crée bien une ligne `DevisSignature` — PROUVÉ PAR LE CODE.** `views/devis_cycle.py::accepter` → `accept_devis(consentement=False)`, sans IP ni navigateur → `domain/cycle_vie.py::_create_esign_record`, appelé pour tous les canaux.

**L'écran ne distingue pas — PROUVÉ PAR LE CODE.** `DevisRow.jsx` affiche « Proposition signée — nom le date » dès que `est_signe` est vrai, et `serializers.py::get_est_signe` est vrai pour toute ligne. Le domaine sait pourtant faire la différence : consentement (`consentement_explicite` ou `consent_esign`), voir `domain/ecretage_onduleur.py::_signe_electroniquement`.

**Correction à la lecture des mesures : « pas de navigateur » ne prouve pas une saisie par l'équipe.** Le relais du site public, `apps/web/src/pages/api/proposition-accept.ts`, transmet l'IP mais pas le `user-agent` (les relais `proposition-vu` et `proposition-pdf` le font). Django lit celui du relais. PROUVÉ pour l'omission ; que la valeur reçue soit vide est une HYPOTHÈSE.

**Les 15 signatures sont-elles des saisies internes — HYPOTHÈSE.** Deux seulement ont une IP. Mesure : compter `consent_esign` vrai ou faux parmi les 15.

**Correctif minimal.** (a) Servir `par_client` dans `signature_info` (consentement vrai) et afficher « Acceptation saisie par l'équipe » sinon. (b) Faire relayer le `user-agent` par `proposition-accept.ts`.

**Test.** Acceptation interne : `par_client` faux et libellé « saisie par l'équipe » ; acceptation publique : vrai et « Proposition signée ». Test du relais : l'en-tête `user-agent` est transmis.

**Risque.** Faible. Les lignes existantes ne retrouveront pas leur navigateur.
