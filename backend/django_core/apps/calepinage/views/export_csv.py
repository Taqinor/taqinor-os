"""CAL144 — la porte HTTP de l export CSV du module (fichier `views/export_csv.py`).

POURQUOI CE FICHIER EST À PART DE ``views/calepinages.py``
----------------------------------------------------------
Même raison que ``views/equipements.py`` (CAL243) : d'autres lanes
``backend/calepinage-*`` travaillent en ce moment sur ``views/calepinages.py``.
L'action est donc posée ICI, sur son propre fichier, puis RATTACHÉE au
``CalepinageViewSet`` par affectation d'attribut de classe, avec une seule
ligne d'import additive dans ``urls.py`` — qui doit s'exécuter AVANT
``router.register`` pour que le routeur découvre l'action.

CE QUE LA VUE LIT, ET CE QU'ELLE REFUSE
---------------------------------------
Elle ne calcule RIEN : elle relit le résultat SERVI (``GET resultat/``,
fraîcheur comprise — ACAL217, ``services/export_csv.document_exportable``) et
la matrice d'ombrage du document de toiture (``roof_layout.shading12x24``,
PV71). Si la série horaire n'y est pas — calepinage non simulé — l'export est
REFUSÉ avec son motif en français et le champ nommé, jamais remplacé par un
fichier de zéros ; une simulation PÉRIMÉE (toit modifié depuis) est refusée en
400 sous ``production``, avec le motif servi.

La société est bornée par ``get_queryset`` du viewset (404 pour un calepinage
d'une autre société), comme toute autre sous-ressource.

CALX7 — POURQUOI L'ACTION S'APPELLE ``export_csv_simulation``
--------------------------------------------------------------
``SortiesMixin`` (``views/sorties.py``) porte DÉJÀ une action ``export_csv``
(``url_path='export.csv'``, CAL179 — modules, chaînes et nomenclature). Tant
que ce fichier posait ``CalepinageViewSet.export_csv``, l'attribut de classe
ÉCRASAIT celle du mixin : ``get_extra_actions()`` n'en voyait qu'UNE, et
l'export tableur — pourtant construit et testé — n'était jamais enregistré.
Les deux actions portent donc des noms distincts :

* ``export_csv``            → ``export.csv``  (CAL179, tableur, le mixin) ;
* ``export_csv_simulation`` → ``export-csv``  (CAL144, ce fichier).

Le nom de la fonction, celui de l'attribut de classe et la clé du mapping DRF
doivent rester IDENTIQUES (``get_extra_actions()`` lit ``__name__``) : aucun
alias, aucun décorateur qui ne recopierait pas ``__name__``. ``url_path``
reste ``export-csv`` — aucune URL publique ne change de forme. Le ``url_name``
n'est pas épinglé ici : DRF le dérive du nom de la méthode
(``export-csv-simulation``), ce qui laisse à l'export tableur du mixin son
propre ``url_name='export-csv'``. Épingler les deux sur le même ``url_name``
rendrait l'un des deux irréversible — ``reverse()`` ne rend que le DERNIER
motif enregistré sous un nom donné.
"""
from __future__ import annotations

import re

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from ..permissions import PeutVoirCalepinage
from ..serializers import REPONSE_REFUS_ETAT
from ..services.export_csv import (
    COLONNES_HORAIRE, EXPORTS, ExportImpossible, document_exportable,
    encoder_pour_tableur, quoi_du_fichier,
)
# Renommé à l'import : le service ``export_csv`` et l'action HTTP vivent dans
# le même espace de noms, ils ne peuvent pas porter le même nom ici.
from ..services.export_csv import export_csv as construire_csv
from .calepinages import CalepinageViewSet

__all__ = ['export_csv_simulation']

#: Les champs dont le refus dit l'ÉTAT du calepinage (rien à exporter tant que
#: la simulation n'a pas tourné) : 409, et non une entrée mal formée (400).
CHAMPS_D_ETAT = frozenset({'production', 'points', 'mensuel',
                           'shading12x24', 'acces_modules'})


#: Motif publié de ``colonnes`` : un ou plusieurs noms de ``COLONNES_HORAIRE``
#: séparés par des virgules — la règle exacte de ``_colonnes_retenues``.
_ALTERNATIVE_COLONNES = '|'.join(re.escape(nom) for nom in sorted(
    COLONNES_HORAIRE))
_MOTIF_COLONNES = '^(?:%s)(?:,(?:%s))*$' % (_ALTERNATIVE_COLONNES,
                                            _ALTERNATIVE_COLONNES)


