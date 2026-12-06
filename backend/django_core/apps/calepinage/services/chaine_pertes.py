"""CALX147 — L'ORDONNANCEUR de la chaîne de pertes séquentielle.

CE QUI EXISTAIT, ET POURQUOI IL NE SUFFISAIT PAS
-------------------------------------------------
``services/pertes_politique.py`` ne fait qu'ADDITIONNER des pourcentages
saisis en une valeur unique envoyée à PVGIS (``pvgis_serie.py`` :
``'loss': politique.valeur_loss``). Une somme n'a ni ordre, ni énergie avant
et après, ni étape omise : aucun diagramme de pertes n'en sort, et deux
postes qui décrivent la même perte s'additionnent sans que personne ne le
voie. PVsyst publie au contraire une CASCADE ordonnée, chaque poste
s'appliquant à ce qui reste du précédent
(https://www.pvsyst.com/help/project-design/array-and-system-losses/index.html).

CE QUE FAIT CE MODULE, ET RIEN D'AUTRE
----------------------------------------
Il ORDONNANCE. Il ne calcule aucune perte : chaque poste est une fonction
PURE dans son propre module ``services/etapes/<poste>.py`` (la recette
d'enregistrement est en tête de ``services/etapes/__init__.py``). Ici on
trouve l'ordre (``ORDRE_ETAPES``), la boucle, la mesure de l'énergie avant
et après chaque étape, et les trois refus qui rendent la cascade lisible :

1. une étape OMISE laisse la série INCHANGÉE — si elle l'a modifiée, elle
   est refusée en étant nommée ;
2. une étape qui rend PLUS d'énergie qu'elle n'en a reçu sans déclarer
   ``gain=True`` est refusée en étant nommée (deux conventions de signe dans
   le même tableau donneraient deux Sankey pour la même toiture) ;
3. une étape qui s'applique sans nommer la SOURCE de son entrée est refusée :
   un chiffre qu'on ne peut pas sourcer ne se défend pas (D-CALX 7).

Aucune étape n'a de valeur par défaut, et l'ordonnanceur n'en fabrique
aucune : une entrée absente donne une étape omise, motivée, à ``null`` —
jamais un 0 %, qui se lirait « cette étape ne coûte rien ».

L'ARBITRAGE CALCULÉ / SAISI (CALX149)
---------------------------------------
Le catalogue accepte une saisie pour quinze postes, et plusieurs d'entre eux
savent désormais se CALCULER (le thermique depuis la fiche, l'ohmique DC
depuis les longueurs du plan). Rien n'arbitrait : les deux coexistaient. La
règle est ici, une seule fois — l'étape calculée PRIME, et la saisie du même
nom est publiée ÉCARTÉE sous ``cascade[].entree.saisie_ecartee`` avec le nom
de l'étape qui l'a calculée (c'est de là que le panneau de saisie tire sa
LECTURE SEULE). L'étape non calculable laisse la place au poste saisi
SOURCÉ ; une saisie sans source ne s'applique jamais et son nom part dans
``postes_non_sources``.

UNE REQUÊTE MÉTÉO PAR PLAN, JAMAIS PAR MODULE (CALX155)
---------------------------------------------------------
``appliquer_chaine`` INSTALLE dans le contexte ``serie_du_pan(pan)`` : une
mémoire keyée comme le cache PVGIS existant (coordonnées au dix-millième,
angles au dixième de degré), si bien que deux pans de même inclinaison et
même azimut ne font qu'un appel, partagé par tous leurs modules. Un module
d'étape n'appelle donc JAMAIS PVGIS lui-même. Le compteur d'appels réels est
publié dans ``meteo.appels_pvgis``. C'est le seul effet de bord de cette
fonction sur le contexte, et il est volontaire : le contexte est le lieu que
toutes les étapes partagent.

CE QU'IL REND
--------------
``appliquer_chaine(serie, contexte)`` rend ``(serie, cascade)`` : la série
telle qu'elle ressort de la dernière étape appliquée, et le bloc
``resultat['cascade']`` au format du contrat committé
``contract_samples/calepinage_pertes_cascade.json`` (CALX141) — cinq clés
``etapes``, ``ordre``, ``total_pct``, ``postes_non_sources``, ``hash_entree``,
et douze champs par étape. ``resultat['pertes']`` n'est pas touché : il reste
la LISTE PLATE des postes saisis (D-CALX 11).
"""
from __future__ import annotations

from apps.calepinage.services import (etapes as _etapes,
                                      noms_reglages_meteo as _noms)  # lot 22
from apps.calepinage.services import orientation as _orientation
from apps.calepinage.services.pvgis_serie import (
    BASE_HEURE_LOCALE_LEGALE, BASE_HEURE_LOCALE_STANDARD, BASE_HEURE_UTC,
    MOTIF_TMY_HORIZONTAL, cle_de_cache,
)
from apps.calepinage.services.p50p90 import bankable
from apps.calepinage.services.site import (
    decalage_utc_minutes, fuseau_du_site,
)
from . import chaine_decalage as _decalage
from . import chaine_resolution as _resolution
from . import irradiation_mensuelle as _irr
from .periode_meteo import (PORTEE_PERIODE_PARTIELLE, periode_de_la_serie)
from .valeurs import nombre as _flottant

#: L'ORDRE DE LA CHAÎNE — le seul endroit du dépôt qui le déclare (CALX148).
#: ``services/pertes.py::CATALOGUE`` est un TUPLE de noms sans rang, et
#: ``pertes_politique.py`` les somme : l'ordre n'existe QUE ci-dessous.
#: Chaque rang porte la source doctrinale qui le place là.
#:
#: SOURCES CITÉES :
#: * PVsyst — Array and system losses, la liste ordonnée IAM → salissure →
#:   irradiance → thermique → LID → qualité → mismatch → ohmique DC →
#:   onduleur → ohmique AC → transfo → auxiliaires → indisponibilité :
#:   https://www.pvsyst.com/help/project-design/array-and-system-losses/
#: * PV*SOL — Energy balance, « clipping on account of the MPP voltage
#:   range » AVANT « DC/AC conversion », et des diodes à 0,5 % :
#:   https://help.valentin-software.com/pvsol/en/pages/results/energy-balance/
#: * Aurora — System Losses, « Snow (default 0%) » comme poste à part
#:   entière des pertes d'irradiance :
#:   https://help.aurorasolar.com/hc/en-us/articles/220450107-System-Losses
#: * PVsyst — Shadings, les ombrages évalués à chaque pas de temps :
#:   https://www.pvsyst.com/help/project-design/shadings/index.html
ORDRE_ETAPES = (
    # — ce qui atteint le plan des modules (PVsyst, Shadings) —
    'horizon',            # masque lointain : avant tout ombrage proche
    'ombrage_proche',     # matrice 12×24 du constructeur
    'acces_module',       # solarAccess module par module (même moteur)
    'ombrage_diffus',     # diffus × facteur de vue du ciel (ACAL461)
    'inter_rangees',      # auto-ombrage des rangées entre elles
    'bifacial',           # GAIN, juste après l'auto-ombrage (préambule L3)
    # — l'optique et l'irradiance (PVsyst, Array and system losses) —
    'iam',                # incidence : Fresnel physique par défaut (D-CALX 16)
    'spectral',           # PVsyst modélise le spectre ; nous, jamais (v1)
    'salissure',          # soiling, mois par mois
    'neige',              # poste d'irradiance à part entière (Aurora)
    'niveau_irradiance',  # rendement à faible éclairement
    # — le champ DC (PVsyst) —
    'thermique',          # échauffement au-dessus du STC
    'qualite_module',     # tolérance de puissance
    'lid',                # première exposition
    'mismatch_fabricant',  # dispersion entre modules d'un même lot
    'mismatch_ombrage',   # dispersion I-V créée par l'ombre, par chaîne
    'diodes',             # sous-chaînes de la fiche × accès par bande (ACAL722)
    'optimiseur',         # rendement de la fiche, modules équipés (ACAL723)
    'ohmique_dc',         # chutes sur les longueurs du plan
    # — la conversion (PV*SOL : MPPT → rendement → écrêtage) —
    'mppt',               # fenêtre de tension MPP : AVANT la conversion
    'onduleur',           # rendement η(P)
    'ecretage',           # plafond de puissance en sortie
    # — l'aval (PVsyst) —
    'ohmique_ac',
    'transformateur',
    'auxiliaires',
    'indisponibilite',
)

#: ACAL53 — LES TROIS PHASES de la chaîne, dans l'ordre de ``ORDRE_ETAPES``.
#: Un toit à plusieurs pans passe chaque pan dans la phase PAN (son
#: irradiance, ses ombres, son câblage DC), puis la SOMME DC des pans
#: rattachés aux onduleurs dans la phase ONDULEUR (fenêtre MPPT, η(P),
#: écrêtage, ohmique AC, transformateur : ils voient la puissance de TOUS les
#: pans à la fois), puis le site dans la phase SITE. Un toit à UN pan passe
#: les trois d'affilée — strictement le comportement d'avant.
ETAPES_PAN = ORDRE_ETAPES[:ORDRE_ETAPES.index('mppt')]
ETAPES_ONDULEUR = ('mppt', 'onduleur', 'ecretage', 'ohmique_ac',
                   'transformateur')
ETAPES_SITE = ('auxiliaires', 'indisponibilite')
PHASES = {'pan': ETAPES_PAN, 'onduleur': ETAPES_ONDULEUR, 'site': ETAPES_SITE}

#: ACAL53 — les étapes d'OMBRAGE d'un pan : leur perte cumulée est la
#: ``perte_ombrage_pct`` publiée par pan dans ``resultat['ombrage']``.
ETAPES_OMBRAGE = ('horizon', 'ombrage_proche', 'acces_module',
                  'inter_rangees')

#: ACAL53 — la clé sous laquelle l'appelant POSE la cascade de la phase PAN de
#: chaque pan (``{clé du pan: cascade}``) ; ``_bloc_ombrage`` la publie.
CLE_CASCADES_PAR_PAN = 'cascades_par_pan'

#: Le libellé FRANÇAIS de chaque étape. Il vit ici parce qu'une étape non
#: livrée doit quand même se NOMMER dans la cascade : un rang sans libellé
#: serait une ligne muette dans le diagramme de pertes.
LIBELLES = {
    'horizon': "Masque lointain (ligne d'horizon)",
    'ombrage_proche': 'Ombrage proche (matrice 12×24)',
    'acces_module': 'Accès solaire, module par module',
    'ombrage_diffus': 'Ombrage du diffus (vue du ciel)',
    'inter_rangees': 'Auto-ombrage entre rangées',
    'bifacial': 'Gain bifacial en face arrière',
    'iam': "Incidence (IAM)",
    'spectral': 'Correction spectrale',
    'salissure': 'Salissure',
    'neige': 'Couverture de neige',
    'niveau_irradiance': "Niveau d'irradiance",
    'thermique': 'Échauffement des modules',
    'qualite_module': 'Qualité module',
    'lid': 'LID (première exposition)',
    'mismatch_fabricant': 'Dispersion de fabrication (mismatch)',
    'mismatch_ombrage': "Dispersion d'ombrage (I-V par chaîne)",
    'diodes': 'Diodes de chaîne',
    'optimiseur': 'Optimiseurs de puissance',
    'ohmique_dc': 'Pertes ohmiques DC',
    'mppt': 'Fenêtre MPPT',
    'onduleur': 'Rendement onduleur',
    'ecretage': 'Écrêtage',
    'ohmique_ac': 'Pertes ohmiques AC',
    'transformateur': 'Transformateur',
    'auxiliaires': 'Auxiliaires',
    'indisponibilite': 'Indisponibilité',
}

#: LA GARDE CATALOGUE ↔ ORDRE, sens 1 (CALX148) : l'étape de la chaîne et le
#: POSTE SAISI de ``services/pertes.py::CATALOGUE`` qu'elle recouvre. Deux
#: noms diffèrent volontairement (``irradiance`` du catalogue est
#: ``niveau_irradiance`` ici ; ``mismatch`` est celui du FABRICANT) : la
#: correspondance est déclarée plutôt que devinée, sinon l'arbitrage de
#: CALX149 laisserait passer un double comptage.
POSTE_PAR_ETAPE = {
    'iam': 'iam',
    'salissure': 'salissure',
    'niveau_irradiance': 'irradiance',
    'thermique': 'thermique',
    'qualite_module': 'qualite_module',
    'lid': 'lid',
    'mismatch_fabricant': 'mismatch',
    'ohmique_dc': 'ohmique_dc',
    'ohmique_ac': 'ohmique_ac',
    'onduleur': 'onduleur',
    'transformateur': 'transformateur',
    'auxiliaires': 'auxiliaires',
    'indisponibilite': 'indisponibilite',
}

#: Sens 1 bis : les étapes qui n'ont AUCUN poste saisi en face, chacune avec
#: la raison de son absence du catalogue. Une étape hors de ces deux tables
#: est orpheline, et la garde de CALX148 la nomme.
ETAPES_HORS_CATALOGUE = {
    'horizon': "Le masque lointain vient du profil d'horizon, pas d'une "
               'saisie de pourcentage.',
    'ombrage_proche': "L'ombrage proche vient de la matrice 12×24 du "
                      'constructeur.',
    'acces_module': "L'accès solaire est une lecture par module du même "
                    "moteur d'ombrage.",
    'ombrage_diffus': 'Le diffus vient du facteur de vue du ciel du pan.',
    'inter_rangees': "L'auto-ombrage se calcule sur la géométrie des "
                     'rangées.',
    'bifacial': 'Le bifacial est un GAIN : le catalogue ne décrit que des '
                'pertes.',
    'spectral': "L'effet spectral n'est pas modélisé : aucun forfait n'est "
                'appliqué à sa place.',
    'neige': 'Poste mensuel neuf, saisi par la société (CALX161).',
    'mismatch_ombrage': "La dispersion d'ombrage se calcule par chaîne à "
                        'partir des I-V, jamais en pourcentage saisi.',
    'diodes': 'Les diodes se calculent par sous-chaînes (fiche × bandes), '
              'jamais en pourcentage saisi.',
    'optimiseur': "Le rendement de l'optimiseur vient de sa fiche, pas "
                  "d'un pourcentage saisi.",
    'mppt': 'La fenêtre MPPT se vérifie sur les tensions, pas en pourcentage.',
    'ecretage': "L'écrêtage se lit sur la série horaire, pas en pourcentage.",
}

#: Sens 2 : les postes du CATALOGUE qui n'ont PAS d'étape dans la chaîne,
#: chacun avec la raison. Sans cette table, un poste saisi pourrait
#: disparaître silencieusement de la cascade.
POSTES_HORS_CHAINE = {
    'vieillissement': "Le vieillissement est PLURIANNUEL (CALX178) : la "
                      "chaîne est celle de l'année 1, et il ne se "
                      'soustrait pas deux fois.',
    'auxiliaires_nocturnes': "L'énergie soutirée la nuit (CAL139) n'est pas "
                             'un pourcentage de la production : elle '
                             's\'ajoute au bilan, elle ne la réduit pas.',
}


def _acces_module_disponible(contexte):
    """Le pan porte-t-il une lecture ``solarAccess`` que l'étape APPLIQUE ?

    ACAL137 — même règle que l'étape (``refus_de_methode``) : un accès à
    méthode texte, d'une autre période ou incluant l'horizon n'est pas
    appliqué, et n'écarte donc pas la matrice 12×24.
    """
    from apps.calepinage.services.etapes.acces_module import refus_de_methode

    acces = _acces_module(contexte)
    return bool(acces) and refus_de_methode(acces) is None


def _rangees_lues_par_acces_module(contexte):
    """``solarAccess`` dit-il couvrir l'ombre des rangées entre elles ?"""
    if not _acces_module_disponible(contexte):
        return False
    methode = _acces_module(contexte).get('method') or {}
    return isinstance(methode, dict) and methode.get('rangees') is True


