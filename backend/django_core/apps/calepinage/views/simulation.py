"""Les ``@action`` de SIMULATION du calepinage — CAL139 (pertes sourcées).

POURQUOI CE FICHIER EST À PART DE ``views/calepinages.py``
----------------------------------------------------------
Même discipline que ``views/equipements.py`` (CAL243) et ``views/export_csv.py``
(CAL144) : d'autres lanes ``backend/calepinage-*`` écrivent dans
``views/calepinages.py``. L'action vit donc dans SON fichier et est RATTACHÉE
au ``CalepinageViewSet`` par affectation d'attribut de classe, avec une seule
ligne d'import additive dans ``urls.py`` — qui doit s'exécuter AVANT
``router.register`` pour que le routeur la découvre.

UNE SEULE FORME D'URL (CAL233) : ces actions sont servies sous
``/api/django/calepinage/calepinages/<pk>/…``, comme tout le reste de l'objet
métier. La société vient du serveur (``get_object()`` borné par le queryset du
viewset : un calepinage d'une autre société est INTROUVABLE, jamais
« interdit »), et chaque action déclare SA garde.
"""
from __future__ import annotations

import logging

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from ..permissions import PeutGererCalepinage, PeutVoirCalepinage
from ..serializers import forme_reponse
from ..serializers_pertes import (
    PertesCalepinageSerializer, PostesDePertesSerializer,
)
from ..services.batterie_du_devis import a_refaire_a_la_main
from ..services.chaine_pertes import MeteoIndecise
from ..services.pertes import CATALOGUE, CLES_SOCIETE_PAR_POSTE, PertesInvalides, postes_du_calepinage
# Renommé à l'import : l'ACTION doit s'appeler ``enregistrer_pertes`` (le
# routeur DRF fige le nom de la méthode AU MOMENT de la décoration, dans
# ``MethodMapper`` — le renommer après coup ne changerait rien), donc le
# service ne peut pas garder ce nom ici. Même patron que ``views/export_csv``.
from ..services.pertes import enregistrer_pertes as persister_pertes
from ..services.simulation import (
    DETAIL_DEJA_CALCULE, SimulationRefusee, construire_contexte,
    empreinte_deja_calculee, fichier_meteo_depose, rafraichir_empreinte_pose,
    verifier_simulable,
)
from ..services.simulation import CLE_SIMULATION as CLE_ENTETE_SIMULATION
from .calepinages import CalepinageViewSet

__all__ = ['accuse_de_simulation', 'enregistrer_pertes', 'pertes',
           'publication_des_pertes', 'simuler']

#: Le corps du 200 quand rien n'a été recalculé : la date du calcul EXISTANT,
#: jamais une date fabriquée (contrat ``exemple_deja_calcule``).
CLE_DEJA_CALCULE = 'deja_calcule'

logger = logging.getLogger(__name__)

#: Lot 69 — la préparation a échoué sur une erreur non prévue : la phrase nomme
#: la conception en cause et le geste à faire, jamais un numéro d'erreur.
MOTIF_PREPARATION_IMPOSSIBLE = (
    "La simulation de %s n'a pas pu être préparée : rouvrez sa conception "
    "dans l'atelier, vérifiez ses pans, enregistrez, puis relancez.")

#: Lot 69 — la mise en file a échoué : rien n'a été calculé.
MOTIF_FILE_INJOIGNABLE = (
    "La simulation n'a pas pu être lancée : le service de calcul en arrière-"
    "plan ne répond pas. Réessayez dans un instant ; si cela se reproduit, "
    "prévenez votre administrateur.")


def publication_des_pertes(calepinage):
    """Le bloc publié : les postes, leur somme, et le catalogue de référence.

    ``total_pct`` est la somme RÉELLEMENT additionnée des postes saisis —
    aucune perte n'est passée à PVGIS (ACAL329 : la chaîne de pertes applique
    chaque poste à l'irradiance nue). Aucun poste n'est complété : une liste
    vide reste vide.

    ACAL127 — ``simulable`` dit VRAI : la simulation ne dépend pas des postes
    saisis (la chaîne tourne sans eux et publie alors un P50 « borne haute »,
    D-ACAL-7). Une liste vide n'empêche donc rien : ``simulable`` vaut vrai
    et ``motif_non_simulable`` est vide.
    """
    from ..services.chaine_pertes import statuts_des_postes

    from ..selectors import parametres_de_societe

    postes = postes_du_calepinage(calepinage)
    total = sum(poste['pct'] for poste in postes)
    statuts = statuts_des_postes(postes, _cascade_fraiche(calepinage))
    societe = _societe_des_postes(
        parametres_de_societe(getattr(calepinage, 'company', None)).get('simulation'))
    return {
        'calepinage': calepinage.pk,
        'pertes': postes,
        # ACAL135 — chaque poste et SON STATUT (contrat calepinage_pertes.json)
        # lu sur la dernière cascade FRAÎCHE : appliqué, écarté par une
        # étape (nommée), hors chaîne, sans source, ou non simulé.
        'postes': [dict(poste, force=bool(poste.get('force')),
                        motif_force=poste.get('motif_force') or '',
                        **statuts.get(poste['poste'], {}))
                   for poste in postes],
        'total_pct': round(total, 3) if postes else None,
        'postes_non_sources': [poste['poste'] for poste in postes
                               if poste['source'] is None],
        'simulable': True,
        'motif_non_simulable': '',
        # ACAL979 — chaque ligne cite le réglage SOCIÉTÉ que la chaîne lit
        # quand le poste n'est pas saisi (`null` : le poste n'en a aucun).
        'catalogue': [dict(entree, societe=societe.get(entree['poste']))
                      for entree in CATALOGUE],
    }


