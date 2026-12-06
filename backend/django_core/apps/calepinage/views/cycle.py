"""CALX35 — ``POST /calepinages/<pk>/dupliquer/`` : EXPOSER l'existant.

LA CAPACITÉ ÉTAIT DÉJÀ LÀ
-------------------------
``services/variantes.py::dupliquer`` (CAL14) recopie DÉJÀ le layout et les
variantes vers un NOUVEAU calepinage sans reprendre ``devis`` ni
``appel_offre_id`` (colonne héritée de AO, SOLMVP15) — sa docstring le dit, ses tests le prouvent. Aucune vue,
aucun bouton ne l'appelait : ``grep dupliquer`` sur ``views/`` et ``urls.py``
ne rendait rien. Cette vue n'écrit donc AUCUNE logique de copie ; elle ouvre
la porte HTTP du service qui existe. **Aucun second chemin de copie** (ni
``services/creation.py::dupliquer_calepinage``, ni une recopie inline).

POURQUOI CE FICHIER EST À PART DE ``views/calepinages.py``
------------------------------------------------------------
Même discipline que ``views/archivage.py`` (CAL208) et ``views/
bibliotheque.py`` (CAL246) : l'action est posée ICI et RATTACHÉE au
``CalepinageViewSet`` par une ligne ajoutée EN FIN de
``views/rattachements.py`` (décision D-CALX 13) — ``urls.py`` n'est pas
rouvert. Le nom de l'attribut de classe est EXACTEMENT celui de la fonction :
DRF mappe par ``__name__`` (piège CALX7).

``avec_variantes`` — LE DÉFAUT EST LE COMPORTEMENT D'AUJOURD'HUI (D12)
------------------------------------------------------------------------
``dupliquer`` recopie les variantes depuis CAL14 : le drapeau vaut donc
``True`` par défaut, et une requête qui ne le porte pas se comporte
exactement comme le service se comportait avant cette tâche. ``False`` est un
choix EXPLICITE de l'appelant.

LA RÉFÉRENCE DE LA COPIE — CE QUE LE TEXTE DE LA TÂCHE SUPPOSE, ET LE RÉEL
----------------------------------------------------------------------------
Le texte de CALX35 annonce « la référence neuve vient de
``core.numbering.next_reference`` ». ``Calepinage`` ne porte AUCUN champ
``reference`` : l'étiquette est DÉRIVÉE de la date de création et de
l'identifiant (``services/presentation.py::reference_calepinage``,
CAL17 → ACAL196), et
``next_reference`` exige un champ porteur sur le modèle — l'ajouter serait
une migration, que la décision D-CALX 8 interdit dans ce lot. La copie porte
donc une référence NEUVE parce qu'elle porte un identifiant neuf, et cette
vue publie EXACTEMENT l'étiquette que la fiche affichera : un seul dérivateur,
jamais deux formes de référence pour un même objet.
"""
from __future__ import annotations

from rest_framework import status
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from core.champs_stricts import ChaineStricte
from core.parseurs import PARSEURS_JSON

from ..permissions import PeutGererCalepinage
from ..services.variantes import DuplicationEnConflit, VarianteRefusee
from ..services.variantes import dupliquer as service_dupliquer
from .calepinages import CalepinageViewSet

__all__ = ['dupliquer']

#: Longueur de la colonne ``Calepinage.titre`` : au-delà, l'INSERT échouait
#: (500) — fuzz CI #997 (2).
TITRE_MAX = 200


def _identifiant(brut):
    """Un identifiant entier positif, ou ``None`` (illisible)."""
    try:
        valeur = int(str(brut).strip())
    except (TypeError, ValueError):
        return None
    return valeur if valeur > 0 else None


def _drapeau(brut, defaut=True):
    """Un booléen EXPLICITE, ou le défaut — jamais une valeur devinée.

    Absent du corps ⇒ le comportement d'aujourd'hui (D12). Les formes
    textuelles (``"false"``, ``"0"``) arrivent des clients qui postent en
    formulaire : les lire est la seule façon de ne pas transformer un refus
    explicite en acceptation silencieuse.
    """
    if brut is None:
        return defaut
    if isinstance(brut, bool):
        return brut
    if isinstance(brut, str):
        return brut.strip().lower() not in ('false', '0', 'non', '')
    return bool(brut)