def _horizon_deja_dans_la_meteo(contexte):
    """PVGIS a-t-il DÉJÀ retranché l'horizon de son modèle de terrain ?"""
    horizon = (contexte.get('meteo') or {}).get('horizon') or {}
    return horizon.get('origine') == 'dem_pvgis'


def _diodes_sans_donnees(contexte):
    """ACAL722 — la fiche ou les bandes manquent : l'étape est écartée."""
    from apps.calepinage.services.etapes.diodes import sans_donnees

    return sans_donnees(contexte)


def _aucun_optimiseur(contexte):
    """ACAL723 — aucun optimiseur déclaré : l'étape est écartée."""
    from apps.calepinage.services.etapes.optimiseur import optimiseur_declare

    return not optimiseur_declare(contexte)


def _acces_module(contexte):
    """ACAL137 — l'accès solaire du PAN simulé, lu là où l'atelier l'écrit
    (``zones[].geometry.solarAccess``) par LE lecteur de l'étape — jamais
    une clé racine du document, qui n'existe pas."""
    from apps.calepinage.services.etapes.acces_module import acces_du_pan

    return acces_du_pan(contexte) or {}


#: LES EXCLUSIVITÉS (D-CALX 16) : trois lectures d'un MÊME ombrage ne se
#: cumulent pas — ``ombrage_proche`` (matrice 12×24), ``acces_module``
#: (``solarAccess``) et ``inter_rangees`` viennent du même moteur d'ombrage
#: du constructeur, et les additionner compterait l'ombre deux ou trois fois.
#: ``{étape: (prédicat sur le contexte, motif publié)}`` — le motif part tel
#: quel dans ``motif_omission``, jamais un silence.
EXCLUSIVITES = {
    'ombrage_proche': (
        _acces_module_disponible,
        "Le document porte une lecture d'accès solaire module par module : "
        "c'est elle qui s'applique, et la matrice 12×24 du même moteur "
        "d'ombrage est écartée pour ne pas compter l'ombre deux fois."),
    'inter_rangees': (
        _rangees_lues_par_acces_module,
        "L'accès solaire par module déclare couvrir l'ombre des rangées "
        "entre elles : l'auto-ombrage inter-rangées est écarté pour ne pas "
        "la compter deux fois."),
    'diodes': (
        _diodes_sans_donnees,
        "Les diodes se calculent par sous-chaînes : il faut le nombre de "
        "sous-chaînes de la fiche du module et l'accès solaire par bande du "
        "document. L'un des deux manque : aucun forfait n'est appliqué à "
        'leur place.'),
    'optimiseur': (
        _aucun_optimiseur,
        "Aucun optimiseur n'est déclaré (ni produit pour le document, ni "
        'module marqué) : aucune perte de conversion à compter.'),
    'horizon': (
        _horizon_deja_dans_la_meteo,
        "L'horizon vient du modèle de terrain de PVGIS, qui l'a déjà "
        "retranché de l'irradiance rendue : le retrancher ici le compterait "
        'deux fois.'),
}

#: LES ÉTAPES TOUJOURS OMISES EN v1 (D-CALX 16). Elles FIGURENT dans la
#: cascade — une ligne absente se lirait « oubliée », une ligne à 0 % se
#: lirait « gratuite » —, avec leur motif et ``perte_pct`` à ``null``. Une
#: saisie société SOURCÉE du même nom les réveille (arbitrage CALX149).
TOUJOURS_OMISES = {
    'spectral': 'Effet spectral non modélisé : aucun modèle spectral n\'est '
                'disponible, et aucun forfait n\'est appliqué à sa place.',
}

#: ACAL463 — les étapes CALCULÉES quand une saisie existe, mais dont l'omission
#: ne compte PAS comme « perte non renseignée » (comportement conservé de la
#: neige, quand elle était toujours omise : un site sans neige n'a rien à
#: saisir, et un 0 % supposé se lirait comme un calcul).
OMISES_NON_COMPTEES = ('neige',)

#: L'ALBÉDO DE FACE AVANT, déclaré ici pour le bloc ``resultat['meteo']``
#: (contrat CALX143). PVGIS applique déjà un albédo dans le ``Gr(i)`` qu'il
#: rend, mais son API ne publie PAS la valeur employée : la publier serait
#: l'inventer. Elle reste donc ``null`` avec son motif, jusqu'à ce qu'une
#: citation de la méthodologie PVGIS soit committée.
ALBEDO_FACE_AVANT = {
    'valeur': None,
    'motif': "appliqué par PVGIS dans Gr(i), valeur non publiée par l'API",
}

#: Les douze champs d'une étape publiée. Les six premiers viennent de
#: l'étape, les six autres de l'ordonnanceur.
CLES_ETAPE_PUBLIEE = (
    'rang', 'etape', 'libelle', 'kwh_avant', 'kwh_apres', 'perte_kwh',
    'perte_pct', 'gain', 'source', 'entree', 'reference', 'motif_omission',
)

#: CALX153 — LES DEUX MODES MÉTÉO, et il n'y en a pas de troisième.
#: ``tmy`` = l'année météo TYPE (``ClientPvgis.tmy``) ; ``pluriannuel`` = la
#: fenêtre d'années réelles (``ClientPvgis.serie_irradiance``).
MODES_METEO = ('tmy', 'pluriannuel')

#: Les DEUX réglages société (CALX145) dont dépend le choix, nommés ICI sous
#: la forme que l'écran de réglages affiche : un refus qui dit
#: « mode_meteo » sans dire OÙ le saisir ne sert à rien.
CLE_REGLAGE_MODE_METEO = 'parametres.simulation.mode_meteo'
CLE_REGLAGE_FENETRE_ANNEES = 'parametres.simulation.fenetre_annees'

#: LE PLAFOND DE LA FENÊTRE PLURIANNUELLE — décision fondateur du 21/09/2026
#: consignée au plan : « fenêtre météo = toute la base disponible, plafond
#: 10 ans, écrit comme réglage avec sa source ». Ce n'est donc pas un chiffre
#: de confort : c'est la borne ARRÊTÉE, et la fenêtre elle-même reste SAISIE
#: par la société avec sa provenance (D-CALX 7). Au-delà, les années les plus
#: RÉCENTES sont gardées — les plus proches du climat d'aujourd'hui — et la
#: troncature est DITE.
PLAFOND_FENETRE_ANNEES = 10

#: CALX59/192 — les motifs horaires (ACAL711 : sortis vers motifs_horaires).
from .motifs_horaires import (  # noqa: E402
    MOTIF_BASE_HORAIRE_INCONNUE, MOTIF_FUSEAU_ABSENT,
    MOTIF_RESOLUTION_DIVERGENTE)

#: Les blocs du résultat qui CROISENT la série météo avec une courbe de
#: charge saisie en heure locale. Sans fuseau, ils sont OMIS en nommant le
#: champ — jamais décalés d'une heure en silence, ce qui déplacerait toute
#: l'autoconsommation d'un créneau.
BLOCS_HORAIRES_OMIS = ('autoconsommation', 'batterie', 'hors_reseau')

#: La clé sous laquelle l'ordonnanceur pose, DANS LE CONTEXTE, le verdict de
#: l'alignement horaire. ``services/simulation.py`` (CALX5) la lit pour savoir
#: s'il peut construire les blocs ci-dessus, et une étape horaire de charge la
#: lit pour s'omettre avec le même motif — une seule formulation partout.
CLE_CROISEMENT_HORAIRE = 'croisement_horaire'

#: Tolérance de COMPARAISON de flottants — un epsilon d'arithmétique, pas un
#: seuil métier : aucun chiffre publié n'en dépend.
_EPSILON = 1e-9

__all__ = ['ORDRE_ETAPES', 'LIBELLES', 'CLES_ETAPE_PUBLIEE',
           'POSTE_PAR_ETAPE', 'ETAPES_HORS_CATALOGUE', 'POSTES_HORS_CHAINE',
           'EXCLUSIVITES', 'TOUJOURS_OMISES', 'OMISES_NON_COMPTEES',
           'ALBEDO_FACE_AVANT',
           'CLE_METEO_PARTAGEE', 'CLE_FOURNISSEUR_METEO',
           'MODES_METEO', 'CLE_REGLAGE_MODE_METEO',
           'CLE_REGLAGE_FENETRE_ANNEES', 'PLAFOND_FENETRE_ANNEES',
           'MOTIF_TMY_HORIZONTAL', 'MeteoIndecise', 'decision_meteo',
           'CLES_METEO_PUBLIEES', 'SOUS_BLOCS_METEO',
           'MOTIF_FUSEAU_ABSENT', 'MOTIF_BASE_HORAIRE_INCONNUE',
           'BLOCS_HORAIRES_OMIS', 'CLE_CROISEMENT_HORAIRE',
           'CLE_SORTIES_PAR_PAN', 'DECIMALES_KWH', 'MOTIF_PAN_SANS_SERIE',
           'CLE_CHARGE', 'CLE_METEO_AU_PAS', 'PAS_METEO_ATTENDU_MINUTES',
           'MOTIF_RESOLUTION_DIVERGENTE', 'COLONNES_SERIE_PERSISTEE',
           'JOURS_MAX_SERIE_PERSISTEE', 'PAS_JOURNALIER_MINUTES',
           'MOTIF_SERIE_AGREGEE',
           'CLE_CLIENT_PVGIS',  # CALX58
           # ACAL53 — les phases de la chaîne et la cascade de la somme.
           'ETAPES_PAN', 'ETAPES_ONDULEUR', 'ETAPES_SITE', 'PHASES',
           'ETAPES_OMBRAGE', 'CLE_CASCADES_PAR_PAN', 'cascade_de_la_somme',
           'publier_resultat_de_chaine',
           # ACAL54 — l'année moyenne de la fenêtre météo.
           'PORTEE_ANNEE_MOYENNE', 'CLE_ANNEES_FENETRE',
           'MOTIF_RENDEMENT_INVRAISEMBLABLE', 'annees_de_la_fenetre',
           # ACAL49 — la complétude (D-ACAL-7).
           'SOCLE_PHYSIQUE', 'MENTION_BORNE_HAUTE', 'MOTIF_SOCLE_MANQUANT',
           'AVERTISSEMENT_BORNE_HAUTE', 'completude_de_la_chaine',
           # ACAL135 — préséance projet, forçage signé, statut par poste.
           'SOURCE_SAISIE_FORCEE', 'STATUT_APPLIQUE', 'STATUT_ECARTE',
           'STATUT_HORS_CHAINE', 'STATUT_NON_SOURCE', 'STATUT_NON_SIMULE',
           'statuts_des_postes',
           # ACAL128 — le PR sur l'irradiation incidente.
           'irradiation_kwh_m2',
           # ACAL142 — la série persistée après les blocs aval.
           'bloc_serie_horaire',
           # ACAL143 — la perte d'ombrage d'une cascade servie.
           'perte_ombrage_de_la_cascade',
           'ChaineInvalide', 'appliquer_chaine']


class ChaineInvalide(ValueError):
    """Une étape n'a pas tenu son contrat — et elle est NOMMÉE.

    ``etape`` porte le nom du poste fautif pour que le message pointe LE
    module à corriger, jamais un « simulation impossible » générique.
    """

    def __init__(self, message, *, etape=''):
        super().__init__(message)
        self.etape = etape


class MeteoIndecise(ValueError):
    """CALX153 — la simulation est REFUSÉE parce que la météo n'est pas choisie.

    ``champ`` porte le réglage à saisir, sous le nom que l'écran affiche, et
    ``motif`` la phrase française à montrer telle quelle SOUS ce champ (règle
    fondateur : jamais un « simulation impossible » générique).
    """

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ
        self.motif = message


def appliquer_chaine(serie, contexte=None, resultat=None, *, phase=None,
                     omettre=None):
    """Parcourt ``ORDRE_ETAPES`` et rend ``(serie, cascade)``.

    ACAL53 — ``phase`` (``'pan'`` | ``'onduleur'`` | ``'site'``) ne parcourt
    que les étapes de cette phase (:data:`PHASES`), chacune à son RANG global.
    La phase ``pan`` reçoit la série d'irradiance : elle seule la ré-indexe
    sur l'heure du site, et elle REFUSE (``ChaineInvalide``) un contexte sans
    ``meteo.heure`` — une chaîne de pan sans météo omettrait en silence IAM,
    horizon, inter-rangées et accès module. Les phases ``onduleur`` et
    ``site`` reçoivent une série DÉJÀ ré-indexée. ``omettre`` (``{étape:
    motif}``) omet une étape en publiant son motif (l'écrêtage sans table
    d'affectation). ``phase=None`` : toute la chaîne, inchangée.

    Args:
        serie: le document horaire de CALX142 — ``{points, pas_minutes,
            colonne_energie}``. Il n'est jamais modifié sur place.
        contexte: le dict décrit en tête de ``services/etapes/__init__.py``.
            ``None`` ou vide ⇒ aucune étape n'a d'entrée : toutes sont
            OMISES, motivées, et la série ressort telle quelle.
        resultat: le ``Calepinage.resultat`` en cours d'écriture. Fourni, la
            chaîne y PUBLIE les blocs qu'elle est seule à pouvoir sourcer —
            ``meteo`` (CALX154), ``production`` (CALX181) et ``serie_horaire``
            (CALX193) — et c'est le SEUL chemin d'écriture de ces clés.
            ``None`` ⇒ la chaîne se contente de rendre la cascade, exactement
            comme avant.

    Returns:
        ``(serie, cascade)`` — la série en sortie de la dernière étape
        appliquée, et le bloc ``resultat['cascade']`` du contrat CALX141.

    Raises:
        ChaineInvalide: une étape a modifié la série tout en se déclarant
            omise, a gagné de l'énergie sans le déclarer, s'est appliquée
            sans nommer sa source, ou n'a pas rendu ``(serie, etape)``.
        MeteoIndecise: ``resultat`` est fourni et le mode météo n'est pas
            saisi (CALX153) — la publication est refusée en nommant la clé.
    """
    contexte = contexte if isinstance(contexte, dict) else {}
    if phase is not None and phase not in PHASES:
        raise ChaineInvalide(f'Phase de chaîne inconnue : « {phase} ».',
                             etape=str(phase))
    etapes = PHASES[phase] if phase is not None else ORDRE_ETAPES
    omettre = omettre if isinstance(omettre, dict) else {}
    if phase in (None, 'pan'):
        if phase == 'pan' and 'heure' not in (contexte.get('meteo') or {}):
            raise ChaineInvalide(
                'Chaîne de pan sans « meteo.heure » : la météo doit être '
                'posée AVANT les chaînes par pan, sinon IAM, horizon, '
                'inter-rangées et accès module s\'omettent en silence.',
                etape='meteo')
        _refuser_irradiance_horizontale(serie)
        _installer_meteo_partagee(contexte)
        serie = _reindexer_sur_l_heure_du_site(serie, contexte)
        # ACAL128 — l'irradiation INCIDENTE, capturée UNE fois AVANT la
        # première étape : les étapes optiques (horizon, ombrage, accès
        # module, IAM, salissure) réécrivent ``gi_w_m2``, et un PR divisé par
        # l'irradiation de la série FINALE vaudrait 1,0 quoi qu'il arrive.
        irradiation_incidente = irradiation_kwh_m2(serie)
        # ACAL451 — la même lecture, mois par mois (publiée par la production).
        contexte[_irr.CLE_IRRADIATION_MENSUELLE] = _irr.par_mois(serie)
    else:
        _installer_meteo_partagee(contexte)
        irradiation_incidente = None
    courante = serie
    premiere = _arrondi(_etapes.energie_kwh(courante))
    dernier_connu = premiere
    publiees = []
    appliquees = 0

    for nom in etapes:
        rang = ORDRE_ETAPES.index(nom) + 1
        kwh_avant = dernier_connu
        if nom in omettre:
            rendue, etape = courante, _etapes.etape_omise(_libelle(nom),
                                                          omettre[nom])
        else:
            rendue, etape = _executer(nom, courante, contexte)

        if etape['motif_omission']:
            apres = _arrondi(_etapes.energie_kwh(rendue))
            if not _memes_energies(apres, kwh_avant):
                raise ChaineInvalide(
                    f'L\'étape « {nom} » se déclare OMISE mais a modifié la '
                    f'série ({kwh_avant} kWh → {apres} kWh). Une étape omise '
                    'laisse la série INCHANGÉE.', etape=nom)
            etape.update(rang=rang, etape=nom, kwh_avant=kwh_avant,
                         kwh_apres=None, perte_kwh=None, perte_pct=None)
            publiees.append(etape)
            continue

        courante = rendue
        kwh_apres = _arrondi(_etapes.energie_kwh(courante))
        perte_kwh, perte_pct = _perte(nom, etape, kwh_avant, kwh_apres)
        etape.update(rang=rang, etape=nom, kwh_avant=kwh_avant,
                     kwh_apres=kwh_apres, perte_kwh=perte_kwh,
                     perte_pct=perte_pct)
        publiees.append(etape)
        appliquees += 1
        if kwh_apres is not None:
            dernier_connu = kwh_apres

    cascade = {
        'etapes': publiees,
        'ordre': [etape['etape'] for etape in publiees],
        'total_pct': _total_pct(premiere, dernier_connu, appliquees),
        'postes_non_sources': _postes_non_sources(contexte),
        'hash_entree': contexte.get('hash_entree'),
        # ACAL49 — les étapes OMISES de cette chaîne, dans l'ordre.
        'etapes_omises': [etape['etape'] for etape in publiees
                          if etape['motif_omission']],
        # ACAL128 — Σ G(i) × Δt de la série d'ENTRÉE (kWh/m², fenêtre
        # entière, comme les kWh de la cascade) ; ``None`` pour les phases
        # onduleur et site, qui ne reçoivent plus d'irradiance.
        'irradiation_incidente_kwh_m2': irradiation_incidente,
    }
    if isinstance(resultat, dict):
        _publier(resultat, courante, contexte, cascade)
    return courante, cascade