def _valeur_lisible(cle, valeur):
    """ACAL979 — la valeur d'un réglage en mots : libellé français d'un
    ``enum`` (ACAL964), nombre à la virgule et son unité, « valeurs saisies »
    pour une table — jamais une valeur inventée."""
    from ..services.parametres_cles import SECTION_SIMULATION, libelles_de_cle, registre

    if isinstance(valeur, (dict, list, tuple, set)):
        return 'valeurs saisies'  # R3-05 : une table n'est pas hachable
    libelle = libelles_de_cle(SECTION_SIMULATION, cle).get(valeur)
    if libelle:
        return libelle
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        return 'valeurs saisies'
    unite = (registre(SECTION_SIMULATION).get(cle) or ('', '', ''))[1]
    texte = ('%g' % valeur).replace('.', ',')
    return f'{texte} {unite}'.strip()


def _societe_des_postes(reglages):
    """ACAL979 — ``{poste: {cles, renseigne, resume, source}}`` d'après
    ``CLES_SOCIETE_PAR_POSTE`` et les réglages « simulation » de la société.
    Un réglage compte s'il a une valeur ET une source (même règle que
    ``etapes.reglage``)."""
    publie = {}
    for poste, cles in CLES_SOCIETE_PAR_POSTE.items():
        parties, source = [], None
        for cle, court in cles:
            saisie = (reglages or {}).get(cle)
            if not isinstance(saisie, dict) or saisie.get('valeur') is None or not saisie.get('source'):
                continue
            valeur = _valeur_lisible(cle, saisie['valeur'])
            parties.append(f'{court} = {valeur}' if court else valeur)
            source = source or saisie['source']
        publie[poste] = {'cles': [cle for cle, _ in cles], 'renseigne': bool(parties),
                         'resume': ', '.join(parties), 'source': source}
    return publie


def _cascade_fraiche(calepinage):
    """ACAL135 — la cascade de la DERNIÈRE simulation, si elle est FRAÎCHE
    (même verdict que ``GET resultat/``), sinon ``None``. Un objet qui n'est
    pas un calepinage enregistré n'a pas de simulation servie."""
    if (getattr(calepinage, 'pk', None) is None
            or not hasattr(type(calepinage), '_meta')):
        return None
    from ..selectors import resultat_servi

    servi = resultat_servi(calepinage)
    if servi.get('simulation_perimee'):
        return None
    cascade = servi.get('cascade')
    return cascade if isinstance(cascade, dict) else None


@extend_schema(responses={200: PertesCalepinageSerializer})
@action(detail=True, methods=['get'], url_path='pertes',
        permission_classes=[PeutVoirCalepinage])
def pertes(self, request, pk=None):
    """CAL139 — ``GET /calepinages/<pk>/pertes/`` : les postes et leur somme.

    Lecture PURE. Le catalogue de référence accompagne la réponse pour que
    l'écran puisse proposer les postes PVsyst sans en inventer la valeur.
    """
    return Response(publication_des_pertes(self.get_object()))


@extend_schema(request=PostesDePertesSerializer,
               responses={200: PertesCalepinageSerializer})
@action(detail=True, methods=['post'], url_path='enregistrer-pertes',
        permission_classes=[PeutGererCalepinage],
        parser_classes=[JSONParser])  # liste d'objets : un formulaire n'en a pas
def enregistrer_pertes(self, request, pk=None):
    """CAL139 — ``POST /calepinages/<pk>/enregistrer-pertes/``.

    Le corps porte ``{pertes: [{poste, libelle, pct, source, mensuel}]}``.
    Un refus est rendu 400 EN NOMMANT le poste fautif (règle fondateur du
    08/09/2026 : jamais un « non enregistré » générique).
    """
    calepinage = self.get_object()
    corps = request.data if isinstance(request.data, dict) else {}
    # ACAL135 — le contrat nomme la liste ``postes`` ; ``pertes`` reste lu.
    saisie = corps.get('postes') if 'postes' in corps else corps.get('pertes')
    try:
        persister_pertes(calepinage, saisie, user=request.user)
    except PertesInvalides as refus:
        return Response({refus.champ or 'pertes': [str(refus)]},
                        status=(status.HTTP_409_CONFLICT if refus.etat
                                else status.HTTP_400_BAD_REQUEST))
    return Response(publication_des_pertes(calepinage))


