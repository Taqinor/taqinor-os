"""CALX2 — une ligne par action rattachée, ajoutée EN FIN, jamais réordonnée.

Ce module ne contient AUCUNE logique : il ne fait qu'IMPORTER, dans l'ordre
historique, les sous-modules de ``apps/calepinage/views/`` qui posent une
``@action`` sur le ``CalepinageViewSet`` par affectation d'attribut de classe.
Importer le sous-module SUFFIT à rattacher son action : c'est l'exécution du
module qui fait ``CalepinageViewSet.<action> = <fonction>``.

POURQUOI CE FICHIER EXISTE (décision D-CALX 13, 21/09/2026)
------------------------------------------------------------
Avant CALX2, ces imports vivaient dans ``urls.py``. Conséquence mesurée sur le
groupe CALX : chaque tâche qui ajoutait une action devait déclarer ``urls.py``
dans son ``Files:``, donc ``scripts/plan_lanes.py`` unionnait toutes ces tâches
dans UNE seule lane (337 tâches sur 353) — et la clé de pairage PACT11 faisait
refuser les moitiés frontend. ``urls.py`` n'est désormais rouvert QUE par
CALX2 ; tout le reste passe par ce fichier, déclaré APPEND-ONLY dans
``scripts/plan_lanes.py`` (``_APPEND_ONLY_SUFFIXES``), donc deux tâches qui
l'écrivent ne fondent plus leurs lanes.

LA RÈGLE, ET ELLE EST STRICTE
------------------------------
* UNE ligne d'import par action rattachée, précédée de son commentaire
  ``# CALX<id> — …`` ;
* elle s'ajoute **EN FIN** de la liste ci-dessous, jamais au milieu ;
* l'ordre existant n'est **JAMAIS** réordonné (deux tâches qui trient ce
  fichier chacune à leur façon, c'est le conflit de fusion garanti que la
  règle append-only évite) ;
* aucune autre instruction n'entre ici : pas de ``path()``, pas de
  ``router.register``, pas de vue — ils restent dans ``urls.py`` et dans les
  sous-modules.

``urls.py`` importe ce SEUL module, **AVANT** ``router.register(...)`` : DRF
inspecte les attributs de la classe au moment de l'enregistrement
(``get_extra_actions()``), donc une action rattachée après coup ne serait
jamais routée.

La garde CI ``scripts/check_api_contract.py`` connaît ce patron de greffe
(elle lit les affectations ``CalepinageViewSet.<action> = <fonction>`` des
modules frères) : ces routes existent pour elle comme n'importe quelle
méthode — mais seule l'affectation ÉCRITE est vue, jamais un ``setattr``.

Aucun couplage neuf vers les modules parqués (appels d'offres) ni vers la
GED n'entre ici (décision D-CALX 2) — la garde ``test_calx2_rattachements``
greppe ce fichier, d'où la formulation sans nom de paquet.
"""
from __future__ import annotations