# ── CALX154 — le bloc ``resultat['meteo']`` ─────────────────────────────

#: Les clés du bloc ``meteo`` du contrat CALX143
#: (``contract_samples/calepinage_meteo.json``), dans son ordre. ``station``
#: en est ABSENTE : elle est CONDITIONNELLE — ``seriescalc`` ne nomme aucune
#: station (il sert une maille de modèle, pas un poste de mesure), et la
#: remplir du nom de la ville la plus proche fabriquerait une mesure qui
#: n'existe pas.
CLES_METEO_PUBLIEES = (
    'service', 'base_rayonnement', 'base_meteo', 'mode', 'fenetre_annees',
    'annees', 'point', 'horizon', 'url', 'obtenue_le', 'depuis_cache',
    'convention_azimut', 'heure', 'albedo_face_avant',
    # ACAL146 — le fichier météo déposé quand il est la source (``null`` :
    # PVGIS) ; la simulation le publie sous la forme {nom, fournisseur}.
    'fichier',
)

#: Les sous-blocs du bloc météo et leurs clés — un sous-bloc partiel se
#: complète à ``null``, jamais d'une valeur plausible.
SOUS_BLOCS_METEO = {
    'point': ('lat', 'lon', 'altitude_m'),
    'horizon': ('origine', 'hauteur_max_deg', 'base_horizon'),
    # ``motif`` (CALX59) est vide quand la ré-indexation a eu lieu, et porte
    # sinon la raison — un décalage non appliqué se DIT.
    'heure': ('base', 'fuseau_site', 'decalage_minutes', 'motif',
              # ACAL129 — d'où vient le fuseau : ``imagerie`` |
              # ``profil_societe`` | ``None``.
              'provenance_fuseau'),
}


def _publier(resultat, serie, contexte, cascade):
    """Écrit dans ``resultat`` les blocs que la chaîne est seule à sourcer."""
    decision = decision_meteo(contexte)
    resultat['meteo'] = _bloc_meteo_publie(contexte, decision)
    _publier_la_resolution(resultat, serie, contexte)
    # CALX58 — TOF/TSRF : une seule mesure par pan, lue DEUX fois (les
    # colonnes de ``production.par_pan`` et le bloc ``ombrage``), jamais
    # calculée deux fois.
    orientations = _orientations_par_pan(serie, contexte)
    resultat['production'] = _bloc_production(
        resultat, serie, contexte, cascade, decision, orientations)
    resultat['ombrage'] = _bloc_ombrage(contexte, orientations, cascade)
    resultat['serie_horaire'] = _bloc_serie_horaire(serie)
    # ACAL135 — un poste saisi HORS CHAÎNE (vieillissement…) n'agit pas sur
    # l'année 1 : il est publié comme tel, et DIT.
    for saisi in contexte.get('postes_saisis') or ():
        poste = (saisi or {}).get('poste') if isinstance(saisi, dict) else None
        if poste in POSTES_HORS_CHAINE:
            _ajouter_avertissement(resultat, AVERTISSEMENT_HORS_CHAINE.format(
                poste=poste, raison=POSTES_HORS_CHAINE[poste]))


def statuts_des_postes(postes, cascade=None):
    """ACAL135 — le STATUT de chaque poste saisi, lu sur la DERNIÈRE cascade
    fraîche (``None`` ⇒ ``non_simule`` + la règle statique).

    Rend ``{poste: {statut, etape, raison}}`` : ``applique`` (entré dans la
    chaîne, forçage signé compris), ``ecarte_par_etape`` (une étape calculée
    le remplace — ``etape`` la nomme), ``hors_chaine`` (n'agit pas sur la
    production de l'année 1), ``non_source`` (sans source, refusé),
    ``non_simule``.
    """
    etapes = {etape.get('etape'): etape
              for etape in ((cascade or {}).get('etapes') or ())
              if isinstance(etape, dict)}
    etape_du_poste = {poste: nom for nom, poste in POSTE_PAR_ETAPE.items()}
    statuts = {}
    for saisi in postes or ():
        poste = (saisi or {}).get('poste')
        nom = etape_du_poste.get(poste)
        if poste in POSTES_HORS_CHAINE:
            statuts[poste] = {'statut': STATUT_HORS_CHAINE, 'etape': None,
                              'raison': POSTES_HORS_CHAINE[poste]}
            continue
        if not str((saisi or {}).get('source') or '').strip():
            statuts[poste] = {
                'statut': STATUT_NON_SOURCE, 'etape': nom,
                'raison': 'Aucune source : le poste n’entre pas dans la '
                          'chaîne.'}
            continue
        etape = etapes.get(nom) if nom else None
        if cascade is None or etape is None:
            statuts[poste] = {'statut': STATUT_NON_SIMULE, 'etape': nom,
                              'raison': RAISON_NON_SIMULE}
            continue
        entree = etape.get('entree')
        ecartee = (entree.get('saisie_ecartee')
                   if isinstance(entree, dict) else None)
        if ecartee:
            statuts[poste] = {'statut': STATUT_ECARTE, 'etape': nom,
                              'raison': ecartee.get('motif') or ''}
        elif etape.get('motif_omission'):
            statuts[poste] = {'statut': STATUT_NON_SIMULE, 'etape': nom,
                              'raison': etape['motif_omission']}
        else:
            statuts[poste] = {'statut': STATUT_APPLIQUE, 'etape': nom,
                              'raison': ''}
    return statuts


def publier_resultat_de_chaine(resultat, serie, contexte, cascade):
    """ACAL53 — publie ``meteo``, ``production``, ``ombrage`` et
    ``serie_horaire`` d'une chaîne PASSÉE PAR PHASES (plusieurs pans).

    ``serie`` est la série de SORTIE du site, ``cascade`` la cascade de la
    SOMME (:func:`cascade_de_la_somme`), ``contexte`` porte les séries de
    sortie par pan (:data:`CLE_SORTIES_PAR_PAN`) et leurs cascades de phase
    PAN (:data:`CLE_CASCADES_PAR_PAN`). Le même chemin d'écriture que
    ``appliquer_chaine(..., resultat)`` : rien n'est recodé.
    """
    _publier(resultat, serie, contexte, cascade)


def cascade_de_la_somme(cascades_pan, cascade_onduleur, cascade_site,
                        contexte=None):
    """ACAL53 — LA cascade d'un toit à plusieurs pans : celle de la SOMME.

    Phase PAN : les kWh de chaque étape sont SOMMÉS sur les pans (une étape
    omise sur un pan y laisse passer son énergie inchangée) ; une étape est
    « appliquée » dès qu'elle l'est sur un pan, et omise (avec le motif du
    premier pan) quand elle l'est partout. Phases ONDULEUR et SITE : leur
    cascade unique, puisqu'elles voient déjà la somme. ``total_pct`` est
    recalculé de la première énergie de la somme à la dernière — jamais une
    moyenne de pourcentages.
    """
    contexte = contexte if isinstance(contexte, dict) else {}
    cascades_pan = [c for c in (cascades_pan or ()) if isinstance(c, dict)]
    plans = _plans_des_cascades(contexte, len(cascades_pan))
    publiees = []
    appliquees = 0
    for nom in ETAPES_PAN:
        paires = [(_etape_nommee(c, nom), plan)
                  for c, plan in zip(cascades_pan, plans)]
        paires = [(ligne, plan) for ligne, plan in paires if ligne is not None]
        if not paires:
            continue
        somme = _etape_sommee(nom, [ligne for ligne, _ in paires])
        _dire_la_couverture(somme, paires)
        publiees.append(somme)
        if not somme['motif_omission']:
            appliquees += 1
    for cascade in (cascade_onduleur, cascade_site):
        for etape in ((cascade or {}).get('etapes') or ()):
            publiees.append(dict(etape))
            if not etape.get('motif_omission'):
                appliquees += 1
    premiere = publiees[0]['kwh_avant'] if publiees else None
    derniere = premiere
    for etape in publiees:
        if not etape.get('motif_omission') and etape.get('kwh_apres') \
                is not None:
            derniere = etape['kwh_apres']
    postes = []
    for cascade in list(cascades_pan) + [cascade_onduleur or {},
                                         cascade_site or {}]:
        for poste in cascade.get('postes_non_sources') or ():
            if poste not in postes:
                postes.append(poste)
    # ACAL49 — les omissions de TOUTES les chaînes : une étape omise sur un
    # seul pan compte (elle est « appliquée » dans la somme, mais le pan
    # qui l'a omise publie une borne haute).
    omises = set()
    for cascade in list(cascades_pan) + [cascade_onduleur or {},
                                         cascade_site or {}]:
        omises.update(etape.get('etape') for etape in
                      (cascade.get('etapes') or ())
                      if etape.get('motif_omission'))
    omises.update(etape['etape'] for etape in publiees
                  if etape.get('motif_omission'))
    return {
        'etapes': publiees,
        'ordre': [etape['etape'] for etape in publiees],
        'total_pct': _total_pct(premiere, derniere, appliquees),
        'postes_non_sources': postes,
        'hash_entree': contexte.get('hash_entree'),
        'etapes_omises': [nom for nom in ORDRE_ETAPES if nom in omises],
        # ACAL128 — l'irradiation incidente du SITE, pondérée par le kWc de
        # chaque pan (posée par ``simulation._chaine_par_phases``).
        'irradiation_incidente_kwh_m2': None,
    }


#: R69 — où se complète l'étape « thermique » quand un pan l'omet (les mots
#: de l'écran des réglages, ``reglages/profilDepart.js``).
OU_COMPLETER = {
    'thermique': (
        'À compléter dans les réglages de simulation de la société '
        '(« Échauffement selon la pose »), ou sur la fiche du panneau '
        '(coefficient Uc ou NOCT).'),
}


def _plans_des_cascades(contexte, nombre):
    """R69 — le plan de chaque cascade de pan, dans l'ordre.

    ``simulation._chaine_par_phases`` passe les cascades de ``plans_equipes``
    (les plans du contexte qui portent des modules et un kWc) : le même
    filtre ici. Sans correspondance exacte, aucun plan n'est deviné."""
    plans = [plan for plan in (contexte.get('plans') or ())
             if isinstance(plan, dict) and plan.get('modules')
             and (plan.get('kwc') or 0) > 0]
    return plans if len(plans) == nombre else [None] * nombre


def _modules(nombre):
    return f'{nombre} module' + ('s' if nombre > 1 else '')


def _dire_la_couverture(somme, paires):
    """R69 — une étape APPLIQUÉE sur certains pans seulement le DIT.

    Sa perte n'est comptée que sur les pans qui l'appliquent : le reste passe
    sans elle (borne haute). ``entree.couverture`` porte les modules comptés,
    les pans omis avec leur motif, et la phrase que l'écran affiche sous la
    ligne. Une étape appliquée partout (un toit seul) ne change pas."""
    if somme.get('motif_omission'):
        return
    omises = [(ligne, plan) for ligne, plan in paires
              if ligne.get('motif_omission')]
    if not omises:
        return
    from .rapport.champs_lisibles import motif_lisible

    connus = all(plan is not None for _, plan in paires)
    total = sum(int(plan.get('modules') or 0) for _, plan in paires) \
        if connus else None
    comptes = (total - sum(int(plan.get('modules') or 0)
                           for _, plan in omises) if connus else None)
    pans_omis = []
    for ligne, plan in omises:
        pans_omis.append({
            'pan': str((plan or {}).get('pan') or '') or None,
            'modules': int(plan.get('modules') or 0) if plan else None,
            'motif': motif_lisible(ligne.get('motif_omission')),
        })
    if connus:
        debut = (f'Comptée sur {_modules(comptes)} sur {total} seulement ; '
                 'non comptée sur ' + ', '.join(
                     f'« {pan["pan"]} » ({_modules(pan["modules"])})'
                     if pan['pan'] else _modules(pan['modules'])
                     for pan in pans_omis))
    else:
        comptes_pans = len(paires) - len(omises)
        debut = (f'Comptée sur {comptes_pans} pan'
                 f'{"s" if comptes_pans > 1 else ""} sur {len(paires)} '
                 'seulement')
    motifs = []
    for pan in pans_omis:
        if pan['motif'] and pan['motif'] not in motifs:
            motifs.append(pan['motif'])
    texte = debut + (' : ' + ' '.join(motifs) if motifs else '.')
    suite = OU_COMPLETER.get(somme.get('etape'))
    if suite:
        texte = f'{texte.rstrip()} {suite}'
    entree = somme.get('entree')
    somme['entree'] = dict(entree) if isinstance(entree, dict) else {}
    somme['entree']['couverture'] = {
        'modules_comptes': comptes,
        'modules_total': total,
        'pans_omis': pans_omis,
        'texte': texte,
    }


def _etape_nommee(cascade, nom):
    for etape in cascade.get('etapes') or ():
        if etape.get('etape') == nom:
            return etape
    return None


def _etape_sommee(nom, lignes):
    """Une étape de phase PAN, ses énergies sommées sur les pans."""
    appliquees = [ligne for ligne in lignes if not ligne['motif_omission']]
    modele = dict(appliquees[0] if appliquees else lignes[0])
    avant = None
    apres = None
    for ligne in lignes:
        avant = _ajouter(avant, ligne.get('kwh_avant'))
        # Omise sur ce pan : son énergie traverse l'étape inchangée.
        sortie = (ligne.get('kwh_avant') if ligne['motif_omission']
                  else ligne.get('kwh_apres'))
        apres = _ajouter(apres, sortie)
    avant = _arrondi(avant)
    if not appliquees:
        modele.update(kwh_avant=avant, kwh_apres=None, perte_kwh=None,
                      perte_pct=None)
        return modele
    apres = _arrondi(apres)
    perte_kwh, perte_pct = _perte(nom, modele, avant, apres)
    modele.update(kwh_avant=avant, kwh_apres=apres, perte_kwh=perte_kwh,
                  perte_pct=perte_pct, motif_omission='')
    if nom == 'mismatch_ombrage' and len(appliquees) > 1:
        # ACAL711 — les chaînes de TOUS les pans, jamais le seul premier.
        from .etapes.mismatch_ombrage import fusionner_entrees
        modele['entree'] = fusionner_entrees(appliquees)
    return modele