@extend_schema(
    responses={(200, 'text/csv'): OpenApiTypes.BINARY,
               409: REPONSE_REFUS_ETAT},
    parameters=[
        OpenApiParameter(
            name='quoi', type=OpenApiTypes.STR, required=False,
            enum=list(EXPORTS),
            description="Export demandé : horaire (défaut), mensuel, "
                        'ombrage ou ombrage_modules.'),
        OpenApiParameter(
            name='colonnes', required=False,
            # ERR-ENF11-FUZZ-CALEPINAGE — le vocabulaire est PUBLIÉ : une liste
            # de noms connus séparés par des virgules (le serveur refusait
            # toute autre valeur en 400 alors que le schéma disait « chaîne »).
            type={'type': 'string', 'pattern': _MOTIF_COLONNES},
            description='CALX313, export horaire SEULEMENT — liste de '
                        "colonnes séparées par des virgules (sous-ensemble "
                        'de `COLONNES_HORAIRE`) ; omis = les sept colonnes '
                        "historiques (comportement d'avant CALX313, "
                        'inchangé). Colonne inconnue -> 400, nommée.'),
        OpenApiParameter(
            name='pas', type=OpenApiTypes.STR, required=False,
            enum=['horaire', 'jour', '15min'],
            description="CALX313, export horaire SEULEMENT — 'horaire' "
                        "(défaut), 'jour' (ACAL755 : une ligne par jour) ou "
                        "'15min' (REFUSÉ : la série 15 minutes "
                        "n'est pas encore produite, jamais une "
                        'interpolation).'),
    ],
)
@action(detail=True, methods=['get'], url_path='export-csv',
        permission_classes=[PeutVoirCalepinage])
def export_csv_simulation(self, request, pk=None):
    """CAL144 — ``GET /calepinages/<pk>/export-csv/?quoi=horaire``.

    CALX313 — ``colonnes`` (CSV de noms de colonnes) et ``pas`` s'ajoutent,
    tous deux ADDITIFS et propres à l'export ``horaire`` : un appel sans eux
    sort EXACTEMENT ce qu'il sortait avant.

    * **200** — le fichier CSV (``;`` + décimale ``,`` + BOM, ouvrable tel
      quel dans Excel), précédé de son en-tête de provenance ;
    * **400** — série, agrégat mensuel ou matrice d'ombrage indisponible,
      export inconnu, colonne inconnue, ou pas de temps indisponible : le
      motif français et le champ fautif sont rendus.
    """
    calepinage = self.get_object()
    quoi = (request.query_params.get('quoi') or 'horaire').strip().lower()
    colonnes_brutes = request.query_params.get('colonnes')
    colonnes = ([nom.strip() for nom in colonnes_brutes.split(',')
                if nom.strip()] if colonnes_brutes else None)
    pas = (request.query_params.get('pas') or 'horaire').strip().lower()
    document = document_exportable(calepinage)
    try:
        texte = construire_csv(document, quoi=quoi, colonnes=colonnes, pas=pas)
    except ExportImpossible as erreur:
        # 409 : l'ÉTAT du calepinage ne permet pas l'export (pas de série,
        # simulation périmée, pas de 15 min produit) ; 400 : entrée inconnue.
        etat = (erreur.champ in CHAMPS_D_ETAT
                or (erreur.champ == 'pas' and pas == '15min'))
        return Response({erreur.champ or 'export': [erreur.motif],
                         'exports_disponibles': list(EXPORTS)},
                        status=(status.HTTP_409_CONFLICT if etat
                                else status.HTTP_400_BAD_REQUEST))

    # ACAL234 — LE nom (``planche.nom_de_fichier``, ``quoi`` sans titre :
    # même nom qu'avant) et LA réponse de téléchargement du module.
    from ..services.planche import nom_de_fichier
    from .sorties import reponse_de_fichier

    return reponse_de_fichier(
        encoder_pour_tableur(texte), mime='text/csv; charset=utf-8',
        nom_fichier=nom_de_fichier(
            calepinage, 'csv', quoi=quoi_du_fichier(document, quoi, pas)))


# Rattachement au viewset PIVOT — voir la docstring du module. CALX7 :
# l'attribut porte EXACTEMENT le nom de la fonction, sinon
# ``get_extra_actions()`` ignore l'action ; et il ne masque plus
# ``SortiesMixin.export_csv`` (``export.csv``, CAL179).
CalepinageViewSet.export_csv_simulation = export_csv_simulation
