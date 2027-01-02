# Demande à `core` : ce que chaque PDF charge, avant de limiter `core/pdf.py`

Origine : session Documents, 02/01/2027. Le changement DR-1 limitait `render_pdf` aux images incluses (`data:`) pour toute l'application ; il a été retiré car un appelant au moins imprime une adresse. Il est refait pour les seuls modèles de documents (DR-7, `apps/ged/html_sans_ressource.py`). Voici la liste qu'il fallait avant.

**Comment.** Lecture de chaque appelant et de son gabarit, puis un enregistreur posé sur le moteur pendant leurs tests : il note tout ce qu'un PDF charge. Résultats sous le tableau.

## Ce qui charge autre chose que `data:`

| Appelant | Ce qu'il charge |
|---|---|
| `calepinage/services/documents/gabarit_document.py` (l. 94, 291, 537) : en-tête et page de garde communs aux pièces du calepinage | **Le logo du thème, `TenantTheme.logo_url`, en `http://` ou `https://`**, seulement quand la société n'a pas de logo de devis |
| `parametres/gabarits.py` `rendre_pdf` | Le corps d'un gabarit est écrit par un utilisateur : il peut désigner n'importe quelle adresse. Rien dans le code n'en a besoin |

## Ce qui ne charge que des images incluses, ou rien

| Appelant | Images | Comment |
|---|---|---|
| `reporting/report_pdf.py` | logo | lu du stockage, `data:` |
| `reporting/scheduled_reports.py` (tableau de bord) | aucune | |
| `monitoring/report.py`, `report_carbon.py`, `report_warranty.py` | aucune | |
| `ventes/views/regulatory.py`, `ventes/diagram_views.py` | dessin SVG en ligne | |
| `ventes/quote_engine/annexe_options.py` (`composer_html`) | une page du devis, mesurée | |
| `visites/compte_rendu.py` | logo, photos, signature | `_image`, `data:` |
| `portail/pdf_commissions.py` (et `views_externes.py`, qui l'appelle) | aucune | |
| `calepinage` : `rapport/`, `planche`, `plan_lestage`, `note_calcul`, `rapport_ombrage`, `sld_export`, `pack_technique`, `reglementaire`, `documents/*` | dessins SVG en ligne, carte d'ombrage, photos | `data:` ; `url(#…)` désigne un motif du même dessin. Leur en-tête commun est la première ligne du tableau précédent |
| `adminops/views.py`, `views_licences.py`, `authentication/views.py` (kit de démonstration), `core/sla.py` | aucune prévue | |
| `documents/builders.py` | logo, signatures | `data:` (la signature est refusée à la saisie sinon) |
| `documents/contrats/rendu/` | polices, motif, signature | `data:` |
| `ged/services.py` : certificat de signature | QR | `data:` |
| `ged/services.py` : modèle de document | images incluses | nettoyé avant le rendu (DR-7) |
| `core/documents.py` `render_document_pdf`, en-tête de `core/pdf.py` | aucune | texte seul ; aucun appelant hors tests pour le premier |

Hors de cette liste : les rendus qui appellent le moteur sans passer par `core/pdf.py` (devis, facture, avoir, reçu) ; une règle posée dans `core/pdf.py` ne les touche pas.

## Ce que l'enregistreur a vu

611 rendus passés par `core/pdf.py`, 720 images `data:`, **aucune autre adresse**. Les essais n'ont pas de logo de thème : la première ligne du premier tableau vient de la lecture du code.

- Rendus par les essais : toutes les pièces du calepinage sauf `plan_lestage` et `sld_export`, `documents/builders.py`, `documents/contrats/rendu/`, `monitoring`.
- **Lus dans le code, pas vus en marche** (les essais remplacent le moteur ou ne l'appellent pas) : `reporting`, `visites`, `portail`, `adminops`, `authentication`, `core/sla.py`, `core/documents.py`, `parametres/gabarits.py`, `ventes/views/regulatory.py`, `ventes/diagram_views.py`, `ventes/quote_engine/annexe_options.py`, `plan_lestage`, `sld_export`.

## Ce qu'un changement séparé devrait faire

1. Logo du thème : le lire une fois côté serveur et l'inclure en `data:`, comme les autres logos.
2. `parametres/gabarits.py` : passer le HTML par `html_sans_ressource`, à déplacer alors dans `core`.
3. Ensuite seulement, limiter `core/pdf.py`, avec un test par appelant du premier tableau.

## Ce qui peut se faire tout de suite, sans toucher aux autres PDF

Ajouté le 02/01/2027. Un paramètre facultatif de `render_pdf`, par exemple `images_incluses_seulement=False` : à vrai, le moteur reçoit un
chargeur d'adresses qui ne rend que les adresses `data:` et refuse les autres. Par défaut, rien ne change pour personne.

- Documents l'allume pour ses modèles (une ligne dans `services.rendre_modele`) : c'est une seconde barrière, derrière le nettoyage du HTML.
- `parametres/gabarits.py` peut l'allumer le même jour : rien dans son code n'a besoin d'une adresse.

Documents ne peut pas poser cette barrière seul : `core/pdf.py` est la seule porte autorisée vers le moteur (contrôle
`scripts/check_platform.py`), et elle n'accepte pas de chargeur aujourd'hui.