def _cascade_du_pan(cascade):
    """ACAL53 — la cascade de la phase PAN, extraite d'une cascade complète.

    ``{etapes, total_pct}`` : les étapes ``horizon … ohmique_dc`` et la perte
    cumulée de la première énergie à la dernière appliquée.
    """
    etapes = [dict(etape) for etape in ((cascade or {}).get('etapes') or ())
              if etape.get('etape') in ETAPES_PAN]
    premiere = etapes[0].get('kwh_avant') if etapes else None
    derniere = premiere
    appliquees = 0
    for etape in etapes:
        if not etape.get('motif_omission'):
            appliquees += 1
            if etape.get('kwh_apres') is not None:
                derniere = etape['kwh_apres']
    return {'etapes': etapes,
            'total_pct': _total_pct(premiere, derniere, appliquees),
            'etapes_omises': [etape['etape'] for etape in etapes
                              if etape.get('motif_omission')]}


def perte_ombrage_de_la_cascade(cascade):
    """ACAL143 — la perte d'OMBRAGE (%) d'une cascade publiée (phase PAN :
    horizon, ombrage proche, accès module, inter-rangées), ou ``None``.
    Sur la cascade de la SOMME (plusieurs pans), c'est la perte du site."""
    return _perte_ombrage_pct(_cascade_du_pan(cascade))


def _perte_ombrage_pct(cascade):
    """ACAL53 — la perte d'OMBRAGE d'un pan, en % de l'énergie qui l'atteint.

    Somme des pertes des étapes :data:`ETAPES_OMBRAGE` APPLIQUÉES, rapportée
    à l'énergie d'entrée de la cascade du pan. ``None`` quand aucune n'est
    appliquée (une ombre non mesurée n'est pas une ombre nulle).
    """
    etapes = (cascade or {}).get('etapes') or []
    if not etapes:
        return None
    entree = _flottant(etapes[0].get('kwh_avant'))
    pertes = [_flottant(etape.get('perte_kwh')) for etape in etapes
              if etape.get('etape') in ETAPES_OMBRAGE
              and not etape.get('motif_omission')]
    pertes = [perte for perte in pertes if perte is not None]
    if not pertes or not entree:
        return None
    return round(sum(pertes) / entree * 100.0, 3)


def _bloc_meteo_publie(contexte, decision):
    """``resultat['meteo']`` au format CALX143 — rien d'inventé, rien de plausible.

    La provenance météo EXISTE déjà, mais en morceaux : le client publie ce
    que la réponse PVGIS porte (``pvgis_serie._bloc_meteo``), l'ordonnanceur
    y ajoute ce que lui seul connaît — le MODE choisi par la société
    (CALX153), l'albédo de face avant, et le compteur d'appels réels
    (CALX155). PVsyst imprime de la même façon les paramètres de la source
    météo employée
    (https://www.pvsyst.com/help/project-design/results/index.html).

    Une clé que la réponse ne porte pas vaut ``null`` : c'est la forme du
    contrat, et ``null`` s'y lit « non publié ». Une altitude absente reste
    donc nulle — jamais 0, qui se lirait « site au niveau de la mer, mesuré ».
    """
    lu = contexte.get('meteo') if isinstance(contexte.get('meteo'), dict) else {}
    bloc = {}
    for cle in CLES_METEO_PUBLIEES:
        if cle in SOUS_BLOCS_METEO:
            continue
        bloc[cle] = lu.get(cle)
    for nom, champs in SOUS_BLOCS_METEO.items():
        source = lu.get(nom) if isinstance(lu.get(nom), dict) else {}
        bloc[nom] = {champ: source.get(champ) for champ in champs}
    bloc['annees'] = list(lu.get('annees') or [])
    bloc['heure']['decalage_minutes'] = list(
        bloc['heure'].get('decalage_minutes') or [])

    # Ce que l'ordonnanceur seul connaît.
    bloc['mode'] = decision['mode']
    if decision['mode'] == 'tmy':
        # Une année météo TYPE n'est l'observation d'aucune année réelle
        # (CALX153) : la liste reste vide et la fenêtre est celle que PVGIS
        # déclare avoir assemblée, jamais une fenêtre de simulation.
        bloc['annees'] = []
    bloc['albedo_face_avant'] = _albedo_face_avant(contexte)
    bloc['appels_pvgis'] = int(lu.get('appels_pvgis') or 0)

    # La clé CONDITIONNELLE : présente seulement si la réponse la porte.
    if 'station' in lu:
        bloc['station'] = lu['station']
    return bloc


def _albedo_face_avant(contexte):
    """L'albédo saisi et sourcé, sinon ``null`` avec le motif de CALX148."""
    saisi = _etapes.reglage(contexte, 'albedo_mensuel')
    if saisi is None:
        return dict(ALBEDO_FACE_AVANT)
    return {'valeur': saisi.get('valeur'),
            'motif': f'saisi par la société (source : {saisi.get("source")})'}


# ── CALX193 — la série horaire que l'export attend depuis toujours ──────

#: Les colonnes du contrat CALX142
#: (``contract_samples/calepinage_serie_horaire.json``), dans SON ordre. Les
#: sept premières sont celles que ``services/export_csv.py`` lit depuis
#: CAL144 : elles ne bougent ni de nom, ni d'unité, ni de nature. Les treize
#: suivantes s'AJOUTENT à côté.
COLONNES_SERIE_PERSISTEE = (
    'annee', 'mois', 'jour', 'heure', 'p_w', 'gi_w_m2', 't2m_c',
    'gb_i_w_m2', 'gd_i_w_m2', 'gr_i_w_m2', 'ws10m', 'h_sun_deg', 't_cell_c',
    'p_dc_kw', 'p_ac_kw', 'ecretage_kw', 'charge_kwh', 'batterie_soc_pct',
    'reseau_import_kwh', 'reseau_export_kwh',
)

#: Les colonnes d'INDEX : elles n'ont pas de moyenne, elles situent le point.
_COLONNES_INDEX = ('annee', 'mois', 'jour', 'heure')

#: Les colonnes qui portent un FLUX (une puissance, une irradiance) : leur
#: agrégat journalier est la MOYENNE sur les pas d'une journée ENTIÈRE, si
#: bien que « valeur × durée du pas » rend exactement l'énergie du jour —
#: c'est la lecture de ``etapes.energie_kwh``. Une journée incomplète rend
#: donc une moyenne plus basse : elle a réellement produit moins.
_COLONNES_FLUX = ('p_w', 'gi_w_m2', 'gb_i_w_m2', 'gd_i_w_m2', 'gr_i_w_m2',
                  'p_dc_kw', 'p_ac_kw', 'ecretage_kw')

#: Les colonnes qui portent une ÉNERGIE déjà intégrée sur le pas : leur
#: agrégat journalier est la SOMME du jour.
_COLONNES_ENERGIE_DU_PAS = ('charge_kwh', 'reseau_import_kwh',
                            'reseau_export_kwh')

#: La BORNE de volume, en JOURS : ``Calepinage.resultat`` est un champ JSON en
#: base, et une fenêtre pluriannuelle au pas horaire y pèserait plusieurs
#: mégaoctets par calepinage. La borne est celle du CALENDRIER, pas un chiffre
#: choisi : au plus une année au pas déclaré — 366 jours, donc 8 784 points au
#: pas horaire et 35 136 au pas du quart d'heure (contrat CALX142).
JOURS_MAX_SERIE_PERSISTEE = 366

#: Le pas d'une série ramenée au JOUR quand la borne est dépassée.
PAS_JOURNALIER_MINUTES = 24 * 60

MOTIF_SERIE_AGREGEE = (
    'La série calculée porte {points} points au pas de {pas} min, au-delà de '
    'la borne de {plafond} points ({jours} jours) que le résultat persiste. '
    'Elle est publiée agrégée au jour plutôt que coupée au milieu de '
    "l'année : les puissances et irradiances en moyenne sur les pas du jour, "
    'les énergies par pas (charge, import et export réseau) en somme, les '
    "grandeurs d'état (températures, vent, hauteur du soleil, état de "
    'charge) en moyenne sur les points présents, si bien que l\'énergie du '
    'jour est conservée. Le détail horaire se recalcule, il ne se devine pas.')


def bloc_serie_horaire(serie):
    """ACAL142 — le bloc ``resultat['serie_horaire']`` d'une série (borne de
    volume comprise) : la simulation le pose APRÈS batterie /
    autoconsommation / hors réseau."""
    return _bloc_serie_horaire(serie)


def _bloc_serie_horaire(serie):
    """``resultat['serie_horaire']`` au format CALX142 — un seul écrivain.

    ``views/export_csv.py:59-62`` lit cette clé depuis CAL144 et le service
    derrière refuse proprement quand elle est vide — mais AUCUN code du dépôt
    ne l'écrivait, si bien que l'export « horaire » était structurellement
    vide. PVsyst exporte la série au pas de simulation, ce qui permet à un
    tiers de refaire le calcul
    (https://www.pvsyst.com/help/project-design/simulation/create-a-csv-file-of-hourly-daily-values.html).

    Toutes les colonnes du contrat sont présentes sur CHAQUE point ; celles
    que la chaîne n'a pas produites valent ``null`` — un ``0`` se lirait
    « mesuré à zéro ». ``colonnes`` énumère celles qui portent vraiment
    quelque chose, pour qu'un écran n'affiche pas vingt colonnes dont seize
    sont nulles.
    """
    points = list((serie or {}).get('points') or [])
    pas = _pas_mesure(serie) or _etapes.PAS_MINUTES_PVGIS
    plafond = _plafond_points(pas)
    tronquee = len(points) > plafond
    motif = ''
    if tronquee:
        motif = MOTIF_SERIE_AGREGEE.format(
            points=len(points), pas=pas, plafond=plafond,
            jours=JOURS_MAX_SERIE_PERSISTEE)
        points = _agreger_au_jour(points, pas)
        pas = PAS_JOURNALIER_MINUTES
    publies = [_point_publie(point) for point in points]
    return {
        'pas_minutes': pas,
        'tronquee': tronquee,
        'colonnes': _colonnes_servies(publies),
        'points': publies,
        'plafond_points': plafond,
        'motif_troncature': motif,
    }


def _plafond_points(pas_minutes):
    """La borne, DÉRIVÉE du calendrier : 366 jours au pas déclaré."""
    return int(JOURS_MAX_SERIE_PERSISTEE * PAS_JOURNALIER_MINUTES
               / float(pas_minutes))


def _agreger_au_jour(points, pas_minutes):
    """Un point par JOUR, en gardant l'énergie EXACTE de la journée.

    Trois familles de colonnes, et il en faut trois : un flux (puissance,
    irradiance) se moyenne sur les pas d'une journée entière — « valeur ×
    durée du pas » rend alors l'énergie du jour, la lecture de
    ``etapes.energie_kwh`` ; une énergie déjà intégrée sur le pas se SOMME ;
    une grandeur d'état (température, vent, hauteur du soleil) se moyenne sur
    les points RÉELLEMENT présents, sinon une journée incomplète rendrait une
    température divisée par vingt-quatre.
    """
    pas_par_jour = max(1.0, PAS_JOURNALIER_MINUTES / float(pas_minutes))
    jours = {}
    ordre = []
    for point in points:
        if not isinstance(point, dict):
            continue
        cle = (point.get('annee'), point.get('mois'), point.get('jour'))
        if cle not in jours:
            jours[cle] = []
            ordre.append(cle)
        jours[cle].append(point)
    agreges = []
    for cle in ordre:
        du_jour = jours[cle]
        agrege = {'annee': cle[0], 'mois': cle[1], 'jour': cle[2],
                  'heure': None}
        for colonne in COLONNES_SERIE_PERSISTEE:
            if colonne in _COLONNES_INDEX:
                continue
            valeurs = [_flottant(point.get(colonne)) for point in du_jour]
            valeurs = [valeur for valeur in valeurs if valeur is not None]
            if not valeurs:
                agrege[colonne] = None
            elif colonne in _COLONNES_FLUX:
                agrege[colonne] = sum(valeurs) / pas_par_jour
            elif colonne in _COLONNES_ENERGIE_DU_PAS:
                agrege[colonne] = sum(valeurs)
            else:
                agrege[colonne] = sum(valeurs) / len(valeurs)
        agreges.append(agrege)
    return agreges


def _point_publie(point):
    """Les vingt colonnes du contrat, toujours présentes, ``null`` sinon."""
    source = point if isinstance(point, dict) else {}
    publie = {colonne: source.get(colonne)
              for colonne in COLONNES_SERIE_PERSISTEE}
    # Le contrat FIGE le rapport entre les deux colonnes de puissance AC :
    # ``p_w`` est la colonne HISTORIQUE en watts, ``p_ac_kw`` la même en kW.
    ac = _flottant(publie.get('p_ac_kw'))
    if ac is not None:
        publie['p_w'] = ac * 1000.0
    return publie


def _colonnes_servies(points):
    """Les colonnes qui portent vraiment une valeur, dans l'ordre du contrat."""
    if not points:
        return []
    return [colonne for colonne in COLONNES_SERIE_PERSISTEE
            if any(point.get(colonne) is not None for point in points)]


# ── CALX192 — la vérité sur la résolution : PVGIS est HORAIRE ───────────

CLE_CHARGE = _resolution.CLE_CHARGE  # ACAL722 — défini avec ses lecteurs

#: La clé sous laquelle l'ordonnanceur INSTALLE l'accès à la météo au pas
#: demandé. ``contexte['meteo_au_pas'](15)`` rend la série météo maintenue en
#: ESCALIER : le MÊME point répété pour les quatre quarts d'heure. C'est ce
#: que ``services/batterie.py`` consommera pour un dispatch au quart d'heure
#: sans qu'aucune irradiance ne soit lissée entre deux heures.
CLE_METEO_AU_PAS = 'meteo_au_pas'

#: Le pas de la météo PVGIS, mesuré sur les horodatages, jamais supposé.
#: ``services/pvgis_serie.py`` lit une ligne par heure et ``production.py``
#: compte « 1 point = 1 heure ⇒ W = Wh ».
PAS_METEO_ATTENDU_MINUTES = 60


def _publier_la_resolution(resultat, serie, contexte):
    """Publie les DEUX pas — météo et charge — et dit qu'ils ne se mélangent pas.

    HelioScope assume une simulation horaire sur 8 760 pas, ce qui lui
    interdit de modéliser un dépassement de puissance onduleur de moins d'une
    heure
    (https://help-center.helioscope.com/hc/en-us/articles/8536640508307-Inverter-Focus-Nominal-and-Apparent-Power) ;
    PVsyst n'autorise un pas infra-horaire que si les données météo le
    permettent
    (https://www.pvsyst.com/help/project-design/simulation/index.html).
    Les nôtres ne le permettent pas : PVGIS sert une ligne par heure. Une
    courbe de charge au quart d'heure garde donc SON pas, et la météo y est
    maintenue en ESCALIER — la même valeur pour les quatre quarts d'une même
    heure — plutôt que lissée entre deux heures, ce qui fabriquerait une
    irradiance que personne n'a mesurée.
    """
    meteo = resultat['meteo']
    mesure = _pas_mesure(serie)
    meteo['pas_minutes'] = mesure
    meteo['resolution_minutes'] = _resolution.resolution_reglee(contexte)
    meteo['pas_charge_minutes'] = _resolution.pas_de_la_charge(contexte)
    meteo['interpolation'] = False
    meteo['note_resolution'] = _resolution.note_de_resolution(
        mesure, meteo['pas_charge_minutes'], meteo.get('service'))
    _ajouter_avertissement(resultat, meteo['note_resolution'])
    if (meteo['resolution_minutes'] is not None and mesure is not None
            and meteo['resolution_minutes'] != mesure):
        _ajouter_avertissement(resultat, MOTIF_RESOLUTION_DIVERGENTE.format(
            reglage=meteo['resolution_minutes'], mesure=mesure))
    _installer_meteo_au_pas(contexte, serie, mesure)