@extend_schema(request=inline_serializer(
    'CalepinageDupliquerRequete', {
        'avec_variantes': drf_serializers.BooleanField(required=False),
        'titre': ChaineStricte(required=False, allow_blank=True,
                               max_length=TITRE_MAX),
    }),
    responses={201: inline_serializer('CalepinageDupliquerReponse', {
        'calepinage': drf_serializers.IntegerField(),
        'reference': drf_serializers.CharField(),
        'nom': drf_serializers.CharField(),
        'source': drf_serializers.IntegerField(),
        'avec_variantes': drf_serializers.BooleanField(),
        'variantes_copiees': drf_serializers.IntegerField(),
        'devis': drf_serializers.IntegerField(allow_null=True),
        'layout_hash': drf_serializers.CharField(allow_blank=True),
    })})
@action(detail=True, methods=['post'], url_path='dupliquer',
        permission_classes=[PeutGererCalepinage],
        # fuzz CI #997 (2) : un booléen JSON — un multipart n'en porte que des chaînes (« True »)
        parser_classes=PARSEURS_JSON)
def dupliquer(self, request, pk=None):
    """CALX35 — duplique ce calepinage et rend la COPIE.

    Forme de la réponse : ``contract_samples/calepinage_dupliquer.json``.
    """
    # Import LOCAL : ``views/calepinages.py`` importe déjà tout le viewset,
    # le résoudre au chargement du module ferait un aller-retour inutile.
    from ..services.presentation import reference_calepinage as _reference

    calepinage = self.get_object()  # borné société par get_queryset
    # CI #997 api-fuzz (3) — le schéma publie un OBJET : un tableau, un texte
    # ou ``null`` était lu « corps vide » et la copie créée (201).
    if not isinstance(request.data, dict):
        return Response(
            {'detail': "La demande de duplication doit être un objet JSON "
                       "(ni un tableau, ni un texte, ni un nombre) : ses "
                       "champs sont dans le schéma publié de l'action."},
            status=status.HTTP_400_BAD_REQUEST)
    corps = request.data
    # ENF11 — types publiés (booléen / texte) exigés : 400 nommé sinon, au lieu
    # d'interpréter « oui » / 5 comme une valeur valide.
    # Le TEXTE dit le champ comme l'écran le nomme (la case « Reprendre les
    # variantes » de la fiche) ; la CLÉ du corps reste celle que l'écran lit.
    for cle, attendu, phrase in (
            ('avec_variantes', bool,
             "« Reprendre les variantes » doit valoir oui ou non "
             "(vrai ou faux en JSON)."),
            ('titre', str, 'Le titre doit être un texte.')):
        if cle in corps and not isinstance(corps[cle], attendu):
            return Response({cle: phrase},
                            status=status.HTTP_400_BAD_REQUEST)
    titre_saisi = corps.get('titre') or ''
    if len(titre_saisi) > TITRE_MAX or '\x00' in titre_saisi:
        return Response(
            {'titre': f'titre : {TITRE_MAX} caractères au plus, sans '
                      'caractère nul.'},
            status=status.HTTP_400_BAD_REQUEST)
    avec_variantes = _drapeau(corps.get('avec_variantes'))
    # ACAL187 (D-ACAL-12) — la CIBLE optionnelle {lead, client} : absente,
    # la copie garde le rattachement de la source (refusé 409 quand la source
    # est le calepinage OUVERT d'un lead : « créez une variante »).
    cible = {}
    for cle in ('lead', 'client'):
        if corps.get(cle) not in (None, ''):
            identifiant = _identifiant(corps.get(cle))
            if identifiant is None:
                return Response({cle: f'Identifiant de {cle} illisible.'},
                                status=status.HTTP_400_BAD_REQUEST)
            cible[f'{cle}_id'] = identifiant
    try:
        copie = service_dupliquer(
            calepinage, user=request.user,
            titre=str(corps.get('titre') or ''),
            avec_variantes=avec_variantes, **cible)
    except DuplicationEnConflit as conflit:
        return Response(conflit.corps, status=status.HTTP_409_CONFLICT)
    except VarianteRefusee as refus:
        return Response({refus.champ or 'detail': str(refus)},
                        status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'calepinage': copie.pk,
        'reference': _reference(copie),
        'nom': (copie.titre or '').strip() or str(copie),
        'source': calepinage.pk,
        'avec_variantes': avec_variantes,
        'variantes_copiees': copie.variantes.count(),
        # La copie ne réquisitionne JAMAIS le devis de l'original (CAL14).
        'devis': copie.devis_id,
        'layout_hash': copie.layout_hash or '',
    }, status=status.HTTP_201_CREATED)


# Le nom d'attribut est EXACTEMENT celui de la fonction : DRF découvre
# l'action par ``get_extra_actions()`` et reconstruit le mapping depuis
# ``__name__`` (piège CALX7).
CalepinageViewSet.dupliquer = dupliquer
