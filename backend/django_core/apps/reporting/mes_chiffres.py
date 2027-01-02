"""L5 Reporting (D9) — « Mes chiffres » : les devis envoyés et signés d'UNE
personne, son taux de signature, son objectif, ses relances (contrat
``contract_samples/mes_chiffres.json``). Jamais la commission, jamais un rang.

Un devis compte pour UNE personne : le responsable de son lead, sinon son
auteur (règle de ``services.build_leaderboard``)."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Exists, OuterRef
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers as s
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from authentication.permissions import IsAnyRole, peut_lire_module

from .chiffres_periode import (
    Lecture, chiffre_de, chiffre_envoyes, chiffre_signes, detail_json,
    devis_envoyes_qs, devis_signes_qs, lire_periode, periode_json, resume,
    texte,
)
from .query_params import IDENTIFIANT, id_param
from .regard_matin import (
    MOTIFS, exiger_societe, lire_cle, lit_les_relances, maintenant_iso,
)
from .schemas_chiffres import (
    DETAIL, ERREURS, PARAMS_PERIODE, absents_schema, montant, periode_schema,
)
from .services import q_au_compte_de

CHIFFRES = ('devis_envoyes', 'devis_signes', 'taux_signature')
DETAILS = ('devis_envoyes', 'devis_signes', 'envoyes_signes')


def _nom(compte):
    return compte.get_full_name() or compte.username


def _comptes_de_la_portee(lecture):
    """Les comptes internes de la société que le rôle laisse lire."""
    comptes = get_user_model().objects.filter(
        company=lecture.company, portee='interne')
    if lecture.visibles is not None:
        comptes = comptes.filter(pk__in=lecture.visibles)
    return comptes


def _personne(request, lecture):
    """Le compte demandé (``?commercial=``), défaut soi. Hors portée, d'une
    autre société ou inexistant : le même 403, qui n'apprend rien."""
    pk = id_param(request, 'commercial')
    if pk is None or pk == request.user.pk:
        return request.user
    compte = _comptes_de_la_portee(lecture).filter(pk=pk).first()
    if compte is None:
        raise PermissionDenied('Ce compte est hors de la portée de votre rôle.')
    return compte


def _commerciaux(lecture):
    """Les comptes de la portée qui ont au moins un devis ou un lead."""
    from apps.crm.models import Lead
    from apps.ventes.models import Devis
    moi = OuterRef('pk')
    comptes = _comptes_de_la_portee(lecture).filter(
        Exists(Devis.objects.filter(company=lecture.company, created_by=moi))
        | Exists(Lead.objects.filter(company=lecture.company, owner=moi)))
    return sorted(({'id': c.pk, 'nom': _nom(c)} for c in comptes),
                  key=lambda c: (c['nom'].lower(), c['id']))


def _a_son_compte(devis, personne):
    return devis.filter(q_au_compte_de([personne.pk]))


class _Personnels:
    """Les trois chiffres d'une personne sur une période."""

    def __init__(self, company, personne, periode):
        self.company, self.personne, self.periode = company, personne, periode
        self._envoyes = None

    def devis_signes(self):
        return chiffre_signes(_a_son_compte(
            devis_signes_qs(self.company, *self.periode), self.personne))

    def devis_envoyes(self):
        if self._envoyes is None:
            self._envoyes = chiffre_envoyes(_a_son_compte(
                devis_envoyes_qs(self.company, *self.periode), self.personne))
        return self._envoyes

    def envoyes_signes(self):
        """Le numérateur du taux : les envoyés DE LA PÉRIODE qui sont signés."""
        from apps.ventes.selectors import devis_signes_en_vigueur
        envoyes = self.devis_envoyes().lignes
        signes = set(devis_signes_en_vigueur(self.company).filter(
            pk__in=[li.id for li in envoyes]).values_list('pk', flat=True))
        return chiffre_de('envoyes_signes', 'HT',
                          [li for li in envoyes if li.id in signes])

    def taux(self):
        envoyes = self.devis_envoyes().nombre
        signes = self.envoyes_signes().nombre
        return {'pct': round(signes / envoyes * 100, 1) if envoyes else None,
                'signes': signes, 'envoyes': envoyes}


def _chiffres(company, personne, periode, comparaison):
    actuel = _Personnels(company, personne, periode)
    avant = comparaison and _Personnels(company, personne, comparaison)
    cartes = []
    for cle in ('devis_envoyes', 'devis_signes'):
        chiffre = getattr(actuel, cle)()
        cartes.append({
            'cle': cle, **resume(chiffre), 'base': chiffre.base,
            'avant': resume(getattr(avant, cle)()) if avant else None})
    cartes.append({'cle': 'taux_signature', **actuel.taux(),
                   'avant': avant.taux() if avant else None})
    return cartes


def _cible_en_ttc(objectif):
    """Décision du 02/01/2027 : la cible se lit en HT. Les cibles déjà saisies
    l'ont été en TTC et ne se convertissent jamais en silence : elles restent
    « saisi TTC, à ressaisir » jusqu'à leur ressaisie, que le CRM notera dans
    ``base_saisie`` (colonne à créer, plan CRM L5F958). Sans elle : TTC."""
    return getattr(objectif, 'base_saisie', 'TTC') != 'HT'