def _pas_mesure(serie):
    """Le pas RÉELLEMENT servi, mesuré sur les horodatages de la série.

    Mesuré, jamais supposé : une série dont le pas est déclaré sans l'avoir
    lu ment dès que la source change. À défaut d'horodatages comparables, le
    pas DÉCLARÉ par la série ; à défaut encore, ``None``.
    """
    precedent = None
    ecarts = {}
    for point in (serie or {}).get('points') or []:
        courant = _decalage.moment_du_point(point)
        if courant is None:
            continue
        if precedent is not None:
            minutes = round((courant - precedent).total_seconds() / 60.0)
            if minutes > 0:
                ecarts[minutes] = ecarts.get(minutes, 0) + 1
        precedent = courant
    if ecarts:
        return max(ecarts.items(), key=lambda paire: paire[1])[0]
    declare = (serie or {}).get('pas_minutes')
    return int(declare) if declare else None


def _installer_meteo_au_pas(contexte, serie, mesure):
    """Pose ``contexte['meteo_au_pas'](pas)`` — l'escalier, jamais un lissage."""
    points = (serie or {}).get('points') or []

    def meteo_au_pas(pas_minutes):
        cible = _flottant(pas_minutes)
        cible = int(cible) if cible else None
        if (cible is None or mesure is None or cible >= mesure
                or mesure % cible):
            return {'pas_minutes': mesure, 'points': list(points),
                    'escalier': False,
                    'motif': ('Le pas demandé ne divise pas le pas météo : '
                              'la série est servie à SON pas, sans escalier '
                              'ni interpolation.')}
        facteur = mesure // cible
        tenus = []
        for point in points:
            # Le MÊME point est répété : rien n'est recalculé, donc rien ne
            # peut être interpolé par accident.
            tenus.extend([point] * facteur)
        return {'pas_minutes': cible, 'points': tenus, 'escalier': True,
                'motif': ''}

    contexte[CLE_METEO_AU_PAS] = meteo_au_pas


# ── CALX181 — les agrégats, tirés de la SORTIE DE CHAÎNE ────────────────

#: L'arrondi des énergies publiées, celui que ``services/production.py`` a
#: toujours appliqué : deux tableaux qui n'arrondissent pas pareil ne somment
#: plus.
DECIMALES_KWH = 1

#: La clé sous laquelle l'appelant (CALX5) POSE la série de CHAQUE pan telle
#: qu'elle ressort de la chaîne — ``{clé du pan: série}``. Absente, et si UN
#: SEUL pan porte des modules, la série de sortie lui est attribuée ; sinon
#: aucune énergie n'est attribuée à un pan et les lignes restent à ``null``
#: (jamais réparties au prorata : une répartition supposée n'est pas mesurée).
CLE_SORTIES_PAR_PAN = 'sorties_par_pan'

#: ACAL54 — la PORTÉE des énergies publiées : l'ANNÉE MOYENNE de la fenêtre
#: météo (jamais la somme de ses N années), et la clé du contexte qui porte
#: N pour les blocs aval (batterie, autoconsommation, hors réseau).
PORTEE_ANNEE_MOYENNE = 'annee_moyenne'
CLE_ANNEES_FENETRE = 'annees_fenetre'

#: ACAL49 / D-ACAL-7 — LE SOCLE PHYSIQUE : les postes sans lesquels le P50
#: n'est qu'une BORNE HAUTE. Tant que l'un d'eux est omis (sur une chaîne
#: quelconque), le PR, P75, P90 et P95 sont masqués avec leur motif et le P50
#: est publié avec la mention « borne haute » — aucune valeur inventée.
SOCLE_PHYSIQUE = ('salissure', 'mismatch_fabricant', 'lid', 'ohmique_dc',
                  'ohmique_ac', 'qualite_module', 'indisponibilite')
MENTION_BORNE_HAUTE = 'borne haute — {n} {pertes} non renseignée{s}'
MOTIF_SOCLE_MANQUANT = (
    'Pertes non renseignées ({postes}) : la valeur serait une borne haute '
    'fausse — non publiée.')
AVERTISSEMENT_BORNE_HAUTE = (
    'Production publiée en {mention} : PR, P75, P90 et P95 non publiés tant '
    'que les pertes du socle ne sont pas saisies ({postes}).')

#: ACAL704 — le garde-fou du rendement spécifique lit les bornes SAISIES.
from .rendement_plausible import (  # noqa: E402
    MOTIF_RENDEMENT_INVRAISEMBLABLE, avertissement_de_rendement)

MOTIF_PAN_SANS_SERIE = (
    'Aucune série de sortie de chaîne par pan : les colonnes par pan restent '
    'vides. La chaîne ne répartit pas un total entre plusieurs pans — une '
    'part supposée ne se distingue plus, ensuite, d\'une part mesurée.')


def _motif_quantile(masque, quantiles, cle):
    """Pourquoi le quantile ``cle`` n'est pas publié — jamais une chaîne vide.

    Le motif de complétude (``masque``) prime : le socle de pertes manque. Sans
    lui, un quantile ``None`` vient de ``bankable`` (production nulle, σ sans
    composante sourcée) dont le ``commentaire`` dit quoi renseigner : il part
    avec la valeur. Un quantile publié garde ``''``.
    """
    if masque:
        return masque
    if quantiles.get(cle) is None:
        return quantiles.get('commentaire') or ''
    return ''


def _bloc_production(resultat, serie, contexte, cascade, decision,
                     orientations=None):
    """``resultat['production']`` — mensuel, par pan, annuel et total.

    UN SEUL CHEMIN ARITHMÉTIQUE. ``services/production.py::_agreger``
    construisait ses buckets depuis la puissance ``P`` de PVGIS, qui
    disparaît avec ``pvcalculation=0`` (CALX150). Ici chaque seau — les douze
    mois, chaque pan, chaque année, le total — est rempli par la MÊME boucle
    sur les mêmes points, de sorte que la somme des mois ÉGALE le total par
    construction, et non par vigilance. PVsyst présente de même ses résultats
    en tableaux mensuels à côté du diagramme de pertes
    (https://www.pvsyst.com/help/project-design/results/index.html).

    Les clés publiées sont INCHANGÉES : ``services/comparaison.py:32`` et
    ``services/export_csv.py:127-143`` lisent ``production.mensuel`` et
    ``production.par_pan``, et continuent de les trouver.
    """
    plans = [plan for plan in (contexte.get('plans') or ())
             if isinstance(plan, dict)]
    series = _series_par_pan(serie, contexte, plans)
    incidentes = _irradiations_incidentes(cascade, contexte, plans)
    # ACAL451 — l'irradiation mensuelle, pondérée comme l'annuelle (kWc).
    mensuelles = _irr.mensuelles_des_pans(
        contexte, [_cle_de_pan(plan) for plan in plans if _est_equipe(plan)])
    irr_mensuelles, irr_kwc = [], []

    mensuel = {mois: None for mois in range(1, 13)}
    annuel = {}
    total_kwh = None
    irradiation_ponderee = None
    total_kwc = 0.0
    lignes = []
    bruts_par_pan = []
    a_remplir = []
    avertissements = []

    for plan in plans:
        kwc = _flottant(plan.get('kwc')) or 0.0
        total_kwc += kwc
        ligne = _ligne_de_pan(plan, kwc)
        _poser_orientation(ligne, (orientations or {}).get(_cle_de_pan(plan)))
        serie_du_pan = series.get(_cle_de_pan(plan))
        if serie_du_pan is None:
            lignes.append(ligne)
            bruts_par_pan.append(None)
            continue
        kwh, mensuel_pan, annuel_pan, _finale = _sommes(serie_du_pan)
        # ACAL128 — l'irradiation INCIDENTE du pan (capturée avant la
        # chaîne), jamais celle de la série finale.
        irradiation = incidentes.get(_cle_de_pan(plan))
        bruts_par_pan.append(kwh)
        total_kwh = _ajouter(total_kwh, kwh)
        for mois, valeur in mensuel_pan.items():
            mensuel[mois] = _ajouter(mensuel[mois], valeur)
        for annee, valeur in annuel_pan.items():
            annuel[annee] = _ajouter(annuel.get(annee), valeur)
        if irradiation is not None and kwc:
            irradiation_ponderee = _ajouter(irradiation_ponderee,
                                            irradiation * kwc)
            irr_mensuelles.append(mensuelles.get(_cle_de_pan(plan)))
            irr_kwc.append(kwc)
        a_remplir.append((ligne, kwh, annuel_pan, kwc, irradiation))
        lignes.append(ligne)

    if not series:
        # Aucun pan n'a de série : le TOTAL reste celui de la chaîne, et les
        # lignes par pan disent qu'elles n'ont pas été alimentées.
        total_kwh, mensuel, annuel, _finale = _sommes(serie)
        irradiation = _flottant((cascade or {}).get(
            'irradiation_incidente_kwh_m2'))
        if irradiation is not None and total_kwc:
            irradiation_ponderee = irradiation * total_kwc
            irr_mensuelles = [contexte.get(_irr.CLE_IRRADIATION_MENSUELLE)]
            irr_kwc = [total_kwc]
        if plans:
            avertissements.append(MOTIF_PAN_SANS_SERIE)

    if decision['mode'] == 'tmy':
        # CALX153 — une année météo TYPE n'est l'observation d'aucune année
        # réelle : aucun total annuel n'est publié, donc σ météo ne peut pas
        # se dire « mesuré ».
        annuel = {}

    # Lot 22 (R62) — un fichier DÉPOSÉ qui ne couvre pas douze mois (janvier
    # à juillet) : la somme de ses mois n'est pas une année. Aucun total
    # annuel (P50, productible spécifique, PR, quantiles, années observées)
    # n'est publié ; la PÉRIODE l'est, avec son énergie et ses mois.
    partielle = periode_de_la_serie(resultat.get('meteo'), decision['mode'],
                                    mensuel)
    if partielle:
        annuel = {}

    # ACAL54 — L'ANNÉE MOYENNE. Une fenêtre de N années observées publie la
    # MOYENNE de leurs totaux (jamais leur somme : 10 ans de PVGIS donnaient
    # un « P50 annuel » dix fois trop grand). Une année type (TMY) est UNE
    # année : N = 1. Chaque seau (mois, pan, total, irradiation) est divisé
    # par le même N : la somme des mois égale toujours le total, et le PR
    # (rapport de deux sommes) ne bouge pas.
    annees_fenetre = len(annuel) if annuel else 1
    contexte[CLE_ANNEES_FENETRE] = annees_fenetre
    total_kwh = _moyenne(total_kwh, annees_fenetre)
    irradiation_ponderee = _moyenne(irradiation_ponderee, annees_fenetre)
    mensuel = {mois: _moyenne(valeur, annees_fenetre)
               for mois, valeur in mensuel.items()}
    bruts_par_pan = [_moyenne(valeur, annees_fenetre)
                     for valeur in bruts_par_pan]
    for ligne, kwh, annuel_pan, kwc, irradiation in a_remplir:
        _remplir_ligne(ligne, _moyenne(kwh, annees_fenetre), annuel_pan, kwc,
                       _moyenne(irradiation, annees_fenetre),
                       contexte.get('reglages_simulation'))

    quantiles = _quantiles(total_kwh, annuel, total_kwc, contexte)
    rendement = None if partielle else _rendement(total_kwh, total_kwc)
    hors_plage = avertissement_de_rendement(rendement, contexte)
    if hors_plage:
        avertissements.append(hors_plage)
    if partielle:
        avertissements.append(partielle['motif'])
    for avertissement in avertissements:
        _ajouter_avertissement(resultat, avertissement)
    entete = completude_de_la_chaine(cascade, contexte)['avertissement']
    if entete:
        # ACAL49 — EN TÊTE des avertissements : c'est la phrase qui dit que
        # le P50 est une borne haute.
        _ajouter_avertissement(resultat, entete)
        resultat['avertissements'].remove(entete)
        resultat['avertissements'].insert(0, entete)

    production = resultat.get('production')
    production = dict(production) if isinstance(production, dict) else {}
    production['base'] = _base_production(production, resultat)
    completude = completude_de_la_chaine(cascade, contexte)
    # Lot 22 (R62) — sur une période partielle, le motif de chaque chiffre
    # annuel absent est la période, pas une perte non renseignée.
    masque = partielle['motif'] if partielle else completude['motif']
    if masque:
        # D-ACAL-7 — un résultat incomplet ne publie ni PR ni quantile, ni au
        # total ni par pan (le P50 reste, avec sa mention).
        for ligne in lignes:
            for cle in ('p75_kwh', 'p90_kwh', 'performance_ratio'):
                ligne[cle] = None
    if partielle:
        for ligne in lignes:
            ligne['specific_yield_kwh_kwc'] = None
    production['total'] = {
        'kwc': round(total_kwc, 3),
        'p50_kwh': None if partielle else _arrondi_kwh(total_kwh),
        'p75_kwh': None if masque else quantiles['p75_kwh'],
        'p90_kwh': None if masque else quantiles['p90_kwh'],
        'p95_kwh': None if masque else quantiles.get('p95_kwh'),
        'performance_ratio': (None if masque else
                              _ratio(total_kwh, irradiation_ponderee)),
        # ACAL49 — la complétude, LUE ici une seule fois : les lecteurs ne la
        # recalculent jamais.
        'complete': completude['complete'] and not partielle,
        'socle_manquant': completude['socle_manquant'],
        'mention': completude['mention'],
        'performance_ratio_motif': masque,
        'p75_kwh_motif': _motif_quantile(masque, quantiles, 'p75_kwh'),
        'p90_kwh_motif': _motif_quantile(masque, quantiles, 'p90_kwh'),
        'p95_kwh_motif': _motif_quantile(masque, quantiles, 'p95_kwh'),
        'specific_yield_kwh_kwc': rendement,
        'annual_variability': quantiles['annual_variability'],
        'annual_variability_source': quantiles['sigma_source'],
        'annual_variability_annees': quantiles['sigma_annees'],
        'total_loss_pct': cascade['total_pct'],
        # ACAL54 — ce que les énergies DÉCRIVENT : l'année moyenne de la
        # fenêtre, et combien d'années elle moyenne.
        'portee': (PORTEE_PERIODE_PARTIELLE if partielle
                   else PORTEE_ANNEE_MOYENNE),
        'annees_fenetre': annees_fenetre,
    }
    energie_des_mois = production['total']['p50_kwh']
    if partielle:
        # Clés AJOUTÉES sur une période partielle seulement : un résultat de
        # douze mois garde sa forme à l'octet.
        energie_des_mois = _arrondi_kwh(total_kwh)
        production['total'].update(
            mois_couverts=partielle['mois'], periode=partielle['libelle'],
            periode_kwh=energie_des_mois, p50_kwh_motif=partielle['motif'],
            specific_yield_kwh_kwc_motif=partielle['motif'])
    mois_publies = _repartir([mensuel[mois] for mois in range(1, 13)],
                             energie_des_mois)
    production['mensuel'] = [
        {'mois': mois, 'p50_kwh': mois_publies[mois - 1]}
        for mois in range(1, 13)
    ]
    production['irradiation_mensuelle'] = _irr.publier(
        _irr.ponderer(irr_mensuelles, irr_kwc), annees_fenetre)
    for ligne, publie in zip(lignes, _repartir(
            bruts_par_pan, production['total']['p50_kwh'])):
        ligne['p50_kwh'] = publie
    production['par_pan'] = lignes
    # ACAL54 — les totaux OBSERVÉS de chaque année de la fenêtre, tels quels
    # (arrondis au dixième) : ils ne sont plus forcés à sommer au P50 — leur
    # MOYENNE est le P50.
    production['annees'] = [
        {'annee': annee, 'kwh': _arrondi_kwh(annuel[annee]),
         'source': 'chaine_pertes', 'observe': True}
        for annee in sorted(annuel)
    ]
    return production