def accuse_de_simulation(job):
    """Le 202 de la simulation — clé pour clé l'accusé du kind ``calepinage``.

    ``nature`` est ce qui discrimine une simulation d'un calcul de pose dans
    le MÊME kind (D-CALX 12) : c'est elle, jamais un second kind, qui permet à
    ``GET moteur/resultat/<job_id>/`` de continuer à répondre.
    """
    from ..tasks import NATURE_SIMULATION

    return {
        'job_id': job.pk,
        'kind': job.kind,
        'nature': NATURE_SIMULATION,
        'statut': job.statut,
        'progress_pct': job.progress_pct,
        'message_erreur': job.message_erreur or '',
        'resultat': None,
        'detail': ('Simulation lancée en tâche de fond : suivez-la sur '
                   '/api/django/calepinage/moteur/resultat/%s/.' % job.pk),
    }


def _forme_simulation():
    """YAPIC6/PACT7 — la forme DÉCLARÉE du 202, tirée du contrat CALX4."""
    return inline_serializer('CalepinageSimulationAccuse', {
        'job_id': serializers.IntegerField(),
        'kind': serializers.CharField(),
        'nature': serializers.CharField(),
        'statut': serializers.CharField(),
        'progress_pct': serializers.IntegerField(),
        'message_erreur': serializers.CharField(allow_blank=True),
        'resultat': serializers.DictField(allow_null=True),
        'detail': serializers.CharField(),
    })


@extend_schema(
    request=inline_serializer('CalepinageSimulerCorps', {
        'forcer': serializers.BooleanField(required=False),
        'variante_id': serializers.IntegerField(required=False)}),
    responses={
        200: forme_reponse(
            'CalepinageSimulationDejaCalculee', 'calcule_le', 'hash_entree',
            deja_calcule=serializers.BooleanField(),
            detail=serializers.CharField()),
        202: _forme_simulation()})
@action(detail=True, methods=['post'], url_path='simuler',
        permission_classes=[PeutGererCalepinage])
