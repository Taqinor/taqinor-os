"""L5 Reporting (D7, D8) — « Le regard du matin » : sept chiffres, qui relancer,
ce qui attend une décision. Une seule page pour tous les rôles, bornée par les
droits et la portée de chacun (contrat ``contract_samples/regard_matin.json``).

Un chiffre dont le rôle ne lit pas le module n'est jamais calculé : sa clé part
dans ``absents`` et son détail répond 403."""
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers as s
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from authentication.permissions import IsAnyRole, peut_lire_module

from .chiffres_periode import (
    TRANCHES, Lecture, detail_json, jour_iso, lire_periode, periode_json, resume, texte,
)
from .query_params import valeur_unique
from .schemas_chiffres import (
    DETAIL, ERREURS, PARAMS_PERIODE, absents_schema, montant, periode_schema,
    resume_schema,
)

#: (clé, famille, module lu, solde) dans l'ordre de la page.
CARTES = (
    ('devis_signes', 'ventes', 'ventes', False),
    ('ca_facture', 'ventes', 'ventes', False),
    ('devis_envoyes', 'ventes', 'ventes', False),
    ('pipeline', 'ventes', 'ventes', True),
    ('encaisse', 'argent', 'ventes', False),
    ('a_encaisser', 'argent', 'ventes', True),
    ('chantiers_en_cours', 'chantiers', 'installations', True),
)
#: Chiffre ouvrable en détail → (module lu, solde).
DETAILS = {cle: (module, solde) for cle, _f, module, solde in CARTES}
DETAILS['en_retard'] = ('ventes', True)
#: Une ancienneté de créance s'ouvre aussi : ``retard_<tranche>``.
RETARDS = {f'retard_{cle}': cle for cle, _mini, _maxi in TRANCHES}
DETAILS.update(dict.fromkeys(RETARDS, ('ventes', True)))

MOTIFS = {'ventes': 'Votre rôle ne lit pas les ventes.',
          'installations': 'Votre rôle ne lit pas les chantiers.'}

#: Lignes servies dans les blocs « À traiter » et « Qui relancer ? » ; le
#: nombre, lui, est toujours le total.
LIGNES_BLOC = 50


def exiger_societe(user):
    """Un compte sans société ne lit rien (un superutilisateur sans société
    lirait sinon les factures de toutes)."""
    if not user.company_id:
        raise PermissionDenied('Accès refusé.')


def lit_les_relances(user):
    """La règle de la file des relances du CRM (``crm_voir``)."""
    from core.permissions import _user_has_or_legacy
    return _user_has_or_legacy(user, 'crm_voir')


def maintenant_iso():
    return timezone.localtime().replace(microsecond=0).isoformat()


def _cumul_par_jour(chiffre):
    """Encaissé cumulé, un point par jour où de l'argent est entré."""
    jours, cumul = {}, 0
    for ligne in chiffre.lignes:  # triées par date de paiement
        cumul += ligne.montant
        jours[ligne.date] = cumul
    return [{'jour': jour_iso(j), 'cumul': texte(c)} for j, c in jours.items()]


def _cartes(lecture, periode, comparaison, lisibles):
    """(cartes, chiffres encaissés de la période et de la comparaison)."""
    cartes, encaisses = [], {'periode': None, 'avant': None}
    for cle, famille, module, solde in CARTES:
        if not lisibles[module]:
            continue
        calcul = getattr(lecture, cle)
        chiffre = calcul() if solde else calcul(*periode)
        avant = None if solde or comparaison is None else calcul(*comparaison)
        carte = {
            'cle': cle, 'famille': famille, **resume(chiffre),
            'base': chiffre.base, 'solde': solde,
            'avant': resume(avant) if avant else None}
        if cle == 'a_encaisser':
            carte['en_retard'] = resume(lecture.en_retard())
        if cle == 'encaisse':
            encaisses = {'periode': chiffre, 'avant': avant}
        cartes.append(carte)
    return cartes, encaisses


def _qui_relancer(lecture):
    clients = lecture.qui_relancer()
    telephones = getattr(lecture.user, 'can_view_client_pii', False)
    return {
        'nb_clients': len(clients),
        'montant': texte(lecture.en_retard().montant),
        'lignes': [{
            'client_id': e['client'].pk,
            'client': f"{e['client'].nom} {e['client'].prenom or ''}".strip(),
            'telephone': (e['client'].telephone or None) if telephones else None,
            'jours_retard': e['jours'], 'montant': texte(e['montant']),
        } for e in clients[:LIGNES_BLOC]],
    }


def _expirants(lecture):
    chiffre = lecture.devis_expirants()
    return {**resume(chiffre), 'base': chiffre.base, 'lignes': [{
        'id': li.id, 'reference': li.reference, 'client': li.client,
        'expire_le': jour_iso(li.date), 'montant': texte(li.montant),
    } for li in chiffre.lignes[:LIGNES_BLOC]]}


def _approbations(company):
    """Les demandes de l'écran Approbations (ouvert à tout compte interne),
    sans leur montant : une estimation d'achat ne sort jamais ici."""
    from .approbations import _SOURCE_LOADERS, _enrichir_urgence, _trier_items
    items = []
    for charger in _SOURCE_LOADERS.values():
        items.extend(charger(company))
    _trier_items(_enrichir_urgence(items, company), 'urgence')
    return {'nombre': len(items), 'lignes': [{
        'source': it['source'], 'id': it['id'], 'titre': it['libelle'],
        'en_retard': it['en_retard']} for it in items[:LIGNES_BLOC]]}


def _relances(lecture):
    """La file de relances du CRM, dans la portée du compte."""
    from apps.crm.selectors import relance_etapes_dues
    return {'en_retard': relance_etapes_dues(
        lecture.company, lecture.user, scope='overdue',
        today=lecture.aujourdhui).count()}