def completude_de_la_chaine(cascade, contexte=None):
    """ACAL49 — la complétude d'une simulation, LUE sur ses cascades.

    ``etapes_omises`` vient de la cascade publiée (elle porte déjà l'union
    des chaînes par pan, :func:`cascade_de_la_somme`). Une omission compte
    comme « perte non renseignée » sauf si elle est TOUJOURS omise en v1
    (:data:`TOUJOURS_OMISES`) ou écartée par une EXCLUSIVITÉ (la perte est
    déjà comptée ailleurs).

    Returns:
        ``{complete, socle_manquant, mention, motif, avertissement}``.
    """
    contexte = contexte if isinstance(contexte, dict) else {}
    cascades = [cascade or {}]
    posees = contexte.get(CLE_CASCADES_PAR_PAN)
    if isinstance(posees, dict):
        cascades.extend(c for c in posees.values() if isinstance(c, dict))
    omises = set((cascade or {}).get('etapes_omises') or ())
    non_renseignees = set()
    for courante in cascades:
        for etape in courante.get('etapes') or ():
            nom = etape.get('etape')
            motif = etape.get('motif_omission')
            if not motif:
                continue
            omises.add(nom)
            exclusivite = EXCLUSIVITES.get(nom)
            if (nom in TOUJOURS_OMISES or nom in OMISES_NON_COMPTEES
                    or (exclusivite is not None
                        and motif == exclusivite[1])
                    # ACAL1674 — omission « sans objet » : l'étape ne trouve rien à
                    # affiner dans CE document (aucune chaîne ne porte de bandes en
                    # nombre égal aux sous-chaînes de la fiche) ; jamais comptée
                    # comme perte manquante (comme l'optimiseur non déclaré).
                    or (nom == 'diodes' and motif.startswith(
                        _etapes.charger('diodes').MOTIF_AUCUNE_CHAINE_AFFINEE))):
                continue
            non_renseignees.add(nom)
    socle = [nom for nom in SOCLE_PHYSIQUE if nom in omises]
    from .a_renseigner import textes_de_completude  # ACAL699 — extrait
    return {'complete': not socle, 'socle_manquant': socle,
            **textes_de_completude(socle),
            'non_renseignees': sorted(non_renseignees)}


def irradiation_kwh_m2(serie):
    """ACAL128 — ``Σ G(i) × Δt`` (kWh/m²) d'une série, ou ``None``."""
    pas = float((serie or {}).get('pas_minutes') or _etapes.PAS_MINUTES_PVGIS)
    heures = pas / 60.0
    total = None
    for point in (serie or {}).get('points') or ():
        if not isinstance(point, dict):
            continue
        globale = _flottant(point.get('gi_w_m2'))
        if globale is not None:
            total = _ajouter(total, globale / 1000.0 * heures)
    return None if total is None else round(total, 3)


def _irradiations_incidentes(cascade, contexte, plans):
    """ACAL128 — ``{clé du pan: irradiation incidente}`` : celles des
    cascades de pan POSÉES (plusieurs pans), sinon celle de la cascade
    publiée pour l'unique pan équipé."""
    posees = contexte.get(CLE_CASCADES_PAR_PAN)
    if isinstance(posees, dict) and posees:
        return {cle: _flottant((c or {}).get('irradiation_incidente_kwh_m2'))
                for cle, c in posees.items()}
    equipes = [plan for plan in plans if _est_equipe(plan)]
    if len(equipes) == 1:
        return {_cle_de_pan(equipes[0]): _flottant(
            (cascade or {}).get('irradiation_incidente_kwh_m2'))}
    return {}


def _moyenne(valeur, annees):
    """``valeur`` ramenée à l'année moyenne d'une fenêtre de ``annees`` ans."""
    if valeur is None:
        return None
    return valeur / annees if annees and annees > 1 else valeur


def annees_de_la_fenetre(contexte):
    """ACAL54 — le N de la fenêtre (≥ 1) posé par la publication de la
    production : les blocs aval y ramènent leurs énergies à l'année moyenne."""
    valeur = _flottant((contexte or {}).get(CLE_ANNEES_FENETRE))
    return int(valeur) if valeur and valeur >= 1 else 1