def simuler(self, request, pk=None):
    """CALX5 — ``POST /calepinages/<pk>/simuler/`` : lance LA simulation.

    Corps facultatif : ``{forcer: true}`` relance le calcul même si les
    entrées n'ont pas bougé.

    * **202** — le travail est parti en tâche de fond (kind ``calepinage``,
      ``nature`` = ``simulation``), à suivre sur ``moteur/resultat/<job_id>/`` ;
    * **200** — ``forcer`` absent et empreinte inchangée : aucun recalcul, la
      date du calcul existant est rendue (sauf un résultat rangé sans la batterie du devis lié) ;
    * **409** — refus NOMMANT le réglage ou le champ fautif (règle fondateur :
      jamais un « non enregistré » générique) : mode météo, pan équipé,
      épingle du site, températures saisies (ACAL126), variante sans
      conception, conception impossible à préparer ;
    * **503** — la tâche de fond n'a pas pu être mise en file, dit en clair.
    """
    from ..tasks import NATURE_SIMULATION, soumettre_sur_calepinage
    from ..tasks import simuler_calepinage as tache_de_simulation

    calepinage = self.get_object()  # borné société par get_queryset
    # ACON85 — un calepinage FIGÉ (devis accepté, archivé) ne se re-simule
    # pas : 409 au motif de ventes (verrou ACAL43). Envoyé : permis.
    from ..services.verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(calepinage, champ='simulation')
    corps = request.data if isinstance(request.data, dict) else {}
    forcer = bool(corps.get('forcer'))
    # ACAL112 (D-ACAL-17) — ``variante_id`` facultatif : la variante du MÊME
    # calepinage est simulée SUR SA conception, le résultat est écrit SUR LA
    # VARIANTE (Calepinage.resultat intact). Absente, étrangère ou d'un autre
    # calepinage ⇒ 404, même message qu'un id absent (aucun oracle).
    variante = None
    if corps.get('variante_id') not in (None, ''):
        from .. import selectors as cal_selectors

        try:
            variante_pk = int(corps.get('variante_id'))
        except (TypeError, ValueError):
            variante_pk = None
        variante = (cal_selectors.variantes(calepinage)
                    .filter(pk=variante_pk).first()
                    if variante_pk is not None else None)
        if variante is None:
            return Response({'detail': 'Introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        if not isinstance(variante.roof_layout, dict) \
                or not variante.roof_layout:
            # Lot 2 critique #18 — refus nommé AVANT la file : sans
            # conception, ``layout=None`` aurait évalué celle du calepinage.
            return Response(
                {'variante': ["La variante n'a pas de conception : "
                              "dessinez-la avant de la simuler."]},
                status=status.HTTP_409_CONFLICT)

    # ACAL126 — LES REFUS NOMMÉS D'ABORD, par les MÊMES fonctions que la
    # simulation (mode météo, pan équipé, épingle, températures saisies) :
    # 400 immédiat plutôt qu'une tâche de fond vouée à l'échec. Puis
    # L'EMPREINTE : relancer une tâche pour apprendre que rien n'a bougé
    # coûterait un worker et une minute pour rien.
    try:
        contexte, meta = construire_contexte(
            calepinage,
            layout=(variante.roof_layout if variante is not None else None))
        verifier_simulable(contexte, meta,
                           fichier_depose=fichier_meteo_depose(calepinage))
    except (SimulationRefusee, MeteoIndecise) as refus:
        # ERR-ENF11-FUZZ-CALEPINAGE — réglage ou conception pas prêts (mode
        # météo, pan équipé, épingle, températures) : le corps est bien formé,
        # c'est l'ÉTAT du calepinage qui empêche — 409, même corps nommé.
        corps = {refus.champ or 'simulation': [refus.motif]}
        if getattr(refus, 'manquants', None):  # ACAL940 — TOUS les manques, en une fois
            corps['manquants'] = refus.manquants
        return Response(corps, status=status.HTTP_409_CONFLICT)
    except Exception:  # lot 69 — jamais une page d'erreur à la place d'une phrase
        logger.exception('simuler/ : préparation impossible (calepinage #%s)',
                         calepinage.pk)
        cle, qui = (('variante', 'la variante « %s »' % variante.nom)
                    if variante is not None else ('simulation', 'ce calepinage'))
        return Response({cle: [MOTIF_PREPARATION_IMPOSSIBLE % qui]},
                        status=status.HTTP_409_CONFLICT)
    porteur = variante if variante is not None else calepinage
    entete = (porteur.resultat or {}).get(CLE_ENTETE_SIMULATION) \
        if isinstance(porteur.resultat, dict) else None
    entete = entete if isinstance(entete, dict) else {}
    # Lot 22 (reprise R62) — LA garde du service : un résultat rangé comme
    # une année sur un fichier météo court se recalcule à la relance.
    # P94-02 — et un résultat rangé sans la batterie du devis la compte à la relance.
    forcer = forcer or a_refaire_a_la_main(porteur.resultat, contexte)
    if not forcer and empreinte_deja_calculee(porteur, meta['hash_entree']):
        # ACAL2070 (reprise) — la pose a pu changer sans toucher l'entrée :
        # la clé qui nomme la pose simulée suit, pour que la liste la serve.
        rafraichir_empreinte_pose(calepinage, variante)
        return Response({
            CLE_DEJA_CALCULE: True,
            'calcule_le': entete.get('calcule_le'),
            'hash_entree': meta['hash_entree'],
            'detail': DETAIL_DEJA_CALCULE,
        })
    from ..services.simulation_auto import par_le_moteur, soumettre_relance_du_moteur

    try:
        if variante is None and par_le_moteur(calepinage):
            # ACAL2019 — niveau 15 : « Relancer le moteur » (relance forcée du moteur unique,
            # qui simule la pose) ; le 202 garde sa forme, l'identifiant est celui de son job.
            job = soumettre_relance_du_moteur(calepinage, user=request.user, hash_entree=meta['hash_entree'],
                                              forcer=forcer)
            return Response(accuse_de_simulation(job), status=status.HTTP_202_ACCEPTED)

        job = soumettre_sur_calepinage(
            tache_de_simulation,
            company=calepinage.company, user=request.user,
            calepinage_id=calepinage.pk, nature=NATURE_SIMULATION,
            forcer=forcer,
            variante_id=(variante.pk if variante is not None else None))
    except Exception:  # lot 69 — file injoignable : le job est déjà marqué en échec
        logger.exception('simuler/ : mise en file impossible (calepinage #%s)',
                         calepinage.pk)
        return Response({'detail': MOTIF_FILE_INJOIGNABLE},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE)
    accuse = accuse_de_simulation(job)
    if variante is not None:
        accuse['variante_id'] = variante.pk
        accuse['detail'] = (
            'Simulation de la variante %s lancée : le résultat sera écrit sur '
            'la variante, le résultat du calepinage reste intact.'
            % variante.pk)
    return Response(accuse, status=status.HTTP_202_ACCEPTED)


# Rattachement au viewset PIVOT — voir la docstring du module.
CalepinageViewSet.pertes = pertes
CalepinageViewSet.enregistrer_pertes = enregistrer_pertes
CalepinageViewSet.simuler = simuler