def _objectif(company, personne, jour):
    """La cible de CA signé posée au CRM pour le mois, sinon le trimestre,
    sinon l'année qui contient ``jour``. Le réalisé est le signé HT de la carte
    « Devis signés », sur la période de la cible. Une cible saisie en TTC ne se
    compare pas à du HT : ni reste ni pourcentage. ``None`` : aucune cible."""
    from apps.crm.clients_selectors import compute_attainment
    from apps.crm.cockpit_equipe import _objectifs_existants
    for type_periode in ('month', 'quarter', 'year'):
        objectif = _objectifs_existants(company, [personne.pk], {
            'type': type_periode, 'annee': jour.year, 'mois': jour.month,
            'trimestre': (jour.month - 1) // 3 + 1,
        }).get((personne.pk, 'ca_signe'))
        if objectif is None:
            continue
        calcul = compute_attainment(objectif)
        cible = Decimal(str(calcul['cible'] or 0))
        periode = (calcul['period_start'], calcul['period_end'])
        realise = _Personnels(company, personne, periode).devis_signes().montant
        en_ttc = _cible_en_ttc(objectif)
        return {
            **periode_json(periode),
            'cible': texte(cible), 'cible_base': 'TTC' if en_ttc else 'HT',
            'realise': texte(realise), 'base': 'HT',
            'reste': None if en_ttc else texte(
                max(cible - realise, Decimal('0'))),
            'pct': round(float(realise / cible * 100), 1)
            if cible and not en_ttc else None}
    return None


def _relances(lecture, personne):
    from apps.crm.selectors import relance_etapes_dues

    def compte(scope):
        return relance_etapes_dues(
            lecture.company, lecture.user, scope=scope, owner=personne.pk,
            today=lecture.aujourdhui).count()
    return {'en_retard': compte('overdue'), 'aujourdhui': compte('today')}


_TAUX = {'pct': s.FloatField(allow_null=True), 'signes': s.IntegerField(),
         'envoyes': s.IntegerField()}

_REPONSE = inline_serializer('MesChiffres', {
    'personne': inline_serializer('MesChiffresPersonne', {
        'id': s.IntegerField(), 'nom': s.CharField(), 'moi': s.BooleanField()}),
    'commerciaux': inline_serializer('MesChiffresCommercial', {
        'id': s.IntegerField(), 'nom': s.CharField()}, many=True),
    'periode': periode_schema('MesChiffresPeriode'),
    'comparaison': periode_schema('MesChiffresComparaison', allow_null=True),
    'calcule_le': s.DateTimeField(),
    'chiffres': inline_serializer('MesChiffresChiffre', {
        'cle': s.ChoiceField(choices=list(CHIFFRES)),
        'nombre': s.IntegerField(required=False),
        'montant': montant(required=False),
        'base': s.CharField(required=False),
        'pct': s.FloatField(required=False, allow_null=True),
        'signes': s.IntegerField(required=False),
        'envoyes': s.IntegerField(required=False),
        'avant': inline_serializer('MesChiffresAvant', {
            'nombre': s.IntegerField(required=False),
            'montant': montant(required=False),
            'pct': s.FloatField(required=False, allow_null=True),
            'signes': s.IntegerField(required=False),
            'envoyes': s.IntegerField(required=False)}, allow_null=True),
    }, many=True),
    'absents': absents_schema('MesChiffresAbsent'),
    'objectif': inline_serializer('MesChiffresObjectif', {
        'du': s.DateField(), 'au': s.DateField(), 'cible': montant(),
        'cible_base': s.ChoiceField(choices=['HT', 'TTC']),
        'realise': montant(), 'reste': montant(allow_null=True),
        'pct': s.FloatField(allow_null=True), 'base': s.CharField(),
    }, allow_null=True),
    'relances': inline_serializer('MesChiffresRelances', {
        'en_retard': s.IntegerField(), 'aujourdhui': s.IntegerField(),
    }, allow_null=True),
})

_COMMERCIAL = OpenApiParameter(
    'commercial', IDENTIFIANT, required=False,
    description='Compte lu, défaut : soi ; hors de la portée du rôle → 403.')


@extend_schema(parameters=[*PARAMS_PERIODE, _COMMERCIAL],
               responses={200: _REPONSE, **ERREURS})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def mes_chiffres(request):
    """Les chiffres d'une personne, ses relances et son objectif."""
    user = request.user
    exiger_societe(user)
    lecture = Lecture(user)
    personne = _personne(request, lecture)
    periode, comparaison = lire_periode(request, lecture.aujourdhui)
    ventes, crm = peut_lire_module(user, 'ventes'), lit_les_relances(user)
    return Response({
        'personne': {'id': personne.pk, 'nom': _nom(personne),
                     'moi': personne.pk == user.pk},
        'commerciaux': _commerciaux(lecture) if ventes else [],
        'periode': periode_json(periode),
        'comparaison': periode_json(comparaison),
        'calcule_le': maintenant_iso(),
        'chiffres': _chiffres(lecture.company, personne, periode, comparaison)
        if ventes else [],
        'absents': [] if ventes else [
            {'cle': cle, 'motif': MOTIFS['ventes']} for cle in CHIFFRES],
        'objectif': _objectif(lecture.company, personne, periode[1])
        if crm else None,
        'relances': _relances(lecture, personne) if crm else None,
    })


@extend_schema(
    parameters=[OpenApiParameter('chiffre', OpenApiTypes.STR, required=True,
                                 enum=list(DETAILS)),
                *PARAMS_PERIODE, _COMMERCIAL],
    responses={200: DETAIL, **ERREURS})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def mes_chiffres_detail(request):
    """Les devis derrière un chiffre de la personne."""
    user = request.user
    exiger_societe(user)
    cle = lire_cle(request, DETAILS)
    if not peut_lire_module(user, 'ventes'):
        raise PermissionDenied(MOTIFS['ventes'])
    lecture = Lecture(user)
    personne = _personne(request, lecture)
    periode, _comparaison = lire_periode(request, lecture.aujourdhui)
    return Response(detail_json(getattr(
        _Personnels(lecture.company, personne, periode), cle)()))