def _repartir(valeurs, total):
    """Arrondit ``valeurs`` au dixième de kWh SANS créer d'écart au total.

    Douze arrondis indépendants et un total arrondi à part ne s'additionnent
    pas : le tableau mensuel afficherait une colonne qui ne fait pas la somme
    annoncée, et c'est exactement ce qu'un bureau d'études vérifie en premier.
    Le reste d'arrondi est donc REPORTÉ sur les seaux qui en ont le plus (la
    « répartition du plus fort reste ») : chaque valeur reste à un dixième de
    kWh de la sienne, et la colonne ADDITIONNE ce que le total annonce.

    ``None`` entre, ``None`` sort — un seau sans énergie lisible n'est pas un
    seau à zéro.
    """
    if total is None:
        return [None for _ in valeurs]
    dixiemes_cible = int(round(total * 10))
    plancher = []
    restes = []
    for rang, valeur in enumerate(valeurs):
        if valeur is None:
            plancher.append(None)
            continue
        exact = valeur * 10.0
        entier = int(exact // 1)
        plancher.append(entier)
        restes.append((exact - entier, rang))
    connus = [rang for rang, valeur in enumerate(plancher)
              if valeur is not None]
    if not connus:
        return [None for _ in valeurs]
    manquant = dixiemes_cible - sum(plancher[rang] for rang in connus)
    restes.sort(reverse=True)
    pas = 1 if manquant >= 0 else -1
    for _ in range(abs(manquant)):
        if not restes:
            break
        _reste, rang = restes.pop(0) if pas > 0 else restes.pop()
        plancher[rang] += pas
    return [None if plancher[rang] is None else round(plancher[rang] / 10.0, 1)
            for rang in range(len(valeurs))]


def _series_par_pan(serie, contexte, plans):
    """``{clé du pan: série de sortie}`` — POSÉES, ou l'unique pan équipé."""
    posees = contexte.get(CLE_SORTIES_PAR_PAN)
    if isinstance(posees, dict) and posees:
        return {cle: valeur for cle, valeur in posees.items()
                if isinstance(valeur, dict)}
    equipes = [plan for plan in plans if _est_equipe(plan)]
    if len(equipes) == 1:
        return {_cle_de_pan(equipes[0]): serie}
    return {}


def _est_equipe(plan):
    """Le pan porte-t-il des modules ET une puissance ?"""
    modules = plan.get('modules')
    kwc = _flottant(plan.get('kwc'))
    return bool(modules) and bool(kwc) and kwc > 0


def _cle_de_pan(plan):
    return plan.get('cle') or plan.get('pan')


def _ligne_de_pan(plan, kwc):
    """Une ligne ``par_pan`` aux clés INCHANGÉES, toutes nulles au départ."""
    return {
        'pan': str(plan.get('pan') or plan.get('cle') or ''),
        'modules': int(plan.get('modules') or 0),
        'kwc': round(kwc, 3) if kwc else 0.0,
        'azimut_deg': plan.get('azimut_deg'),
        'inclinaison_deg': plan.get('inclinaison_deg'),
        'p50_kwh': None,
        'p75_kwh': None,
        'p90_kwh': None,
        'performance_ratio': None,
        'specific_yield_kwh_kwc': None,
        # Un chiffre d'ombrage PAR PAN exigerait une cascade par pan
        # (CALX182) : tant qu'il n'y en a qu'une, la clé reste nulle plutôt
        # que de recopier la valeur globale sur chaque ligne.
        'shading_annual_loss_pct': None,
        # CALX58 — l'orientation de CE pan contre le plan optimal du site.
        # Nulles tant que PVGIS n'a pas répondu : un TOF supposé à 1,0
        # affirmerait que le toit est orienté au mieux.
        'tof': None,
        'tsrf': None,
        'inclinaison_optimale_deg': None,
        'azimut_optimal_deg': None,
        'source': None,
    }


#: CALX58 — les colonnes que l'orientation pose sur une ligne ``par_pan``.
CLES_ORIENTATION_PAR_PAN = ('tof', 'tsrf', 'inclinaison_optimale_deg',
                            'azimut_optimal_deg', 'source')

#: La clé sous laquelle ``services/simulation.py`` POSE le ``ClientPvgis``.
#: Absent, le plan optimal n'est pas demandé et le TOF est omis AVEC son
#: motif (``services/orientation.py``), jamais remplacé par 1,0.
CLE_CLIENT_PVGIS = 'client_pvgis'


def _poser_orientation(ligne, orientation):
    """Recopie les cinq colonnes d'orientation sur la ligne d'un pan."""
    if not isinstance(orientation, dict):
        return
    for cle in CLES_ORIENTATION_PAR_PAN:
        ligne[cle] = orientation.get(cle)


def _orientations_par_pan(serie, contexte):
    """``{clé du pan: bloc d'orientation}`` — UN appel PVcalc pour le site.

    Le plan optimal est demandé UNE fois (``orientation.plan_optimal``) puis
    partagé par tous les pans : c'est la même optimisation pour tout le toit,
    et la redemander par pan multiplierait les requêtes sans changer la
    réponse. L'irradiation du plan RÉEL, elle, est propre à chaque pan et ne
    coûte AUCUN appel : elle est déjà dans sa série (CALX181).
    """
    plans = [plan for plan in (contexte.get('plans') or ())
             if isinstance(plan, dict)]
    if not plans:
        return {}
    series = _series_par_pan(serie, contexte, plans)
    site = contexte.get('site') or {}
    lat, lon = site.get('lat'), site.get('lon')
    client = contexte.get(CLE_CLIENT_PVGIS)
    optimal = _orientation.plan_optimal(lat, lon, client=client)

    orientations = {}
    for plan in plans:
        cle = _cle_de_pan(plan)
        acces, _motif = _orientation.acces_solaire_moyen_pct(
            contexte.get('ombrage'), plan, layout=contexte.get('layout'))
        orientations[cle] = _orientation.tof_du_pan(
            lat, lon, plan.get('inclinaison_deg'),
            plan.get('azimut_pvgis_deg'), client=client,
            serie=series.get(cle), acces_solaire_pct=acces, optimal=optimal)
    return orientations


def _bloc_ombrage(contexte, orientations, cascade=None):
    """``resultat['ombrage']`` — TOF, TSRF et accès solaire, pan par pan.

    ``methode`` reste ``null`` tant qu'AUCUN pan n'a de TOF : annoncer une
    méthode qui n'a rien produit ferait lire un calcul là où chaque ligne
    porte son motif d'omission.

    ACAL53 — chaque ligne porte aussi la cascade de la phase PAN de CE pan
    (``cascade``) et sa ``perte_ombrage_pct``. Plusieurs pans : les cascades
    POSÉES par l'appelant (:data:`CLE_CASCADES_PAR_PAN`) ; un seul pan
    équipé : la phase PAN de la cascade publiée (c'est la sienne).
    """
    posees = contexte.get(CLE_CASCADES_PAR_PAN)
    posees = posees if isinstance(posees, dict) else {}
    plans = [plan for plan in (contexte.get('plans') or ())
             if isinstance(plan, dict)]
    equipes = [plan for plan in plans if _est_equipe(plan)]
    par_pan = []
    for plan in plans:
        bloc = orientations.get(_cle_de_pan(plan)) or {}
        cascade_pan = posees.get(_cle_de_pan(plan))
        if cascade_pan is None and not posees and len(equipes) == 1 \
                and _cle_de_pan(equipes[0]) == _cle_de_pan(plan):
            cascade_pan = cascade
        cascade_pan = (_cascade_du_pan(cascade_pan)
                       if isinstance(cascade_pan, dict) else None)
        par_pan.append({
            'pan': str(plan.get('pan') or plan.get('cle') or ''),
            'tof': bloc.get('tof'),
            'tsrf': bloc.get('tsrf'),
            'acces_solaire_moyen_pct': bloc.get('acces_solaire_moyen_pct'),
            'motif_omission': bloc.get('motif_omission') or '',
            'perte_ombrage_pct': _perte_ombrage_pct(cascade_pan),
            'cascade': cascade_pan,
        })
    mesure = any(ligne['tof'] is not None for ligne in par_pan)
    return {'par_pan': par_pan,
            'methode': _orientation.METHODE if mesure else None}


def _remplir_ligne(ligne, kwh, annuel_pan, kwc, irradiation, reglages=None):
    """Les colonnes d'un pan, depuis SA propre série — jamais un prorata.

    ACAL53 — ``reglages`` : la section ``simulation`` de la société. Les σ
    SAISIS (modèle, biais du site) s'appliquent à chaque pan comme au total :
    un seul chemin vers ``bankable``.
    """
    ligne['p50_kwh'] = _arrondi_kwh(kwh)
    ligne['specific_yield_kwh_kwc'] = _rendement(kwh, kwc)
    ligne['performance_ratio'] = _ratio(
        kwh, irradiation * kwc if irradiation is not None and kwc else None)
    quantiles = bankable(kwh, totaux_par_annee=annuel_pan, kwc=kwc or None,
                         reglages=reglages)
    ligne['p75_kwh'] = quantiles['p75_kwh']
    ligne['p90_kwh'] = quantiles['p90_kwh']


def _sommes(serie):
    """``(total_kwh, {mois: kwh}, {annee: kwh}, irradiation_kwh_m2)``.

    Une seule boucle remplit tous les seaux : c'est ce qui rend la somme des
    mois égale au total. ``None`` quand aucune colonne d'énergie n'est
    lisible — la cascade publie alors des ``null``, jamais des 0.
    """
    colonne = _etapes.colonne_energie(serie)
    pas = float((serie or {}).get('pas_minutes') or _etapes.PAS_MINUTES_PVGIS)
    heures = pas / 60.0
    facteur = (_etapes.FACTEURS_KW[colonne] * heures
               if colonne is not None else None)
    mensuel = {mois: None for mois in range(1, 13)}
    annuel = {}
    total = None
    irradiation = None
    for point in (serie or {}).get('points') or []:
        if not isinstance(point, dict):
            continue
        if colonne is not None:
            valeur = _flottant(point.get(colonne))
            if valeur is not None:
                kwh = valeur * facteur
                total = _ajouter(total, kwh)
                mois = point.get('mois')
                if mois in mensuel:
                    mensuel[mois] = _ajouter(mensuel[mois], kwh)
                annee = point.get('annee')
                if annee is not None:
                    annuel[annee] = _ajouter(annuel.get(annee), kwh)
        globale = _flottant(point.get('gi_w_m2'))
        if globale is not None:
            irradiation = _ajouter(irradiation, globale / 1000.0 * heures)
    return total, mensuel, annuel, irradiation


def _quantiles(total_kwh, annuel, kwc, contexte):
    """P75/P90 et σ du TOTAL, avec les composantes saisies de la société."""
    return bankable(total_kwh, totaux_par_annee=dict(annuel),
                    kwc=kwc or None,
                    reglages=contexte.get('reglages_simulation'))


def _base_production(production, resultat):
    """``production.base`` — celle qui est DÉJÀ publiée, sinon la nôtre.

    Les lecteurs d'aujourd'hui (``services/export_csv.py::
    _lignes_de_provenance``) lisent cette sous-clé : elle est reconduite
    telle quelle quand elle existe.
    """
    existante = production.get('base')
    if isinstance(existante, dict) and existante:
        return existante
    meteo = resultat.get('meteo') or {}
    return {
        'source': meteo.get('service') and ('fichier' if meteo['service'] == 'fichier' else 'pvgis') or None,
        'base_rayonnement': meteo.get('base_rayonnement'),
        'fenetre_annees': meteo.get('fenetre_annees'),
        # D-CALX 4 : avec ``pvcalculation=0``, AUCUNE perte n'est passée à
        # PVGIS — la chaîne est entièrement la nôtre. ``null`` dit « aucune »,
        # là où un 0 se lirait « zéro perte annoncée ».
        'loss_passee_pct': None,
        'commentaire': (
            "Aucune perte n'est passée à PVGIS : l'irradiance est demandée "
            'NUE (pvcalculation=0) et toute la cascade est celle du module '
            '(bloc « cascade »).'),
    }


def _ajouter_avertissement(resultat, texte):
    """Ajoute un avertissement FRANÇAIS sans doublon."""
    avertissements = resultat.get('avertissements')
    if not isinstance(avertissements, list):
        avertissements = []
        resultat['avertissements'] = avertissements
    if texte not in avertissements:
        avertissements.append(texte)


def _ajouter(cumul, valeur):
    """Somme qui garde ``None`` tant qu'aucune valeur n'a été lue."""
    if valeur is None:
        return cumul
    return valeur if cumul is None else cumul + valeur


def _arrondi_kwh(valeur):
    return None if valeur is None else round(valeur, DECIMALES_KWH)


def _rendement(kwh, kwc):
    if kwh is None or not kwc or kwc <= 0:
        return None
    return round(kwh / kwc, DECIMALES_KWH)


def _ratio(kwh, denominateur):
    if kwh is None or not denominateur or denominateur <= 0:
        return None
    return round(kwh / denominateur, 3)


# ── la boucle, pièce par pièce ──────────────────────────────────────────

def _executer(nom, serie, contexte):
    """Calcule l'étape, ou ARBITRE avec le poste saisi (CALX149).

    L'ordre d'arbitrage est celui de la tâche, et il n'a qu'une lecture :
    1. une EXCLUSIVITÉ l'emporte sur tout — la lecture est déjà comptée
       ailleurs, y appliquer une saisie la compterait deux fois ;
    2. l'étape CALCULÉE prime sur la saisie, et la saisie du même nom est
       publiée ÉCARTÉE dans ``entree.saisie_ecartee`` (PVsyst : une perte
       issue d'un modèle physique n'est pas cumulée avec sa saisie
       forfaitaire) ;
    3. l'étape non calculable laisse la place au poste saisi SOURCÉ, avec sa
       ``source`` inchangée ;
    4. une saisie SANS SOURCE ne s'applique jamais : l'étape reste omise et
       le nom du poste part dans ``postes_non_sources``.

    ACAL135 — deux précisions : un poste FORCÉ (``force`` + ``motif_force``
    non vide — forçage SIGNÉ) s'applique À LA PLACE de l'étape, source
    ``saisie_forcee`` ; un poste qui prime sur un réglage société
    (``etapes.POSTE_DE_REGLAGE``) est CONSOMMÉ par l'étape elle-même — il
    n'est donc pas « écarté ».
    """
    saisi = _poste_saisi(contexte, nom)

    exclusivite = EXCLUSIVITES.get(nom)
    if exclusivite is not None and exclusivite[0](contexte):
        return serie, _etapes.etape_omise(_libelle(nom), exclusivite[1])

    if _est_forcee(saisi):
        return _appliquer_saisie(nom, serie, saisi, forcee=True)

    motif = TOUJOURS_OMISES.get(nom, '')
    if not motif:
        module = _etapes.charger(nom)
        appliquer = getattr(module, 'appliquer', None) if module else None
        if appliquer is None:
            motif = _etapes.MOTIF_NON_LIVREE.format(
                module=_etapes.chemin_module(nom))
        else:
            rendu = appliquer(serie, contexte)
            if not isinstance(rendu, tuple) or len(rendu) != 2:
                raise ChaineInvalide(
                    f'L\'étape « {nom} » doit rendre le couple (serie, '
                    f'etape) ; elle a rendu {type(rendu).__name__}.',
                    etape=nom)
            rendue, etape = rendu[0], _normaliser(nom, rendu[1])
            if not etape['motif_omission']:
                if not _consomme_par_l_etape(nom, contexte):
                    etape['entree'] = _avec_saisie_ecartee(
                        nom, etape['entree'], saisi)
                return rendue, etape
            # Le module s'est omis : la série qu'il rend doit être INTACTE,
            # que la saisie prenne ensuite le relais ou non.
            _refuser_si_modifiee(nom, serie, rendue)
            motif = etape['motif_omission']

    if _est_sourcee(saisi):
        return _appliquer_saisie(nom, serie, saisi)
    return serie, _etapes.etape_omise(
        _libelle(nom), _avec_saisie_non_sourcee(nom, motif, saisi))


# ── CALX59 — la série météo alignée sur l'heure LÉGALE du site ──────────

def _reindexer_sur_l_heure_du_site(serie, contexte):
    """Ré-indexe la série sur l'heure LÉGALE du fuseau SAISI du site.

    LE PROBLÈME, ET IL COÛTE UNE HEURE PLEINE
    ------------------------------------------
    ``services/autoconsommation.py`` et ``services/batterie.py`` croisent
    index à index une courbe de charge SAISIE en heure légale locale avec une
    série météo qui, elle, n'est pas indexée dans cette heure-là. Un décalage
    d'un cran déplace toute l'autoconsommation d'un créneau — et personne ne
    le voit, parce que les deux courbes ont la même forme.

    CE QUI EST APPLIQUÉ, ET D'OÙ IL VIENT
    --------------------------------------
    Le décalage n'est JAMAIS une constante : il est lu dans ``zoneinfo`` à la
    DATE de chaque point (``services/site.py::decalage_utc_minutes``), si bien
    que l'heure d'été et le retour marocain à UTC+0 pendant le Ramadan sont
    portés par la base de fuseaux — jamais par un chiffre écrit ici. Le Maroc
    a vécu à UTC+1 du 2018 au 19/09/2026 puis est repassé à UTC+0 (décret
    n° 2.26.530) : seule la base suit ces décisions.

    Ce qui est appliqué dépend de la base DÉCLARÉE par la série
    (``meteo.heure.base``), parce qu'une série déjà décalée ne se décale pas
    deux fois :

    * ``utc`` — on applique le décalage UTC→site complet ;
    * ``locale_standard`` — PVGIS a déjà appliqué l'écart STANDARD du fuseau
      (``localtime=1`` : « not daylight saving time ») ; il ne reste donc que
      la part SAISONNIÈRE, elle aussi lue dans ``zoneinfo``.

    LE FUSEAU NE SE DEVINE PAS (D-CALX 15)
    ---------------------------------------
    Fuseau non saisi ⇒ la simulation TOURNE (la production ne dépend pas du
    fuseau : la position du soleil se calcule en UTC, CALX146), mais la série
    reste INCHANGÉE et les blocs qui croisent une charge horaire sont OMIS en
    nommant le champ. OpenSolar publie de même ses conventions horaires
    (https://support.opensolar.com/hc/en-us/articles/4410730225177-How-is-Output-Calculated-in-OpenSolar).

    Returns:
        la série ré-indexée (une COPIE : ni la série reçue ni ses points ne
        sont modifiés), ou la série telle quelle quand rien n'a pu être
        appliqué. Le verdict est posé dans ``contexte['croisement_horaire']``
        et le bloc publiable dans ``contexte['meteo']['heure']``.
    """
    meteo = contexte.get('meteo')
    if not isinstance(meteo, dict):
        meteo = {}
        contexte['meteo'] = meteo
    heure = meteo.get('heure') if isinstance(meteo.get('heure'), dict) else {}
    base = heure.get('base')

    fuseau = fuseau_du_site(contexte.get('site') or {})['fuseau']
    if not fuseau:
        _poser_verdict_horaire(contexte, base, None, [],
                               MOTIF_FUSEAU_ABSENT, 'site.fuseau')
        return serie
    if base not in (BASE_HEURE_UTC, BASE_HEURE_LOCALE_STANDARD):
        _poser_verdict_horaire(contexte, base, fuseau, [],
                               MOTIF_BASE_HORAIRE_INCONNUE, 'meteo.heure.base')
        return serie

    points = serie.get('points') or [] if isinstance(serie, dict) else []
    decales = []
    offsets = set()
    for point in points:
        moment = _decalage.moment_du_point(point)
        if moment is None:
            decales.append(point)
            continue
        legal = decalage_utc_minutes(fuseau, moment)
        saisonnier = _decalage.part_saisonniere_minutes(fuseau, moment)
        if legal is None or saisonnier is None:
            # Base de fuseaux indisponible : on ne décale RIEN plutôt que de
            # décaler la moitié de l'année (un doute ne produit pas un chiffre).
            _poser_verdict_horaire(
                contexte, base, fuseau, [],
                f'le fuseau « {fuseau} » est inconnu de la base IANA '
                "installée : aucun décalage n'est appliqué", 'site.fuseau')
            return serie
        offsets.add(legal)
        applique = legal if base == BASE_HEURE_UTC else saisonnier
        # ACAL131 — chaque point porte SON décalage UTC légal : c'est lui
        # que l'IAM, l'horizon et l'inter-rangées lisent (Ramadan compris).
        decales.append(_decalage.point_decale(point, moment, applique, legal))

    suite = dict(serie)
    suite['points'] = decales
    _poser_verdict_horaire(contexte, BASE_HEURE_LOCALE_LEGALE, fuseau,
                           sorted(offsets), '', '')
    return suite


def _poser_verdict_horaire(contexte, base, fuseau, decalages, motif, champ):
    """Écrit le bloc ``meteo.heure`` ET le verdict que CALX5 lira."""
    site = contexte.get('site') or {}
    contexte['meteo']['heure'] = {
        'base': base,
        'fuseau_site': fuseau,
        'decalage_minutes': list(decalages),
        'motif': motif,
        # ACAL129 — la provenance du fuseau (imagerie | profil société).
        'provenance_fuseau': (site.get('fuseau_source') if fuseau
                              else None),
    }
    contexte[CLE_CROISEMENT_HORAIRE] = {
        'possible': not motif,
        'motif': motif,
        'champ': champ,
        'blocs_omis': [] if not motif else list(BLOCS_HORAIRES_OMIS),
    }


# ── CALX153 — année météo TYPE ou fenêtre PLURIANNUELLE ─────────────────

def decision_meteo(contexte):
    """Le MODE météo et la fenêtre qui en découle — ou un refus qui NOMME.

    C'est la règle que ``services/simulation.py`` (CALX5) applique AVANT
    d'appeler PVGIS : c'est le mode qui décide du service appelé (``tmy`` ou
    ``seriescalc``), jamais l'inverse. Elle vit ici parce que l'ordonnanceur
    l'applique aussi au moment de publier ``resultat['meteo']``.

    Les deux modes ne disent pas la même chose, et c'est TOUT l'enjeu :
    HelioScope rappelle qu'une année météo type est l'assemblage du mois le
    plus représentatif de jusqu'à trente années — donc UNE année par
    construction, sur laquelle aucune variabilité interannuelle ne se MESURE
    (https://help-center.helioscope.com/hc/en-us/articles/8316899662099-TMY-Weather-File-Primer).
    En mode ``tmy``, la chaîne ne publie donc AUCUN total annuel observé, et
    σ météo ne peut pas être « mesuré » : il reste saisi, ou absent.

    Args:
        contexte: le contexte de la chaîne ; seule la section
            ``reglages_simulation`` (CALX145) est lue.

    Returns:
        dict — ``mode``, ``source``, ``reference`` (la provenance du réglage),
        ``fenetre_annees`` (``(debut, fin)`` ou ``None`` en mode ``tmy``),
        ``fenetre_source``, ``fenetre_reference``, ``plafond_annees`` et
        ``motif_fenetre`` (vide quand rien n'a été borné).

    Raises:
        MeteoIndecise: le mode n'est pas saisi, n'est pas l'un des deux, ou
            la fenêtre manque alors que le mode ``pluriannuel`` l'exige.
    """
    saisi = _etapes.reglage(contexte, 'mode_meteo')
    if saisi is None:
        raise MeteoIndecise(
            'Le mode météo n\'est pas choisi : la simulation est refusée. '
            f'Renseignez « {_noms.NOM_REGLAGE_MODE_METEO} » avec sa source — '
            f'{" ou ".join(_noms.NOMS_MODES_METEO[m] for m in MODES_METEO)}. '
            'Aucun mode par défaut n\'est '
            'appliqué : une année météo type et une fenêtre pluriannuelle '
            'ne rendent pas le même chiffre, et choisir à la place de la '
            'société reviendrait à inventer le sien.',
            champ=CLE_REGLAGE_MODE_METEO)

    mode = str(saisi.get('valeur') or '').strip().lower()
    if mode not in MODES_METEO:
        raise MeteoIndecise(
            f'Le mode météo saisi (« {saisi.get("valeur")!r} ») n\'est pas '
            f'reconnu. Modes admis : '
            f'{", ".join(_noms.NOMS_MODES_METEO[m] for m in MODES_METEO)}. Corrigez '
            f'« {_noms.NOM_REGLAGE_MODE_METEO} ».',
            champ=CLE_REGLAGE_MODE_METEO)

    decision = {
        'mode': mode,
        'source': saisi.get('source'),
        'reference': saisi.get('reference') or '',
        'fenetre_annees': None,
        'fenetre_source': None,
        'fenetre_reference': '',
        'plafond_annees': PLAFOND_FENETRE_ANNEES,
        'motif_fenetre': '',
    }
    if mode == 'tmy':
        # Le service ``tmy`` de PVGIS ne prend NI startyear NI endyear : une
        # fenêtre y serait un paramètre mort, pas une précision.
        decision['motif_fenetre'] = (
            "Mode « année météo type » : la fenêtre d'années ne s'applique "
            'pas — PVGIS assemble lui-même les douze mois retenus, et les '
            'publie dans sa réponse.')
        return decision

    decision.update(_fenetre_pluriannuelle(contexte))
    return decision


def _fenetre_pluriannuelle(contexte):
    """``fenetre_annees`` bornée au plafond arrêté, ou un refus qui la NOMME."""
    saisie = _etapes.reglage(contexte, 'fenetre_annees')
    if saisie is None:
        raise MeteoIndecise(
            "La fenêtre d'années météo n'est pas renseignée alors que le "
            f'mode « {_noms.NOMS_MODES_METEO["pluriannuel"]} » est choisi : la '
            'simulation est refusée. '
            f'Renseignez « {_noms.NOM_REGLAGE_FENETRE_ANNEES} » avec sa source — '
            'toute la base disponible, dans la limite de '
            f'{PLAFOND_FENETRE_ANNEES} ans. Aucune fenêtre par défaut '
            "n'est appliquée.",
            champ=CLE_REGLAGE_FENETRE_ANNEES)

    bornes = _bornes_de_fenetre(saisie.get('valeur'))
    if bornes is None:
        raise MeteoIndecise(
            "La fenêtre d'années météo est illisible (reçu : "
            f'{saisie.get("valeur")!r}). Attendu : deux années, « 2015-2024 » '
            f'ou [2015, 2024]. Corrigez « {_noms.NOM_REGLAGE_FENETRE_ANNEES} ».',
            champ=CLE_REGLAGE_FENETRE_ANNEES)

    debut, fin = bornes
    motif = ''
    if fin - debut + 1 > PLAFOND_FENETRE_ANNEES:
        ancien = debut
        debut = fin - PLAFOND_FENETRE_ANNEES + 1
        motif = (
            f'Fenêtre ramenée à {PLAFOND_FENETRE_ANNEES} ans '
            f'({debut}-{fin}) : la saisie en demandait {fin - ancien + 1} '
            f'({ancien}-{fin}). Le plafond est la borne arrêtée par la '
            'société le 21/09/2026 (« toute la base disponible, plafond '
            f'{PLAFOND_FENETRE_ANNEES} ans ») ; ce sont les années les plus '
            'RÉCENTES qui sont gardées.')
    return {
        'fenetre_annees': (debut, fin),
        'fenetre_source': saisie.get('source'),
        'fenetre_reference': saisie.get('reference') or '',
        'motif_fenetre': motif,
    }


def _bornes_de_fenetre(valeur):
    """``(debut, fin)`` depuis « 2015-2024 » ou ``[2015, 2024]``, sinon ``None``."""
    morceaux = None
    if isinstance(valeur, (list, tuple)) and len(valeur) == 2:
        morceaux = list(valeur)
    elif isinstance(valeur, str) and '-' in valeur:
        morceaux = valeur.split('-', 1)
    if morceaux is None:
        return None
    try:
        debut, fin = int(str(morceaux[0]).strip()), int(str(morceaux[1]).strip())
    except (TypeError, ValueError):
        return None
    if debut > fin:
        return None
    return debut, fin


def _refuser_irradiance_horizontale(serie):
    """Une série qui n'a que ``gh_w_m2`` n'entre PAS dans la chaîne (CALX153).

    ``ClientPvgis.tmy`` publie ``gh_w_m2`` — l'irradiance GLOBALE
    HORIZONTALE. La chaîne travaille sur le PLAN des modules : ACAL1715,
    ``simulation.py`` transpose l'année type (``transposition.py``) AVANT
    la chaîne ; une série brute arrivée ici reste refusée en NOMMANT la
    colonne, plutôt que de tourner sur une irradiance qui n'est pas la bonne.
    """
    points = (serie or {}).get('points') if isinstance(serie, dict) else None
    if not points or not isinstance(points[0], dict):
        return
    premier = points[0]
    if 'gh_w_m2' in premier and 'gi_w_m2' not in premier:
        raise MeteoIndecise(MOTIF_TMY_HORIZONTAL, champ='meteo.gi_w_m2')


# ── une requête météo par PLAN, jamais par module (CALX155) ─────────────

#: La clé sous laquelle l'ordonnanceur INSTALLE l'accès météo partagé. Un
#: module d'étape appelle ``contexte['serie_du_pan'](pan)`` et rien d'autre :
#: il n'a ni client PVGIS, ni URL, ni compteur à tenir.
CLE_METEO_PARTAGEE = 'serie_du_pan'

#: La clé sous laquelle l'appelant (``services/simulation.py``, CALX5) POSE
#: le fournisseur réel — ``fournisseur(plan) → serie``. C'est lui qui porte
#: le ``ClientPvgis``, donc l'auto-limitation de débit (``_Limiteur``) et le
#: cache de processus de ``services/pvgis_serie.py`` : la mémoire installée
#: ici s'ajoute devant eux, elle ne les contourne pas.
CLE_FOURNISSEUR_METEO = 'obtenir_serie'


def _installer_meteo_partagee(contexte):
    """Pose ``contexte['serie_du_pan']`` — UNE requête par couple d'angles.

    ``services/production.py`` demande aujourd'hui une série PAR PAN ; la
    simulation module par module (CALX182) en demanderait une par MODULE.
    La mémoire installée ici est donc keyée exactement comme le cache
    existant (``pvgis_serie.cle_de_cache`` : coordonnées au dix-millième,
    angles au dixième de degré), si bien que deux pans de même inclinaison
    et de même azimut sur le même toit sont UN SEUL appel, partagé par tous
    leurs modules. Le compteur d'appels RÉELS est publié dans
    ``meteo.appels_pvgis``.
    """
    if callable(contexte.get(CLE_METEO_PARTAGEE)):
        return
    fournisseur = contexte.get(CLE_FOURNISSEUR_METEO)
    if not callable(fournisseur):
        return

    memoire = {}
    meteo = contexte.get('meteo')
    if not isinstance(meteo, dict):
        meteo = {}
        contexte['meteo'] = meteo
    meteo.setdefault('appels_pvgis', 0)

    def serie_du_pan(pan):
        plan = _plan_du_contexte(contexte, pan)
        cle = _cle_meteo(contexte, plan)
        if cle not in memoire:
            memoire[cle] = fournisseur(plan)
            meteo['appels_pvgis'] = (meteo.get('appels_pvgis') or 0) + 1
        return memoire[cle]

    contexte[CLE_METEO_PARTAGEE] = serie_du_pan


def _plan_du_contexte(contexte, pan):
    """Le pan lui-même, ou celui que sa clé désigne dans ``plans``."""
    if isinstance(pan, dict):
        return pan
    for plan in contexte.get('plans') or ():
        if isinstance(plan, dict) and plan.get('cle') == pan:
            return plan
    raise ChaineInvalide(
        f'Aucun pan « {pan} » dans le contexte : la météo ne peut pas être '
        'demandée pour un pan que le document ne porte pas.')


def _cle_meteo(contexte, plan):
    """La clé de partage d'un pan, au format du cache PVGIS existant."""
    site = contexte.get('site') or {}
    return cle_de_cache('seriescalc', {
        'lat': _nombre_obligatoire(site.get('lat'), 'site.lat'),
        'lon': _nombre_obligatoire(site.get('lon'), 'site.lon'),
        'angle': _nombre_obligatoire(plan.get('inclinaison_deg'),
                                     'inclinaison_deg'),
        'aspect': _nombre_obligatoire(plan.get('azimut_pvgis_deg'),
                                      'azimut_pvgis_deg'),
    })


def _nombre_obligatoire(valeur, champ):
    """Un nombre, ou un refus qui NOMME le champ manquant."""
    if valeur is None or isinstance(valeur, bool):
        raise ChaineInvalide(
            f'Le champ « {champ} » manque : sans lui, deux pans différents '
            'partageraient la même requête météo.')
    try:
        return float(valeur)
    except (TypeError, ValueError):
        raise ChaineInvalide(
            f'Le champ « {champ} » est illisible (reçu : {valeur!r}).')


def _refuser_si_modifiee(nom, avant, apres):
    """Une étape OMISE laisse la série inchangée — sinon elle est nommée (lot 21 : même objet, lu une fois)."""
    energie_avant = _arrondi(_etapes.energie_kwh(avant))
    energie_apres = energie_avant if apres is avant else _arrondi(_etapes.energie_kwh(apres))
    if not _memes_energies(energie_apres, energie_avant):
        raise ChaineInvalide(
            f'L\'étape « {nom} » se déclare OMISE mais a modifié la série '
            f'({energie_avant} kWh → {energie_apres} kWh). Une étape omise '
            'laisse la série INCHANGÉE.', etape=nom)


# ── l'arbitrage calculé / saisi (CALX149) ───────────────────────────────

#: Ce qui est dit à l'écran quand une étape calculée écarte une saisie.
MOTIF_SAISIE_ECARTEE = (
    'Le poste saisi « {poste} » est écarté : l\'étape « {etape} » l\'a '
    'calculé à partir de ses propres entrées, et cumuler les deux '
    'compterait la même perte deux fois. Le poste reste servi en lecture '
    'seule au panneau de saisie, avec le nom de l\'étape qui l\'a calculé.')

#: ACAL135 — la source publiée d'un poste FORCÉ (forçage signé).
SOURCE_SAISIE_FORCEE = 'saisie_forcee'

#: ACAL135 — les STATUTS publiés d'un poste saisi (contrat
#: ``calepinage_pertes.json``).
STATUT_APPLIQUE = 'applique'
STATUT_ECARTE = 'ecarte_par_etape'
STATUT_HORS_CHAINE = 'hors_chaine'
STATUT_NON_SOURCE = 'non_source'
STATUT_NON_SIMULE = 'non_simule'
RAISON_NON_SIMULE = (
    'Aucune simulation fraîche : le statut de ce poste sera connu au '
    'prochain calcul (une étape calculable le remplace, un poste sans source '
    'n’entre jamais).')
AVERTISSEMENT_HORS_CHAINE = (
    'Poste « {poste} » saisi mais HORS CHAÎNE : {raison}')

#: Ce qui est ajouté au motif d'omission quand la saisie n'a pas de source.
MOTIF_SAISIE_SANS_SOURCE = (
    ' Le poste saisi « {poste} » porte bien un pourcentage, mais sans '
    'source : il n\'entre pas dans la cascade, et son nom figure dans '
    '« postes_non_sources ».')


def _poste_saisi(contexte, nom):
    """Le poste saisi que l'étape ``nom`` recouvre, ou ``None``."""
    poste = POSTE_PAR_ETAPE.get(nom)
    if not poste:
        return None
    for saisi in contexte.get('postes_saisis') or ():
        if isinstance(saisi, dict) and saisi.get('poste') == poste:
            return saisi
    return None


def _pourcentage(saisi):
    """Le pourcentage du poste saisi, ou ``None`` s'il est illisible."""
    valeur = (saisi or {}).get('pct')
    if valeur is None or isinstance(valeur, bool):
        return None
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    if nombre != nombre or nombre < 0.0 or nombre >= 100.0:
        return None
    return nombre


def _est_sourcee(saisi):
    """Une saisie n'entre dans la chaîne que SOURCÉE et lisible (D-CALX 7)."""
    if saisi is None:
        return False
    source = str(saisi.get('source') or '').strip()
    return bool(source) and _pourcentage(saisi) is not None


def _appliquer_saisie(nom, serie, saisi, *, forcee=False):
    """Le poste saisi s'applique lui-même, avec sa ``source`` INCHANGÉE.

    ACAL135 — un poste MENSUEL s'applique mois par mois (la machinerie de
    ``etapes/salissure.py``), jamais à plat ; un poste FORCÉ porte la source
    ``saisie_forcee`` et son motif signé dans ``entree``.
    """
    from .etapes.salissure import appliquer_mensuel

    pct = _pourcentage(saisi)
    mensuel = saisi.get('mensuel')
    suite = (appliquer_mensuel(serie, mensuel)
             if isinstance(mensuel, (list, tuple)) and mensuel else None)
    if suite is None:
        suite = _etapes.mettre_a_l_echelle(serie, 1.0 - pct / 100.0)
    entree = f'poste_saisi:{POSTE_PAR_ETAPE[nom]}'
    if forcee:
        entree = {'champ': entree, 'force': True,
                  'motif_force': str(saisi.get('motif_force') or '').strip(),
                  'source_saisie': saisi.get('source')}
    return suite, _normaliser(nom, _etapes.etape_appliquee(
        saisi.get('libelle') or _libelle(nom),
        source=SOURCE_SAISIE_FORCEE if forcee else saisi.get('source'),
        entree=entree,
        reference=saisi.get('reference') or ''))


def _est_forcee(saisi):
    """ACAL135 — un forçage SIGNÉ : ``force`` vrai, un motif non vide et un
    pourcentage lisible."""
    return (isinstance(saisi, dict) and saisi.get('force') is True
            and bool(str(saisi.get('motif_force') or '').strip())
            and _pourcentage(saisi) is not None)


def _consomme_par_l_etape(nom, contexte):
    """ACAL135 — l'étape ``nom`` a-t-elle lu le poste du calepinage À LA
    PLACE du réglage société (préséance projet, ``etapes.reglage``) ?"""
    poste = POSTE_PAR_ETAPE.get(nom)
    return any(_etapes.poste_qui_prime(contexte, cle) is not None
               for cle, nom_poste in _etapes.POSTE_DE_REGLAGE.items()
               if nom_poste == poste)


def _avec_saisie_ecartee(nom, entree, saisi):
    """``entree`` enrichie de la saisie mise de côté par le calcul."""
    if saisi is None:
        return entree
    poste = POSTE_PAR_ETAPE[nom]
    return {
        'champ': entree,
        'saisie_ecartee': {
            'poste': poste,
            'etape': nom,
            'pct': saisi.get('pct'),
            'source': saisi.get('source'),
            'motif': MOTIF_SAISIE_ECARTEE.format(poste=poste, etape=nom),
        },
    }


def _avec_saisie_non_sourcee(nom, motif, saisi):
    """Le motif d'omission, augmenté du refus NOMMANT le poste saisi."""
    if saisi is None or _est_sourcee(saisi):
        return motif
    return motif + MOTIF_SAISIE_SANS_SOURCE.format(
        poste=POSTE_PAR_ETAPE[nom])


def _postes_non_sources(contexte):
    """Les postes saisis sans source — nommés, jamais masqués.

    ``services/pertes_politique.py::PolitiquePertes.postes_non_sources`` les
    nomme déjà ; la cascade REPUBLIE la liste pour que l'écran de pertes
    n'ait pas à ouvrir deux blocs, et y ajoute ce qu'elle a vu elle-même.
    """
    noms = [nom for nom in (contexte.get('postes_non_sources') or ())]
    for saisi in contexte.get('postes_saisis') or ():
        if not isinstance(saisi, dict):
            continue
        poste = saisi.get('poste')
        if poste and not _est_sourcee(saisi) and poste not in noms:
            noms.append(poste)
    return noms


def _normaliser(nom, brute):
    """Les six champs de l'étape, vérifiés — jamais un septième inventé."""
    if not isinstance(brute, dict):
        raise ChaineInvalide(
            f'L\'étape « {nom} » doit décrire son passage par un dict des '
            f'clés {", ".join(_etapes.CLES_ETAPE)} ; elle a rendu '
            f'{type(brute).__name__}.', etape=nom)
    surplus = sorted(set(brute) - set(_etapes.CLES_ETAPE))
    if surplus:
        raise ChaineInvalide(
            f'L\'étape « {nom} » renseigne des clés qui appartiennent à '
            f'l\'ordonnanceur : {", ".join(surplus)}. Une étape ne publie ni '
            'son rang ni ses énergies.', etape=nom)

    motif = (brute.get('motif_omission') or '').strip()
    etape = {
        'libelle': (brute.get('libelle') or '').strip() or _libelle(nom),
        'gain': bool(brute.get('gain')),
        'source': brute.get('source'),
        'entree': brute.get('entree'),
        'reference': brute.get('reference'),
        'motif_omission': motif,
    }
    if motif:
        # Une omission ne porte AUCUN chiffre et AUCUNE source : elle dit
        # seulement pourquoi elle n'a pas eu lieu (contrat CALX141).
        etape.update(gain=False, source=None, entree=None, reference=None)
    elif not (etape['source'] or '').strip():
        raise ChaineInvalide(
            f'L\'étape « {nom} » s\'applique sans nommer la SOURCE de son '
            'entrée : un chiffre qu\'on ne peut pas sourcer ne se défend pas '
            '(D-CALX 7).', etape=nom)
    return etape


def _perte(nom, etape, kwh_avant, kwh_apres):
    """``(perte_kwh, perte_pct)`` — une perte est POSITIVE, un gain NÉGATIF."""
    if kwh_avant is None or kwh_apres is None:
        return None, None
    plafond = kwh_avant * (1.0 + _EPSILON) + _EPSILON
    if kwh_apres > plafond and not etape['gain']:
        raise ChaineInvalide(
            f'L\'étape « {nom} » rend plus d\'énergie qu\'elle n\'en a reçu '
            f'({kwh_avant} kWh → {kwh_apres} kWh) sans se déclarer '
            '« gain=True ». Une perte est positive : deux conventions de '
            'signe dans la même cascade donneraient deux diagrammes pour la '
            'même toiture.', etape=nom)
    perte_kwh = round(kwh_avant - kwh_apres, 3)
    if kwh_avant == 0.0:
        return perte_kwh, None
    return perte_kwh, round(100.0 * perte_kwh / kwh_avant, 3)


def _total_pct(premiere, derniere, appliquees):
    """La perte de bout en bout de la CASCADE — jamais celle passée à PVGIS.

    ``null`` tant qu'AUCUNE étape n'a pu être appliquée : un « 0 % » se
    lirait « cette installation ne perd rien » là où la vérité est « aucune
    étape n'a eu d'entrée » (D-CALX 7). ``services/pertes_politique.py``
    publie de son côté ``loss_passee_pct``, la somme des postes réellement
    PARTIE dans la requête PVGIS (CAL238) : confondre les deux ferait
    afficher une perte d'entrée comme si elle avait été mesurée en sortie.
    """
    if not appliquees or premiere in (None, 0.0) or derniere is None:
        return None
    return round(100.0 * (1.0 - derniere / premiere), 1)


def _libelle(nom):
    return LIBELLES.get(nom, nom)


def _arrondi(valeur):
    return None if valeur is None else round(float(valeur), 3)


def _memes_energies(gauche, droite):
    if gauche is None or droite is None:
        return gauche is droite or (gauche is None and droite is None)
    return abs(gauche - droite) <= _EPSILON + abs(droite) * _EPSILON