_REPONSE = inline_serializer('RegardMatin', {
    'periode': periode_schema('RegardMatinPeriode'),
    'comparaison': periode_schema('RegardMatinComparaison', allow_null=True),
    'aujourdhui': s.DateField(),
    'calcule_le': s.DateTimeField(),
    'portee': s.ChoiceField(choices=['societe', 'equipe', 'soi']),
    'chiffres': inline_serializer('RegardMatinChiffre', {
        'cle': s.CharField(), 'famille': s.CharField(),
        'nombre': s.IntegerField(), 'montant': montant(allow_null=True),
        'base': s.CharField(allow_null=True), 'solde': s.BooleanField(),
        'avant': resume_schema('RegardMatinAvant', allow_null=True),
        'en_retard': resume_schema('RegardMatinEnRetard', required=False),
    }, many=True),
    'absents': absents_schema('RegardMatinAbsent'),
    'encaisse_cumule': inline_serializer('RegardMatinCumule', {
        nom: inline_serializer(f'RegardMatinCumule{nom.title()}', {
            'jour': s.DateField(), 'cumul': montant()}, many=True)
        for nom in ('periode', 'avant')}, allow_null=True),
    'tranches': inline_serializer('RegardMatinTranche', {
        'cle': s.CharField(), 'nombre': s.IntegerField(),
        'montant': montant()}, many=True, allow_null=True),
    'qui_relancer': inline_serializer('RegardMatinRelancer', {
        'nb_clients': s.IntegerField(), 'montant': montant(),
        'lignes': inline_serializer('RegardMatinRelancerLigne', {
            'client_id': s.IntegerField(), 'client': s.CharField(),
            'telephone': s.CharField(allow_null=True),
            'jours_retard': s.IntegerField(), 'montant': montant(),
        }, many=True)}, allow_null=True),
    'a_traiter': inline_serializer('RegardMatinATraiter', {
        'devis_expirants': inline_serializer('RegardMatinExpirants', {
            'nombre': s.IntegerField(), 'montant': montant(),
            'base': s.CharField(),
            'lignes': inline_serializer('RegardMatinExpirant', {
                'id': s.IntegerField(), 'reference': s.CharField(),
                'client': s.CharField(), 'expire_le': s.DateField(),
                'montant': montant()}, many=True)}, allow_null=True),
        'approbations': inline_serializer('RegardMatinApprobations', {
            'nombre': s.IntegerField(),
            'lignes': inline_serializer('RegardMatinApprobation', {
                'source': s.CharField(), 'id': s.IntegerField(),
                'titre': s.CharField(), 'en_retard': s.BooleanField(),
            }, many=True)}),
        'relances': inline_serializer('RegardMatinRelances', {
            'en_retard': s.IntegerField()}, allow_null=True)}),
})


@extend_schema(parameters=PARAMS_PERIODE, responses={200: _REPONSE, **ERREURS})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def regard_du_matin(request):
    """Les sept chiffres, « Qui relancer ? » et « À traiter »."""
    user = request.user
    exiger_societe(user)
    lecture = Lecture(user)
    periode, comparaison = lire_periode(request, lecture.aujourdhui)
    lisibles = {module: peut_lire_module(user, module) for module in MOTIFS}
    ventes = lisibles['ventes']
    cartes, encaisses = _cartes(lecture, periode, comparaison, lisibles)
    return Response({
        'periode': periode_json(periode),
        'comparaison': periode_json(comparaison),
        'aujourdhui': lecture.aujourdhui.isoformat(),
        'calcule_le': maintenant_iso(),
        'portee': lecture.portee,
        'chiffres': cartes,
        'absents': [{'cle': cle, 'motif': MOTIFS[module]}
                    for cle, _f, module, _s in CARTES if not lisibles[module]],
        'encaisse_cumule': {
            nom: _cumul_par_jour(chiffre) if chiffre else []
            for nom, chiffre in encaisses.items()} if ventes else None,
        'tranches': [{'cle': t.cle, **resume(t)}
                     for t in lecture.tranches()] if ventes else None,
        'qui_relancer': _qui_relancer(lecture) if ventes else None,
        'a_traiter': {
            'devis_expirants': _expirants(lecture) if ventes else None,
            'approbations': _approbations(lecture.company),
            'relances': _relances(lecture) if lit_les_relances(user) else None,
        },
    })


def lire_cle(request, cles):
    """``?chiffre=`` : une des ``cles``, sinon 400 nommé."""
    cle = valeur_unique(request, 'chiffre')
    if cle not in cles:
        raise ValidationError({'chiffre': (
            'Chiffre inconnu. Valeurs admises : %s.' % ', '.join(cles))})
    return cle


@extend_schema(
    parameters=[OpenApiParameter('chiffre', OpenApiTypes.STR, required=True,
                                 enum=list(DETAILS)), *PARAMS_PERIODE],
    responses={200: DETAIL, **ERREURS})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def regard_du_matin_detail(request):
    """Les lignes derrière un chiffre : même période, même portée, même somme.
    Un solde se lit aujourd'hui, la période ne le change pas."""
    user = request.user
    exiger_societe(user)
    cle = lire_cle(request, DETAILS)
    module, solde = DETAILS[cle]
    if not peut_lire_module(user, module):
        raise PermissionDenied(MOTIFS[module])
    lecture = Lecture(user)
    periode, _comparaison = lire_periode(request, lecture.aujourdhui)
    if cle in RETARDS:
        tranche = next(t for t in lecture.tranches() if t.cle == RETARDS[cle])
        return Response(detail_json(tranche))
    calcul = getattr(lecture, cle)
    return Response(detail_json(calcul() if solde else calcul(*periode)))