# CAL243 — rattache l'action ``equipements`` au ``CalepinageViewSet`` par
# import (affectation d'attribut de classe, voir la docstring du module) ;
# doit s'exécuter AVANT ``router.register`` pour que le routeur la découvre.
from . import equipements as _equipements_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL92/93 — même patron : rattache l'action ``horizon`` (profil d'horizon
# PVGIS ``printhorizon``, contrat CAL92).
from . import horizon as _horizon_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL144 — même forme pour l'export CSV (``calepinages/<pk>/export-csv/``) :
# code dans un fichier neuf, enregistrement en une ligne additive.
from . import export_csv as _export_csv_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL246 — même patron : rattache l'action ``modeles`` (bibliothèque).
from . import bibliotheque as _bibliotheque_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL208 — même patron : rattache ``archiver``/``restaurer-corbeille``.
from . import archivage as _archivage_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL216 — même patron : rattache ``export-layout``/``import-layout``.
from . import io_layout as _io_layout_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL159 — même discipline pour l'action ``pompage`` (dimensionnement du
# pompage solaire, services CAL155-CAL158) : code dans son propre fichier,
# rattachement par cet import, AVANT ``router.register``.
from . import pompage as _pompage_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL139 — même patron : rattache ``pertes``/``enregistrer-pertes``.
from . import simulation as _simulation_actions  # noqa: F401 — import d'enregistrement (D-ENF22)
# CAL191 — même patron : rattache ``dossiers-reglementaires`` (contrat CAL247).
from . import reglementaire as _reglementaire_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX39 — même patron : rattache ``importer-plan`` (analyse d'un plan DXF /
# PDF vectoriel déposé, service CAL62). Aucune écriture : la porte rend le
# contour, elle ne pose aucun ``roof_layout``.
from . import import_plan as _import_plan_action  # noqa: F401 — import d'enregistrement (D-ENF22)

# CALX35 — même patron : rattache ``dupliquer`` (la porte HTTP du service de
# copie CAL14, ``services/variantes.py::dupliquer``).
from . import cycle as _cycle_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX47 — même patron : rattache ``depuis-lead`` (la porte CRM du module,
# idempotente, qui appelle ``services/creation.py::_creer_pour_lead``).
from . import depuis_lead as _depuis_lead_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX62 — même patron : rattache ``meteo-fichier`` (le dépôt d'une série
# météo horaire de la société, lue par ``services/meteo_fichier.py``).
from . import meteo_fichier as _meteo_fichier_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX244 — même patron : rattache ``raccordement`` (GET + POST du point de
# raccordement réseau, services/raccordement.py, contrat CALX205).
from . import raccordement as _raccordement_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX109 — même patron : rattache ``modules-disponibles`` (les fiches
# « module » du catalogue de la société avec leurs cotes réelles, lues par
# ``services/modules_stock.py``, contrat CALX109).
from . import modules_disponibles as _modules_disponibles_action  # noqa: F401 — import d'enregistrement (D-ENF22)

# CALX228 — même patron : rattache ``troncons`` (le métré et la chute tronçon
# par tronçon, contrat CALX203, servi par ``services/troncons.py``). Lecture
# PURE : la porte n'écrit rien.
from . import troncons as _troncons_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX107 — même patron : rattache ``plan-importe`` (l'URL servie et la taille
# en pixels de la pièce jointe que le document désigne comme plan de fond).
# LECTURE PURE : la porte n'écrit rien.
from . import plan_importe as _plan_importe_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX297 — même patron : rattache les DOCUMENTS du lot 6
# (``views/documents.py`` : ``rapport-etude.pdf`` d'abord, puis les pièces
# suivantes du lot dans le MÊME fichier). Lecture PURE : aucun statut ne bouge.
from . import documents as _documents_actions  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX370 — même patron : rattache ``import-projet`` (réimportation du fichier
# ``export-projet.json``, ``services/export_projet.importer_projet``).
from . import projet_json as _projet_json_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX341 — même patron : rattache ``comparer-projets`` (comparatif de 1 à 5
# calepinages, action de liste) et ``comparatif.xlsx`` (le même en classeur).
# Lecture PURE : aucune simulation lancée, aucun statut ne bouge.
from . import comparaison_projets as _comparaison_projets_actions  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX343 — même patron : rattache ``etiquettes`` (GET/POST/DELETE des
# étiquettes libres, ``records.Tag``/``TaggedItem`` ; garde choisie par méthode).
from . import etiquettes as _etiquettes_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX345 — même patron : rattache ``versions_diff`` (GET
# ``versions/<version_id>/diff/``, le différentiel entre deux versions).
# Lecture PURE : aucune version n'est créée.
from . import versions_diff as _versions_diff_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX347 — même patron : rattache ``approbation`` (GET l'état / POST la
# décision du second regard, contrat CALX334, services/approbation.py).
from . import approbation as _approbation_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX359 — même patron : rattache ``bom-fixation`` (la nomenclature de
# fixation, contrat CALX335, services/fixation.py). Lecture PURE.
from . import fixation as _fixation_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX364 — même patron : rattache ``releve-visite`` (GET/POST la reprise de la
# visite technique validée, contrat CALX336, services/reprise_visite.py).
from . import reprise_visite as _reprise_visite_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALX366 — même patron : rattache ``pose-reelle`` (GET/POST la pose réelle et
# ses écarts, contrat CALX337, services/asbuilt.py).
from . import asbuilt as _asbuilt_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL65 — même patron : rattache ``suggestions-pente`` (proposer / accepter /
# refuser une suggestion de pente IGN, D-ACAL-19).
from . import suggestion_pente as _suggestion_pente_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL310 — même patron : rattache ``consommation/proposer`` (la
# consommation PROPOSÉE par le serveur, ``services/consommation.py``).
from . import consommation as _consommation_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL72 — même patron : rattache ``fond-plan`` (téléverse une image de plan
# et ÉCRIT l'underlay par section). Fichier À PART de ``import_plan`` : la
# porte ``importer-plan`` reste une LECTURE (CALX39).
from . import fond_plan as _fond_plan_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# CALA2 — même patron : rattache les routes MINCES de l'assistant (résumé,
# du-lead, a-traiter, contenance, preparer, publier-devis), ``views/assistant.py``.
from . import assistant as _assistant_actions  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL400 — même patron : rattache ``brouillon`` (GET/PUT/DELETE du brouillon
# d'atelier de l'appelant, côté serveur, ``services/brouillon.py``).
from . import brouillon as _brouillon_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL392 — même patron : rattache ``parcours`` (GET l'état des 5 étapes du
# parcours guidé et « ce qui manque » regroupé, ``services/parcours_guide.py``).
# Lecture PURE : ni statut, ni version, ni écriture.
from . import parcours_guide as _parcours_guide_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL468 — même patron : rattache ``balayage`` (POST le balayage d'orientation
# d'un pan libre en tâche de fond, ``services/balayage.py``, nature ``balayage``).
# N'écrit RIEN au calepinage : il ne simule que des copies du document.
from . import balayage as _balayage_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL403 — même patron : rattache ``profil-depart`` (action de LISTE : GET le
# profil sourcé, POST/DELETE l'appliquer/retirer, ``services/profil_depart.py``).
from . import profil_depart as _profil_depart_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL485 — même patron : rattache ``detection-toit`` (GET la disponibilité,
# POST une PROPOSITION de toit par IA à confirmer, ``services/detection_toit.py``).
# N'écrit RIEN au calepinage ; l'image n'est jamais stockée.
from . import detection_toit as _detection_toit_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL594 — même patron : rattache ``variantes-par-module`` (POST : une variante
# par module du stock sur la même implantation, ``services/variantes_modules.py``).
from . import variantes_modules as _variantes_modules_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL960 — même patron : rattache ``catalogue-materiel`` (GET : produits actifs
# de la société à cocher comme favoris, sans prix).
from . import catalogue_materiel as _catalogue_materiel_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL558 — même patron : rattache ``systemes-fixation`` (liste/création) et
# ``systemes-fixation/<id>`` (lecture/modification/suppression) du catalogue société.
from . import systemes_fixation as _systemes_fixation_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL730 — même patron : rattache ``soleil-legal`` (GET : heure solaire vraie ↔
# heure légale d'un jour au site, fuseau SAISI, rien n'est écrit).
from . import soleil_legal as _soleil_legal_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL535 — même patron : rattache ``suggestions-pente-relief`` (POST : la pente
# de chaque pan lue sur un relief GeoTIFF déposé, sans porte du pays ni IGN).
from . import suggestion_pente_relief as _pente_relief_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL871 — même patron : rattache ``explications`` (GET : le registre des phrases).
from . import explications as _explications_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL860 — même patron : rattache ``pret-a-envoyer`` (GET : les contrôles d'envoi).
from . import pret_a_envoyer as _pret_a_envoyer_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL887 — même patron : rattache ``production-mesuree`` (GET/PUT : les douze kWh mesurés et leur écart au P50).
from . import production_mesuree as _production_mesuree_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# H3 (22/11) — même patron : rattache ``cible-factures`` (GET : la taille tirée des factures, hors démarrage).
from . import toiture_lead as _cible_factures_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ACAL2178 — même patron : rattache ``ecarts-devis`` (GET) et ``arbitrer-devis`` (POST).
from . import arbitrage_devis as _arbitrage_devis_action  # noqa: F401 — import d'enregistrement (D-ENF22)
# ↑ AJOUTER LA LIGNE SUIVANTE ICI, EN FIN — jamais au milieu, jamais de tri.

#: Les sous-modules de vues rattachés ci-dessus, dans leur ordre d'import.
#: Documentaire et TESTABLE (``tests/test_calx2_rattachements.py`` compare
#: cette liste aux actions réellement découvertes par le routeur) : une ligne
#: d'import ajoutée sans sa ligne ici — ou l'inverse — rougit.
MODULES_RATTACHES = (
    'equipements',
    'horizon',
    'export_csv',
    'bibliotheque',
    'archivage',
    'io_layout',
    'pompage',
    'simulation',
    'reglementaire',
    'import_plan',  # CALX39
    'cycle',  # CALX35
    'depuis_lead',  # CALX47
    'meteo_fichier',  # CALX62
    'raccordement',  # CALX244
    'modules_disponibles',  # CALX109

    'troncons',  # CALX228

    'plan_importe',  # CALX107
    'documents',  # CALX297
    'projet_json',  # CALX370
    'comparaison_projets',  # CALX341
    'etiquettes',  # CALX343
    'versions_diff',  # CALX345
    'approbation',  # CALX347
    'fixation',  # CALX359
    'reprise_visite',  # CALX364
    'asbuilt',  # CALX366
    'suggestion_pente',  # ACAL65
    'consommation',  # ACAL310
    'fond_plan',  # ACAL72
    'assistant',  # CALA2
    'brouillon',  # ACAL400
    'parcours_guide',  # ACAL392
    'balayage',  # ACAL468
    'profil_depart',  # ACAL403
    'detection_toit',  # ACAL485
    'variantes_modules',  # ACAL594
    'catalogue_materiel',  # ACAL960
    'systemes_fixation',  # ACAL558
    'soleil_legal',  # ACAL730
    'suggestion_pente_relief',  # ACAL535
    'explications',  # ACAL871
    'pret_a_envoyer',  # ACAL860
    'production_mesuree',  # ACAL887
    'toiture_lead',  # H3 (cible-factures)
    'arbitrage_devis',  # ACAL2178
)

__all__ = ['MODULES_RATTACHES']
# ACAL1 — contrat calepinage_layout_section.json (M0)
# ACAL3 — contrat calepinage_publication.json (M0)
# ACAL8 — contrat calepinage_pertes.json (M0)
# ACAL9 — contrat calepinage_entree_electrique.json (M0)
# ACAL9 — contrat calepinage_publication_electrique.json (M0)
# ACAL11 — contrat calepinage_liste.json (M0)
# ACAL12 — contrat calepinage_creation_conflit.json (M0)
# ACAL13 — contrat calepinage_photos.json (M0)
# ACAL15 — contrat gabarits_dossier_reglementaire.json (M0)
# ACAL21 — contrat calepinage_consommation_proposee.json (M0)
