"""SPL135 — l'édition du devis (``atomic``, ``replace-lines``,
``perform_update`` et leurs gardes), déplacement pur depuis
``views/devis.py`` : corps octet-identiques, routes inchangées.

``DevisEditionActionsMixin`` se place AVANT ``CompanyScopedModelViewSet``
dans les bases de ``DevisViewSet`` : le ``super().perform_update(serializer)``
sans argument garde la même chaîne MRO. Les imports function-locaux des corps
restent dans les corps (les ``mock.patch`` ``apps.ventes.services.*``
n'interceptent qu'ainsi).
"""
import copy
from decimal import Decimal

from drf_spectacular.utils import extend_schema
from . import openapi_docs as D
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from ..models import Devis
from ..serializers import DevisSerializer, DevisWriteSerializer
from authentication.permissions import IsResponsableOrAdmin
from apps.roles.permissions import DroitDeLaGrille
from ..utils.company_settings import create_numbered
from .devis_gardes import (
    _refus_modifiabilite,
    _reponse_non_modifiable,
    _refus_verrou,
)
# QJR73 — L'ÉCRIVAIN UNIQUE DES LIGNES N'EST PLUS UNE MÉTHODE DE CE VIEWSET.
# `_replace_lines_atomic` vivait ici, donc hors d'atteinte de tout autre
# appelant, alors que les tests le décrivent comme « le SEUL chemin d'écriture »
# des lignes. Son corps est parti TEL QUEL dans `domain/lignes.remplacer_lignes`
# (dédenté, `self` retiré, pas une ligne de logique touchée).
# QJR93 (M5, bascule 1/5) — CE FICHIER N'APPELLE PLUS `remplacer_lignes`.
# `atomic` et `replace-lines` recopiaient la MÊME paire de gestes (écrire les
# lignes sous transaction, puis rafraîchir les quatre études hors transaction),
# chacun avec son propre commentaire de dix lignes expliquant l'autre. Les deux
# passent désormais par `domain/pipeline.appliquer` — le mode `ecrire` pour la
# première moitié, le mode `rafraichir` pour la seconde — donc par LE MÊME
# écrivain et LE MÊME ordonnancement que les quatre autres origines de devis.
# Les frontières de transaction n'ont pas bougé d'une ligne : les réponses des
# endpoints sont inchangées à l'octet.
from ..domain.pipeline import (
    MODE_ECRIRE, MODE_RAFRAICHIR, ORIGINE_ECRAN, IntentionDevis, appliquer,
)
import re
import logging

logger = logging.getLogger(__name__)


_RE_PRODUIT_INCONNU = re.compile(r'^Produit \d+ inconnu\.$')


def _produit_inconnu(exc):
    """Vrai pour le refus « Produit N inconnu. » de ``domain/lignes`` (id bien
    formé qui ne désigne aucun article de la société ni du catalogue global)."""
    return bool(_RE_PRODUIT_INCONNU.match(str(exc)))


def _garde_kwh_declare(devis):
    """ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES (décision fondateur 30/09/2026)
    — un kWh mensuel déclaré que les factures du MÊME dossier contredisent
    (facture au barème ÷ facture déclarée hors [0,5 ; 2]) REFUSE
    l'enregistrement : 400 ``{detail, code}``, jamais un chiffrage
    silencieux. Partagée par ``/atomic`` (sous sa transaction, rien n'est
    créé) et ``replace-lines`` (ADEV27 : sous sa transaction aussi, après
    l'écriture de l'en-tête et de l'étude entrants — rien n'est écrit)."""
    from rest_framework.exceptions import ValidationError
    from ..etude_horaire import controle_kwh_declare_du_devis
    from ..horaire.conso import CODE_KWH_INCOHERENT, MESSAGE_KWH_INCOHERENT
    controle = controle_kwh_declare_du_devis(devis)
    if controle is not None and not controle['coherent']:
        raise ValidationError({'detail': MESSAGE_KWH_INCOHERENT,
                               'code': CODE_KWH_INCOHERENT})


def _valider_etude_ecran(etude_in):
    """QJR544 — pré-validation des CHOIX d'écran (``etude_params`` clés
    ECRAN) avant toute écriture, partagée par ``/atomic`` et
    ``replace-lines`` : un refus pointe ``etude_params`` et n'écrit rien."""
    from rest_framework.exceptions import ValidationError
    from ..domain.etude_schema import ECRAN, fusionner
    if etude_in is None:
        return
    if not isinstance(etude_in, dict):
        raise ValidationError({'etude_params': "Objet {clé: valeur} attendu."})
    try:
        fusionner({}, proprietaire=ECRAN, **etude_in)
    except (ValueError, TypeError) as exc:
        raise ValidationError({'etude_params': str(exc)})


def _lire_corps_replace_lines(devis, request):
    """Valide le corps de ``replace-lines`` AVANT toute écriture : renvoie
    ``(entrees, None)`` — ``entrees`` = (lignes, en-tête validé ou None,
    choix d'écran) — ou ``(None, réponse 400)``."""
    # api-fuzz — ``null``, une liste ou un nombre en corps : 400, pas
    # ``AttributeError`` (500) sur ``request.data.get``.
    if not isinstance(request.data, dict):
        return None, Response({'detail': 'Corps JSON objet attendu.'},
                              status=status.HTTP_400_BAD_REQUEST)
    lignes_in = request.data.get('lignes')
    if not isinstance(lignes_in, list):
        return None, Response({'detail': 'Champ « lignes » requis (liste).'},
                              status=status.HTTP_400_BAD_REQUEST)
    # QJR204 — ALIGNÉ SUR ``/atomic``, QUI REFUSE DÉJÀ L'ENSEMBLE VIDE.
    # Cet endpoint SUPPRIME puis recrée : une liste VIDE effaçait toutes
    # les lignes d'un devis brouillon/envoyé et répondait 200. Vérifié
    # avant d'en faire un refus : aucun flux légitime de « tout vider »
    # n'existe (``ventesApi.replaceLignesDevis`` est l'unique appelant de
    # production et l'écran n'offre aucun geste de ce genre). L'écrivain
    # unique du domaine porte la même garde, pour les chemins non-HTTP.
    if not lignes_in:
        from ..domain.lignes import MSG_REMPLACEMENT_VIDE
        return None, Response({'detail': MSG_REMPLACEMENT_VIDE},
                              status=status.HTTP_400_BAD_REQUEST)
    # QJR544 (contrat QJR504, devis_replace_lines_entete.json) — UNE
    # transaction pour l'édition entière : en-tête + lignes + choix
    # d'écran. ``entete`` et ``etude_params`` sont OPTIONNELS : sans eux,
    # comportement identique à l'octet. ``statut`` dans l'en-tête est
    # IGNORÉ (QJR541). Tout est VALIDÉ avant la première écriture.
    entete_in = request.data.get('entete')
    etude_in = request.data.get('etude_params')
    entete_ser = None
    if entete_in is not None:
        if not isinstance(entete_in, dict):
            return None, Response({'detail': 'Champ « entete » : objet attendu.'},
                                  status=status.HTTP_400_BAD_REQUEST)
        entete = {k: v for k, v in entete_in.items()
                  if k not in ('statut', 'company')}
        entete_ser = DevisWriteSerializer(  # AGNR50 : hors périmètre (AGNR49)
            devis, data=entete, partial=True, context={'ttc_apres_lignes': True})
        entete_ser.is_valid(raise_exception=True)
        _gardes_mise_a_jour(devis, entete_ser.validated_data,
                            request.user, t17=False, request=request)
    _valider_etude_ecran(etude_in)
    return (lignes_in, entete_ser, etude_in), None


def _garde_devis_final(devis, etude_in, deja_rangee=False):
    """ADNV33 — « Devis final » NOUVELLEMENT posé par ``replace-lines`` ou
    ``/atomic`` suit le refus du PATCH ``etude-params`` (``refus_devis_final``,
    409 ``{detail, field}``). Une case déjà rangée renvoyée telle quelle
    (restauration d'une version) n'est pas refusée."""
    if (etude_in or {}).get('devis_final') is not True or deja_rangee:
        return
    from core.conflit_etat import ConflitEtat
    from .devis_pdf import refus_devis_final
    motif = refus_devis_final(devis)
    if motif:
        raise ConflitEtat({'detail': motif, 'field': 'devis_final'})


def _cle_reprise_verrou(request, pk):
    """ERR-AGNR-VERROU-DEVIS-NEUF — clé d'idempotence DÉRIVÉE d'un
    ``replace-lines`` porteur du jeton QJR545 : même utilisateur, même devis,
    même corps (jeton compris) = le même geste renvoyé. Un autre utilisateur,
    ou un autre contenu, n'a jamais cette clé : il passe par le verrou (409).
    ``None`` sans jeton (« Enregistrer quand même », Copilote)."""
    import hashlib
    import json
    donnees = request.data
    if not isinstance(donnees, dict) or not donnees.get('expected_updated_at'):
        return None
    empreinte = json.dumps([getattr(request.user, 'pk', None), str(pk), donnees],
                           default=str, sort_keys=True)
    return 'verrou-' + hashlib.sha256(empreinte.encode('utf-8')).hexdigest()


def _gardes_mise_a_jour(instance, validated_data, user, *, t17=True,
                        request=None):
    """QJR544 — les gardes d'une mise à jour d'en-tête, en UN point (PATCH
    ``perform_update`` et ``replace-lines`` avec ``entete``) :

    * QJR521 — un devis remplacé / archivé ne se réactive jamais (409) ;
    * ASUP54 — un devis ACCEPTÉ ne se désactive pas (409, révision seule) ;
    * QJR516 — prédicat de modifiabilité (geste ENTETE), {'statut'} et
      l'exception « désactivation seule » conservés — 409 (refus d'état,
      CI #997), plus 400 ;
    * ERR8 — lead / client d'une autre société refusés ;
    * QJR539 (``t17``) — correction d'un ENVOYÉ : une remise globale ENTRANTE
      plus profonde au-dessus du seuil n'est plus couverte par l'approbation
      d'avant (409 {'statut'}, CI #997 fuzz). ``replace-lines`` passe ``t17=False`` et juge
      APRÈS l'écriture des lignes, dans sa transaction.

    Passe-outre du directeur (03/12/2026) — avec ``request``, le gel
    QJR516 d'un devis ACTIF accepté / refusé / expiré est marqué pour un
    Directeur et franchi avec l'en-tête (l'en-tête se corrige sur place).
    QJR521 (réactivation d'un remplacé) et ASUP54 (désactiver un accepté :
    il deviendrait une version inactive, qui ne se réactive plus) ne
    s'ouvrent PAS.

    Lit le statut, ne l'écrit jamais (règle #4)."""
    from rest_framework.exceptions import ValidationError
    from core.conflit_etat import ConflitEtat
    if (instance.is_active is False
            and validated_data.get('is_active') is True):
        # CI #997 (3) — corps conforme, devis REMPLACÉ : refus d'état, 409.
        raise ConflitEtat({
            'is_active': 'Un devis remplacé ou archivé ne se réactive pas.'})
    if (instance.statut == 'accepte' and instance.is_active is True
            and validated_data.get('is_active') is False):
        # ASUP54 — un accepté ne sort du CA signé que par révision (service).
        raise ConflitEtat({'is_active': 'Devis accepté : il ne se désactive '
                                        'pas — révisez-le.'})
    from ..domain.modifiabilite import (
        ENTETE, effet_edition_passe_outre, marquer_refus_edition,
        passe_outre_edition, phrase_du_refus, verdict)
    if not verdict(instance, ENTETE)['modifiable']:
        nouveau_is_active = validated_data.get(
            'is_active', instance.is_active)
        only_deactivation = (
            nouveau_is_active is False and instance.is_active is True
            and set(validated_data.keys()) <= {'is_active'}
        )
        if not only_deactivation and not (
                request is not None
                and passe_outre_edition(instance, ENTETE, request)):
            # CI #997 — refus d'ÉTAT (corps conforme, devis figé) : 409,
            # même corps {'statut'} qu'avant (marqué pour le Directeur).
            corps = {'statut': phrase_du_refus(instance, (
                'Devis figé — révisez-le (reviser) pour le modifier.'))}
            if request is not None:
                corps = marquer_refus_edition(
                    corps, instance, request,
                    effet=effet_edition_passe_outre(instance, validated_data))
            raise ConflitEtat(corps)
    if (instance.statut == 'accepte' and 'echeancier' in validated_data
            and (validated_data['echeancier'] or []) != (instance.echeancier or [])):
        # APOD33 — l'en-tête ne contourne pas la règle des tranches facturées.
        from ..domain.modifiabilite import EcheancierRefuse, controler_echeancier_vente
        try:
            controler_echeancier_vente(
                instance, validated_data['echeancier'], passe_outre=True)
        except EcheancierRefuse as exc:
            erreur = ConflitEtat if exc.status == 409 else ValidationError
            raise erreur(exc.corps())
    company = getattr(user, 'company', None)
    if company is not None:
        lead = validated_data.get('lead')
        client = validated_data.get('client')
        if lead is not None and lead.company_id != company.id:
            raise ValidationError({'lead': 'Lead inconnu.'})
        if client is not None and client.company_id != company.id:
            raise ValidationError({'client': 'Client inconnu.'})
    if t17 and instance.statut == 'envoye':
        from ..services import (
            RemiseNonApprouvee, reverifier_remise_apres_correction)
        from ..domain.tarification import profondeur_remise_effective
        try:
            reverifier_remise_apres_correction(
                instance, user, avant=profondeur_remise_effective(instance),
                remise_globale=validated_data.get(
                    'remise_globale', instance.remise_globale))
        except RemiseNonApprouvee as erreur:
            # CI #997 fuzz — la profondeur APPROUVÉE est un état du devis :
            # 409, corps {'statut'} inchangé (plus 400).
            raise ConflitEtat({'statut': erreur.message})


#: ADEV26 (C-ADEV-035) — les champs d'en-tête qu'une étude LIT (marché,
#: dossier lead/client → factures/profil/ville, prix → économies/payback).
#: Un PATCH qui n'en change AUCUN ne relance pas les quatre études : sur un
#: ENVOYÉ, un enregistrement « sans rien toucher » réécrivait ``ville_calcul``,
#: ``dimensionnement``, ``etude_horaire``… sans la moindre trace.
#: ``date_validite``, ``note``, ``echeancier``… n'en font pas partie.
_ENTREES_ETUDE_ENTETE = (
    'mode_installation', 'lead', 'client', 'taux_tva', 'remise_globale',
    'devise', 'taux_change', 'prix_cible_kwc',
)


def _cle_comparable(valeur):
    """Une FK compare par pk, un scalaire par valeur (Decimal == Decimal)."""
    return getattr(valeur, 'pk', valeur)


def _entrees_etude_changees(instance, validated_data):
    """ADEV26 — les entrées d'étude que ce PATCH CHANGE réellement (valeur
    entrante ≠ valeur en base). Un champ renvoyé à l'identique n'en est pas
    une : l'écran renvoie tout l'en-tête à chaque enregistrement."""
    return [
        champ for champ in _ENTREES_ETUDE_ENTETE
        if champ in validated_data
        and _cle_comparable(validated_data[champ])
        != _cle_comparable(getattr(instance, champ, None))
    ]


def _etude_en_base(devis):
    """``etude_params`` relu en BASE, sans le marqueur ``resync_apres_envoi``
    (que la trace elle-même pose)."""
    etude = (Devis.objects.filter(pk=devis.pk)
             .values_list('etude_params', flat=True).first()) or {}
    if not isinstance(etude, dict):
        return {}
    return {k: v for k, v in etude.items() if k != 'resync_apres_envoi'}


#: Les SEULS rôles de ligne (``core.product_roles.ROLES_DEVIS``) qu'aucune étude
#: ne lit. Liste d'EXCLUSION : un rôle absent d'ici — panneau, onduleur,
#: batterie, câble DC (paires MPPT), pompage, C&I, rôle inconnu ou ajouté
#: demain — compte comme une entrée d'étude. Dans le doute, on recalcule.
_ROLES_HORS_ETUDE = frozenset({
    'structure', 'structure_acier', 'structure_alu', 'socle', 'cable_terre',
    'smart_meter', 'wifi_dongle', 'accessoires', 'tableau', 'installation',
    'transport', 'suivi',
})

#: Ce que les moteurs lisent dans un LIBELLÉ à défaut de fiche : les grandeurs
#: (Wc, kW, kWh, V) et la phase. Le reste du libellé n'est qu'un texte.
_GRANDEURS_DU_LIBELLE = re.compile(r'\d+(?:[.,]\d+)?|mono|tri')


def _lignes_d_etude(devis):
    """Les lignes EN BASE telles que les études les lisent : ni prix, ni
    remise, ni TVA, ni texte ; les lignes hors étude n'y sont pas. L'ordre
    compte (le panneau du devis est celui de sa première ligne panneau)."""
    from ..domain.role_ligne import role_de_ligne
    lues = []
    for ligne in devis.lignes.select_related('produit').order_by('ordre', 'pk'):
        libelle = ligne.designation or ''
        role = role_de_ligne(ligne, libelle, devis=devis)
        if ligne.type_ligne != 'produit' or role in _ROLES_HORS_ETUDE:
            continue
        lues.append((
            role, ligne.produit_id, ligne.quantite, ligne.variante or '',
            bool(ligne.optionnelle), ligne.groupe_index,
            _GRANDEURS_DU_LIBELLE.findall(libelle.lower())))
    return lues


def _choix_etude_changes(avant, apres):
    """Vrai si l'écriture des choix d'écran a changé ``etude_params``. L'écran
    sur « Auto » renvoie ``recommended_option: null`` à chaque fois : effacer
    le conseil rangé par le SERVEUR (``recommended_option_auto``) n'est pas un
    choix, et le rafraîchissement le repose."""
    avant = {k: v for k, v in (avant or {}).items() if v is not None}
    apres = {k: v for k, v in (apres or {}).items() if v is not None}
    if avant.get('recommended_option_auto') and 'recommended_option' not in apres:
        avant.pop('recommended_option', None)
        avant.pop('recommended_option_auto')
    return avant != apres


def _hors_residentiel(devis):
    """Les empreintes C&I et pompage ne portent pas ce que leurs études lisent
    hors du devis (relevés du lead, mesures de visite), ni les prix des lignes
    (option C&I « avec batterie ») : hors résidentiel, on recalcule toujours."""
    mode = (devis.mode_installation or 'residentiel').strip().lower()
    return mode != 'residentiel'


def _photo_des_entrees(devis, entete_ser):
    """Avant l'écriture d'un ``replace-lines`` : ``(champs d'en-tête que le
    geste change, etude_params, lignes d'étude)``. L'en-tête suit LA règle du
    PATCH (:func:`_entrees_etude_changees`)."""
    entete = (_entrees_etude_changees(devis, entete_ser.validated_data)
              if entete_ser is not None else [])
    return entete, copy.deepcopy(devis.etude_params or {}), _lignes_d_etude(devis)


def _tracer_etude_reecrite(devis, user, activite):
    """ADEV26 — une étude d'un ENVOYÉ réellement ré-écrite : trace
    « Corrigé après envoi — étude » + marqueur ``resync_apres_envoi``. Si la
    fin de geste vient déjà de consigner une correction (en-tête…), l'étude
    est AJOUTÉE à son résumé : une seule ligne de chatter par clic."""
    if activite is not None:
        activite.new_value = '%s, étude' % (activite.new_value or '')
        activite.body = f'Corrigé après envoi — {activite.new_value}.'
        activite.save(update_fields=['new_value', 'body'])
        return activite
    from ..domain.modifiabilite import consigner_correction_apres_envoi
    return consigner_correction_apres_envoi(
        devis, user=user, objet='etude', resume='étude')


class _DevisModifie(APIException):
    """QJR545 — 409 ``{code: 'devis_modifie', detail, updated_at,
    updated_by_nom}`` : le devis a bougé depuis l'ouverture (verrou
    optimiste, contrat ``devis_verrou_edition.json``)."""
    status_code = status.HTTP_409_CONFLICT
    default_code = 'devis_modifie'

    def __init__(self, detail=None, code=None):
        super().__init__(detail, code)
        # DRF passe tout detail par ``_get_error_details`` qui met chaque
        # feuille en TEXTE : ``par_vous`` sortait en ``'False'`` (vrai en JS).
        # La charge du verrou est déjà un corps complet : servi tel quel.
        if isinstance(detail, dict):
            self.detail = dict(detail)


#: ATOT21 — le refus générique d'une écriture rejetée par la base : jamais
#: le texte de l'exception (``violates check constraint``, ``Failing row``…).
MSG_ECRITURE_REFUSEE = ('Enregistrement refusé : une quantité, un prix ou une '
                        'remise est hors bornes (0 à 100 % pour une remise, '
                        'positif ou nul et au plus 2 décimales pour un montant).')

#: api-fuzz-full 24/10 — ``DevisSerializer`` sert ``total_ht``/``total_tva``/
#: ``total_ttc`` en ``DecimalField(max_digits=10, decimal_places=2)`` : un devis
#: écrit au-delà (prix catalogue × quantité) levait ``InvalidOperation`` à
#: CHAQUE lecture (500), la création comprise, alors que le devis était commité.
_PLAFOND_TOTAL_SERVI = Decimal('99999999.995')


def _garde_capacite_totaux(devis):
    """Sous la transaction d'écriture : un total que la réponse ne peut pas
    servir est un refus d'état (409), rien n'est écrit."""
    from core.conflit_etat import ConflitEtat
    for nom in ('total_ht', 'total_tva', 'total_ttc'):
        valeur = getattr(devis, nom, None)
        if valeur is not None and abs(Decimal(valeur)) >= _PLAFOND_TOTAL_SERVI:
            raise ConflitEtat({
                'detail': 'Montant du devis hors capacité : un total dépasse '
                          '99 999 999,99.',
                'champ': nom})


def _alertes_d_ecriture(resultat, devis=None):
    """T4-X6-008 (classe) — les avertissements de l'écrivain de lignes
    (``appliquer`` en mode écrire) à la forme ``alertes`` du devis
    automatique (``[{code, message}]``, rendue par ``AlertesDevisAuto``) ;
    ``[]`` quand l'écrivain n'a rien changé ni gardé. Lot 90, A60 — un onduleur
    ou une batterie posés sur un pompage y sont dits aussi, jamais refusés."""
    from ..domain.pompage_resync import alertes_onduleur_ou_batterie
    return [{'code': 'enregistrement', 'message': str(a)}
            for a in ((resultat or {}).get('avertissements') or ()) if a] + (
                alertes_onduleur_ou_batterie(devis) if devis else [])


def _jeton_sous_verrou(devis, request):
    """T4-X4-021 — sous la transaction d'écriture : verrouille la ligne du
    devis (``SELECT … FOR UPDATE``) puis re-juge le jeton QJR545. La garde
    d'avant la transaction lisait le jeton SANS verrou : deux enregistrements
    au même jeton la passaient tous deux et le second écrasait le premier.
    Jeton absent ⇒ rien (comportement inchangé)."""
    from ..domain.verrou_devis import verifier_jeton
    list(Devis.objects.select_for_update().filter(pk=devis.pk)
         .values_list('pk', flat=True))
    charge = verifier_jeton(devis, request.data, request.user)
    if charge is not None:
        raise _DevisModifie(charge)


class DevisEditionActionsMixin:
    """SPL135 — actions d'édition de ``DevisViewSet`` (mixin, aucune base)."""

    @extend_schema(request=D.DevisAtomic, responses={201: DevisSerializer},
                   extensions=D.CORPS_LEAD_OU_CLIENT)
    @action(detail=False, methods=['post'], url_path='atomic',  # ASEC87 — grille « Créer »
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('ventes_creer')])
    def atomic(self, request):
        """QX21be — création TRANSACTIONNELLE d'un devis + ses lignes en UN
        SEUL commit. Remplace les 1+N allers-retours non gardés du générateur
        (qui laissaient des brouillons orphelins/partiels qu'un vendeur pouvait
        ensuite envoyer). Couper la connexion en cours de route laisse soit
        RIEN, soit un devis complet.

        Corps : les champs de devis (statut/taux_tva/remise_globale/lead/
        client/mode_installation/etude_params…) + ``lignes`` : liste de
        ``{produit, designation, quantite, prix_unitaire, remise?, taux_tva?}``.
        La société est TOUJOURS forcée côté serveur. Aucun ``prix_achat``.

        AGNR40 — IDEMPOTENTE : une ``Idempotency-Key`` (une par session de
        création de l'écran) rejoue le PREMIER devis créé pour cette clé au lieu
        d'en créer un second (2ᵉ clic après une coupure survenue APRÈS le
        commit) ; corps différent → 409. Sans en-tête : inchangé.
        """
        rejouer = getattr(self, '_avec_idempotence', None)
        if rejouer is None:
            return self._creer_atomique(request)
        return rejouer(request, lambda: self._creer_atomique(request),
                       suffixe='atomic')

    def _creer_atomique(self, request):
        """Le corps de ``POST /devis/atomic/`` (voir ``atomic``)."""
        from django.db import transaction
        from rest_framework.exceptions import NotFound, ValidationError
        from apps.crm.selectors import leads_visibles
        from apps.crm.services import resolve_client_for_lead

        company = request.user.company
        if company is None:
            return Response({'detail': 'Utilisateur sans société.'},
                            status=status.HTTP_400_BAD_REQUEST)

        # CI #997 — corps non objet (``[null, null]``) : 400, plus 500.
        if not isinstance(request.data, dict):
            return Response({'detail': 'Corps JSON objet attendu.'},
                            status=status.HTTP_400_BAD_REQUEST)
        lignes_in = request.data.get('lignes')
        if not isinstance(lignes_in, list) or not lignes_in:
            return Response({'detail': 'Au moins une ligne est requise.'},
                            status=status.HTTP_400_BAD_REQUEST)

        head = {k: v for k, v in request.data.items() if k != 'lignes'}
        head.pop('company', None)  # jamais accepté du corps
        # ERR-QAH-VENTES-TOTAL-DIVERGENCE-CREATION — les CHOIX de l'écran
        # (``scenario``, ``recommended_option``, ``nombre_proprietes``)
        # décident de l'option que suit l'argent (``utils/options.py``
        # ``deux_options_declarees``). Ils arrivaient APRÈS la création (PATCH
        # ``etude-params``) : la réponse de création totalisait alors TOUTES
        # les lignes (les deux onduleurs compris) et l'écran « Devis
        # enregistré » annonçait un prix qu'aucun document ne porte. Ils sont
        # désormais écrits par l'unique écrivain (``etude_schema.ecrire``)
        # sous la MÊME transaction. Validés AVANT : un refus pointe le champ
        # ``etude_params`` et ne crée rien. Absents ⇒ comportement d'hier.
        from ..domain.etude_schema import ECRAN, ecrire
        from ..domain.modifiabilite import echeancier_au_reste
        from ..utils.echeancier import EcheancierIncoherent
        from ..utils.options import option_totaux
        from core.conflit_etat import ConflitEtat
        etude_in = head.pop('etude_params', None)
        # CI #997 fuzz — ``etude_params`` est publié « objet libre » : un
        # non-objet reste 400, une CLÉ refusée par le schéma d'étude (règle
        # que l'OpenAPI ne porte pas) répond 409, même corps {etude_params}.
        if isinstance(etude_in, dict):
            try:
                _valider_etude_ecran(etude_in)
            except ValidationError as refus:
                raise ConflitEtat(refus.detail)
        else:
            _valider_etude_ecran(etude_in)
        # ENF17 — la requête en contexte : le mixin borne ``entite`` (et
        # ``client``/``lead``) à la société, ``TiersPayeurValidationMixin``
        # lit sa société, ``create`` pose ``updated_by`` (parité POST /devis/).
        serializer = DevisWriteSerializer(data=head,
                                          context={'request': request})
        serializer.is_valid(raise_exception=True)

        lead = serializer.validated_data.get('lead')
        client = serializer.validated_data.get('client')
        # ADVS24 — lead d'un collègue (portée du rôle) = lead d'une autre société :
        # le MÊME 404 que ``IdInconnu404Mixin``, aucun oracle d'existence.
        if lead is not None and not leads_visibles(
                request.user, company).filter(pk=lead.pk).exists():
            gabarit = serializer.fields['lead'].error_messages['does_not_exist']
            raise NotFound({'lead': [str(gabarit).format(pk_value=lead.pk)]})
        if client is not None and client.company_id != company.id:
            raise ValidationError({'client': 'Client inconnu.'})
        if client is None:
            if lead is None:
                raise ValidationError(
                    {'client': 'Un client ou un lead est requis.'})
            client = resolve_client_for_lead(lead)

        # QJR563 — même devise par défaut de la société que POST /devis/ ;
        # une devise fournie dans le corps est respectée.
        devise_kwargs = {}
        if 'devise' not in serializer.validated_data:
            from ..domain.creation import devise_par_defaut
            devise_kwargs['devise'] = devise_par_defaut(company)
        if 'taux_tva' not in serializer.validated_data:
            # APAR81 (D-APAR-1) — le taux standard de la société, comme la devise.
            from ..utils.company_settings import tva_standard
            devise_kwargs['taux_tva'] = tva_standard(company)
        try:
            with transaction.atomic():
                def _save(ref):
                    devis = serializer.save(
                        reference=ref, client=client,
                        created_by=request.user, company=company,
                        **devise_kwargs)
                    if etude_in:
                        ecrire(devis, proprietaire=ECRAN, **etude_in)
                    _garde_devis_final(devis, etude_in)  # ADNV33
                    # ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES — refus sous la
                    # transaction : un kWh déclaré contredit ne crée RIEN.
                    _garde_kwh_declare(devis)
                    # QJR93 — l'ÉTAPE 5 du pipeline, sous la MÊME transaction :
                    # la composition est celle que l'écran a arrêtée, le
                    # pipeline ne la recompose pas (recomposer détruirait les
                    # prix et quantités tapés par le commercial).
                    # QJR550 — ``user`` : l'auteur de l'instantané du
                    # geste, jamais lu du corps.
                    appliquer(devis, IntentionDevis(
                        origine=ORIGINE_ECRAN, mode=MODE_ECRIRE,
                        company=company, user=request.user,
                        composition=lignes_in))
                    # AGNR50 — LA règle d'AGNR49 au TTC des lignes créées.
                    try:
                        devis.echeancier = echeancier_au_reste(
                            devis.echeancier, option_totaux(devis)['ttc'])
                    except EcheancierIncoherent as exc:
                        raise ConflitEtat({'echeancier': [str(exc)]})
                    Devis.objects.filter(pk=devis.pk).update(echeancier=devis.echeancier)
                    _garde_capacite_totaux(devis)
                    return devis
                create_numbered(Devis, company, 'devis', _save)
        except ValidationError as refus:
            # CI #997 fuzz — l'en-tête est déjà validé : un refus SOUS la
            # transaction juge le CONTENU des lignes (publiées en objets
            # libres) ou l'état du dossier (kWh déclaré contredit) — 409,
            # même corps ({detail, code} / {detail, champ}).
            raise ConflitEtat(refus.detail)
        except ConflitEtat:
            raise
        except ValueError as exc:
            if _produit_inconnu(exc):
                return Response({'lignes': [str(exc)]},
                                status=status.HTTP_404_NOT_FOUND)
            # Messages FRANÇAIS de l'écrivain unique (produit inconnu…) ;
            # CI #997 fuzz : contenu de ligne refusé = 409.
            return Response({'detail': f'Enregistrement échoué : {exc}'},
                            status=status.HTTP_409_CONFLICT)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            # ATOT21 — jamais le texte d'une exception brute (contrainte SQL).
            logger.warning(
                "devis_edition.DevisEditionActionsMixin._creer_atomique : erreur ignorée (mode dégradé)", exc_info=True)
            return Response({'detail': MSG_ECRITURE_REFUSEE},
                            status=status.HTTP_409_CONFLICT)

        devis = serializer.instance
        # QJR554 — la marge interne (QX23be) et le kWc sont posés par le mode
        # RAFRAICHIR du pipeline ci-dessous (``finaliser_caches``) : plus de
        # rattrapage manuel ici.
        # L-QA1 (24/08/2026) — MÊME rafraîchissement que ``replace_lines``
        # ci-dessous : ``atomic`` EST le chemin de création du générateur
        # (devis + lignes en un seul commit) et, avant ce correctif, ne posait
        # ni le bloc horaire ni le tableau de dimensionnement — un devis créé
        # ici gardait ``etude_params`` sans ``etude_horaire``/``dimensionnement``
        # tant qu'aucune édition ultérieure (``replace-lines``) ne les
        # déclenchait. HORS de la transaction ci-dessus, best-effort (voir la
        # docstring des deux fonctions) : un devis correctement créé ne doit
        # jamais être annulé par une étude.
        # L-1V (24/08/2026) — LES QUATRE ÉTUDES EN UN SEUL GESTE : la liste
        # recopiée ici (et une deuxième fois dans ``replace_lines``, et une
        # TROISIÈME, incomplète, dans ``LigneDevisViewSet``) vit maintenant
        # dans ``services.rafraichir_etudes_du_devis``. Une étude ajoutée
        # demain part sur les trois chemins d'écriture, ou sur aucun.
        # QJR47 — ``force=True`` RETIRÉ : il protégeait contre un cache posé
        # sur la simple PRÉSENCE de la clé. Depuis QJR43/QJR44 c'est
        # l'EMPREINTE des entrées (et, pour le bloc horaire, la composition)
        # qui décide — un devis qui vient d'être créé n'a aucun bloc, donc les
        # quatre études se calculent de toute façon.
        # QJR93 — l'ÉTAPE 7 du pipeline. Elle RELIT l'instance avant les
        # études (QJR20) : sur un devis qui vient d'être créé la relecture ne
        # change rien, mais le contrat cesse d'être « espéré » selon le chemin.
        appliquer(devis, IntentionDevis(
            origine=ORIGINE_ECRAN, mode=MODE_RAFRAICHIR, company=company))
        return Response(dict(DevisSerializer(devis, context={'request': request}).data,
                             alertes=_alertes_d_ecriture(None, devis)),
                        status=status.HTTP_201_CREATED)

    @extend_schema(request=D.ReplaceLinesRequest, responses=DevisSerializer,
                   extensions=D.CORPS_REPLACE_LINES)
    @action(detail=True, methods=['post'], url_path='replace-lines',  # ASEC86 — grille « Modifier »
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('ventes_modifier')])
    def replace_lines(self, request, pk=None):
        """QX21be — remplace ATOMIQUEMENT toutes les lignes d'un devis en un
        seul commit (édition). Remplace le delete-all-puis-recréer à erreurs
        avalées du générateur, qui pouvait laisser un devis avec moins/aucune
        ligne. Un échec préserve les lignes d'origine (rollback complet).

        PV15 — GARDE DE STATUT. Cet endpoint SUPPRIME puis recrée toutes les
        lignes : sans garde, un appel sur un devis ACCEPTÉ (ou refusé/expiré)
        effaçait le contenu d'un document déjà engagé, dont la chaîne
        BonCommande/Facture dépend. Seuls « brouillon » et « envoyé » restent
        modifiables ; au-delà, 409 avec le statut NOMMÉ (le bon geste est
        « Réviser », qui crée une nouvelle version). Cette garde ne CHANGE
        jamais le statut — elle le LIT (règle #4)."""
        # ERR-AGNR-VERROU-DEVIS-NEUF — le RE-ENVOI d'un enregistrement déjà
        # appliqué (réponse perdue : délai de 20 s de l'écran, re-clic) rejoue
        # sa réponse au lieu d'un 409 « modifié par un autre » contre soi-même.
        cle = _cle_reprise_verrou(request, pk)
        rejouer = getattr(self, '_avec_idempotence', None)
        if cle is None or rejouer is None:
            return self._remplacer_lignes(request, pk)
        return rejouer(request, lambda: self._remplacer_lignes(request, pk),
                       suffixe='replace-lines', cle=cle)

    def _remplacer_lignes(self, request, pk=None):
        """Le corps de ``replace-lines`` (voir ``replace_lines``)."""
        from django.db import transaction
        devis = self.get_object()  # borné société par get_queryset
        # QJR516 — le prédicat UNIQUE (geste LIGNES) ; texte et code 409
        # {'detail'} CONSERVÉS.
        if _refus_modifiabilite(devis, 'LIGNES', request):
            return _reponse_non_modifiable(
                devis, 'LIGNES',
                'Devis « %s » : ses lignes ne peuvent plus être '
                'remplacées. Utilisez « Réviser » pour en créer une '
                'nouvelle version.', request=request)
        # QJR545 — verrou optimiste (jeton optionnel).
        refus = _refus_verrou(devis, request)
        if refus is not None:
            return refus
        from rest_framework.exceptions import ValidationError
        from core.conflit_etat import ConflitEtat
        entrees, refus = _lire_corps_replace_lines(devis, request)
        if refus is not None:
            return refus
        lignes_in, entete_ser, etude_in = entrees
        # ADEV27 (C-ADEV-038) — la garde kWh n'est PLUS jugée ici, sur l'état
        # d'AVANT : elle l'est dans la transaction, APRÈS l'écriture de
        # l'en-tête et des choix d'écran entrants (comme ``/atomic``). Même
        # corps ⇒ même verdict sur les deux chemins ; un refus annule tout.
        from ..services import (
            RemiseNonApprouvee, reverifier_remise_apres_correction)
        from ..domain.tarification import profondeur_remise_effective
        # QJR539 — correction d'un ENVOYÉ : profondeur de remise AVANT le geste.
        envoye = devis.statut == 'envoye'
        remise_avant = profondeur_remise_effective(devis) if envoye else None
        geste_complet = entete_ser is not None or bool(etude_in)
        from ..domain.modifiabilite import (
            noter_contenu_identique, photo_du_contenu,
            rebaser_echeancier_ou_409, ttc_du_devis)
        ttc_avant = ttc_du_devis(devis)
        # ADNV33 — lu AVANT que ``ecrire`` ne fusionne les choix entrants.
        final_range = (devis.etude_params or {}).get('devis_final') is True
        champs_entete = (tuple(entete_ser.validated_data)
                         if entete_ser is not None else ())
        try:
            with transaction.atomic():
                # T4-X4-021 — le jeton est re-jugé SOUS le verrou de la ligne
                # du devis : deux onglets au même jeton ne passent plus tous
                # deux (le second attend la fin de la transaction du premier,
                # puis lit son jeton avancé ci-dessous → 409).
                _jeton_sous_verrou(devis, request)
                # T4-X6-012 — les lignes d'avant le geste : un brouillon né d'une
                # conception enregistré avec d'autres lignes est « retouché ».
                from ..conception.brouillons import empreinte_des_lignes, marquer_retouche_ecran
                # D1 — un passe-outre qui ne change rien ne laisse aucune trace.
                photo_avant = photo_du_contenu(devis, request, champs_entete)
                lignes_avant = empreinte_des_lignes(devis)
                entete_change, etude_avant, lignes_etude = _photo_des_entrees(
                    devis, entete_ser)
                # QJR544 — avec un en-tête, la trace QJR518 encadre le geste
                # ENTIER : UNE ligne de chatter et UN instantané par clic.
                avant_geste = None
                if geste_complet:
                    from ..domain.modifiabilite import debut_de_geste_devis
                    avant_geste = debut_de_geste_devis(devis, request.user)
                if entete_ser is not None:
                    entete_ser.save(updated_by=request.user)
                if etude_in:
                    from ..domain.etude_schema import ECRAN, ecrire
                    ecrire(devis, proprietaire=ECRAN, **etude_in)
                choix_changes = _choix_etude_changes(
                    etude_avant, devis.etude_params)
                # ADNV33 — jugé sur le lead d'APRÈS l'en-tête entrant.
                _garde_devis_final(devis, etude_in, final_range)
                # ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES / ADEV27 — jugée sur
                # la saisie ENTRANTE, sous la transaction : un kWh déclaré
                # contredit n'écrit RIEN (rollback de l'en-tête et de l'étude).
                _garde_kwh_declare(devis)
                # QJR93 — l'ÉTAPE 5 du pipeline, sous la MÊME transaction
                # qu'hier : un échec préserve les lignes d'origine.
                # QJR518 — ``user`` : l'auteur d'une correction après envoi
                # (chatter + instantané), jamais lu du corps.
                ecrit = appliquer(devis, IntentionDevis(
                    origine=ORIGINE_ECRAN, mode=MODE_ECRIRE,
                    company=devis.company, user=request.user,
                    composition=lignes_in,
                    tracer_correction=not geste_complet))
                marquer_retouche_ecran(devis, lignes_avant)
                _garde_capacite_totaux(devis)
                # AGNR63 — nouveau TTC : échéancier re-basé ou 409 (rollback).
                rebaser_echeancier_ou_409(devis, ttc_avant=ttc_avant)
                # QJR539 — remise plus profonde au-dessus du seuil sur un
                # envoyé : la garde T17 s'applique, un refus annule le geste.
                if envoye:
                    reverifier_remise_apres_correction(
                        devis, request.user, avant=remise_avant)
                if avant_geste is not None:
                    from ..domain.modifiabilite import fin_de_geste_devis
                    fin_de_geste_devis(devis, request.user, avant=avant_geste,
                                       objet='lignes')
                noter_contenu_identique(devis, photo_avant, request, champs_entete)
                # T4-X4-021 — le jeton avance AVANT le commit, pas après le
                # recalcul des études (hors transaction, ~30 s) : un second
                # onglet au jeton d'avant est refusé dès que ces lignes sont
                # écrites.
                from ..domain.verrou_devis import toucher
                toucher(devis)
        except RemiseNonApprouvee as erreur:
            return Response({'detail': erreur.message},
                            status=status.HTTP_400_BAD_REQUEST)
        except (ValidationError, ConflitEtat, _DevisModifie):
            raise
        except ValueError as exc:  # rollback : lignes d'origine
            if _produit_inconnu(exc):
                # api-fuzz (24/10/2026) — id bien formé, ressource absente : 404
                # (même contrat que ``IdInconnu404Mixin``), jamais 400.
                return Response({'lignes': [str(exc)]},
                                status=status.HTTP_404_NOT_FOUND)
            # Messages FRANÇAIS de l'écrivain unique (produit inconnu…).
            return Response({'detail': f'Remplacement échoué : {exc}'},
                            status=status.HTTP_400_BAD_REQUEST)
        except Exception:  # noqa: BLE001 — rollback : lignes d'origine (D-ENF22-BLE001)
            # ATOT21 — jamais le texte d'une exception brute (contrainte SQL).
            logger.warning(
                "devis_edition.DevisEditionActionsMixin.replace_lines : erreur ignorée (mode dégradé)", exc_info=True)
            # api-fuzz-full 24/10 — même statut que ``/atomic`` : le corps est
            # conforme, c'est l'écriture (contrainte de la base) qui est refusée.
            return Response({'detail': MSG_ECRITURE_REFUSEE},
                            status=status.HTTP_409_CONFLICT)
        # CJ2b — C'EST LE CHEMIN D'ENREGISTREMENT DU GÉNÉRATEUR. L'écran de
        # devis sauvegarde une édition en deux appels : ``PATCH /devis/<id>/``
        # puis CE remplacement atomique de TOUTES les lignes. Sans ce
        # rafraîchissement, la composition qui vient d'être posée (panneaux,
        # onduleur, batterie) ne serait jamais celle que le bloc horaire décrit,
        # et le devis retomberait sur le modèle forfaitaire alors qu'un calcul
        # heure par heure exact est possible.
        # HORS de la transaction ci-dessus, et best-effort : un devis
        # correctement remplacé ne doit jamais être annulé par une étude.
        # L-1V (24/08/2026) — LES QUATRE ÉTUDES EN UN SEUL GESTE (bloc horaire,
        # dimensionnement, profils comparatifs, conception électrique) : voir
        # ``services.rafraichir_etudes_du_devis``. La composition vient de
        # changer, les quatre études doivent décrire les lignes COURANTES.
        # QJR47 — ``force=True`` RETIRÉ. Il couvrait le cas « les lignes ET
        # ``etude_params`` ont changé dans le même enregistrement » : les DEUX
        # entrent désormais dans l'empreinte (la composition pour le bloc
        # horaire et les profils, le profil client pour l'empreinte des
        # entrées), donc un vrai changement recalcule et un faux ne coûte plus
        # trois balayages complets.
        # QJR93 — l'ÉTAPE 7 du pipeline, HORS de la transaction ci-dessus,
        # comme hier. La relecture (QJR20) est ce que ce chemin faisait déjà
        # implicitement : ``remplacer_lignes`` supprime la relation préchargée
        # par le queryset, ce qui vide son cache de résultats — le contrat est
        # désormais EXPLICITE plutôt que dépendant de ce détail de Django.
        # QJR544 — ``force_etudes`` quand ce geste CHANGE une entrée d'étude.
        # L'écran joint l'en-tête et ses choix à CHAQUE enregistrement : leur
        # seule présence forçait les quatre études (11 s en médiane, 41 s au
        # p95) pour un prix ou un libellé corrigé. Jugé sur l'écrit (lignes
        # relues en base : l'écrivain peut ajuster une quantité). Sans entrée
        # changée, le rafraîchissement a lieu quand même (caches : kWc, marge)
        # et chaque étude compare sa propre empreinte.
        forcer = geste_complet and bool(
            entete_change or choix_changes or _hors_residentiel(devis)
            or _lignes_d_etude(devis) != lignes_etude)
        appliquer(devis, IntentionDevis(
            origine=ORIGINE_ECRAN, mode=MODE_RAFRAICHIR,
            company=devis.company, force_etudes=forcer))
        # QJR545 — le jeton d'édition avance (lignes sauvées hors Devis.save)
        # et la réponse porte celui réellement en base.
        from ..domain.verrou_devis import toucher
        toucher(devis)
        # T4-X6-008 (classe) — ce que l'écrivain a changé ou gardé (quantité
        # réécrite par la taille du devis, sœurs qui suivent, saisie gardée) :
        # la forme ``alertes`` du devis automatique, rendue par le même composant.
        return Response(dict(DevisSerializer(devis, context={'request': request}).data,
                             alertes=_alertes_d_ecriture(ecrit, devis)))

    def perform_update(self, serializer):
        # YDOCF2 / QJR516 / QJR521 / ERR8 / QJR539 — les gardes d'une mise à
        # jour d'en-tête vivent en UN point (``_gardes_mise_a_jour``), partagé
        # avec ``replace-lines`` (QJR544). QJR541 — ``statut`` est en lecture
        # seule : un PATCH ne fait plus passer un devis en « envoyé » ni
        # n'avance le funnel.
        # QJR545 — verrou optimiste (jeton optionnel, autres clients).
        from ..domain.verrou_devis import verifier_jeton
        charge = verifier_jeton(serializer.instance, self.request.data,
                                self.request.user)
        if charge is not None:
            raise _DevisModifie(charge)
        _gardes_mise_a_jour(serializer.instance, serializer.validated_data,
                            self.request.user, request=self.request)
        company = self.request.user.company
        # QJR518 — état vu par le client capturé AVANT l'écriture (ENVOYÉ
        # seulement) ; trace posée en fin de geste si l'en-tête ou la note
        # visibles ont changé.
        from ..domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis,
            noter_geste_sans_changement)
        noter_geste_sans_changement(serializer.instance, serializer.instance,
                                    serializer.validated_data, self.request)
        avant_geste = debut_de_geste_devis(
            serializer.instance, self.request.user)
        # ADEV26 — décidé AVANT l'écriture (l'instance porte encore la base).
        entrees_etude = _entrees_etude_changees(
            serializer.instance, serializer.validated_data)
        envoye = serializer.instance.statut == Devis.Statut.ENVOYE
        etude_avant = (_etude_en_base(serializer.instance)
                       if entrees_etude and envoye else None)
        # VNT55 (D-ADEV-1) — archiver la révision V2 réactive sa V1 ; ADEV16 :
        # dans la MÊME transaction, quel que soit le statut de la V1.
        archive = (serializer.instance.is_active is True
                   and serializer.validated_data.get('is_active') is False)
        from django.db import transaction
        from ..domain.modifiabilite import (
            rebaser_echeancier_ou_409, ttc_du_devis)
        from ..domain.revision import abandonner_revision
        ttc_avant = ttc_du_devis(serializer.instance)
        with transaction.atomic():
            if archive:
                # ERR-ACON-REVISION-ARCHIVEE-VERROU — l'abandon (et son
                # événement synchrone) part AVANT l'écriture d'archivage, comme
                # à la suppression : une V2 déjà archivée verrouille sa
                # conception, et l'abonné calepinage ne pouvait plus restaurer
                # le dessin de la V1. Même transaction : un refus annule tout.
                abandonner_revision(serializer.instance, self.request.user,
                                    retrait=True)
            super().perform_update(serializer)
            # AGNR63 — un TTC changé (remise…) re-base l'échéancier ou 409.
            rebaser_echeancier_ou_409(serializer.instance, ttc_avant=ttc_avant)
        # QJR552 — l'instantané APRÈS le geste (brouillon ou envoyé : l'en-tête
        # corrigé, remise / échéancier, entre dans l'historique) ; dédoublonné.
        from ..domain.historique_config import instantane_de_geste
        instantane_de_geste(serializer.instance, user=self.request.user)
        # VX98 — dernier auteur de modification (server-side, jamais du corps) :
        # alimente la puce de fraîcheur. Pattern archived_by.
        serializer.instance.updated_by = self.request.user
        serializer.instance.save(update_fields=['updated_by'])
        # CJ2b — le bloc horaire canonique doit refléter le devis TEL QU'IL EST
        # APRÈS cette écriture (puissance, factures, profil ont pu changer) :
        # sans ce rafraîchissement, un devis résidentiel édité hors auto-devis
        # gardait un bloc PÉRIMÉ ou ABSENT et retombait sur le modèle
        # « facture »/forfait alors qu'un calcul heure par heure exact restait
        # possible. Best-effort, ne lève jamais (voir la docstring de la
        # fonction) : un rafraîchissement raté n'empêche jamais la sauvegarde.
        # ``force`` : une mise à jour de devis peut avoir changé les FACTURES
        # ou le profil dans ``etude_params`` — grandeurs invisibles depuis les
        # lignes, donc le court-circuit « composition inchangée » ne s'applique
        # pas ici.
        #
        # QJR94 (M5, bascule 2/5) — LES QUATRE ÉTUDES, PLUS DEUX.
        # Ce chemin n'appelait QUE deux des quatre rafraîchisseurs (le bloc
        # horaire et le dimensionnement), ce qui DÉFAISAIT la façade « les
        # quatre études en un seul geste » (L-1V) que les trois autres chemins
        # d'écriture respectent : après tout PATCH touchant ``etude_params``,
        # les PROFILS COMPARATIFS et la CONCEPTION ÉLECTRIQUE restaient ceux
        # d'avant. La conception électrique, seule des quatre à n'être jamais
        # recalculée à la lecture, PERSISTAIT alors un schéma unifilaire
        # décrivant une composition que le devis ne vend plus — et c'est ce
        # schéma-là que le client voit sur sa page proposition.
        # CHANGEMENT DE COMPORTEMENT ASSUMÉ (R4-C.5), porté au DONE LOG.
        # ``force=True`` est CONSERVÉ, et vaut désormais pour les quatre : la
        # raison qui l'imposait aux deux premiers (un PATCH change des
        # grandeurs qu'aucune lecture de lignes ne voit) vaut à l'identique
        # pour les deux autres.
        #
        # ADEV26 (C-ADEV-035) — ``force_etudes=True`` SEULEMENT quand le PATCH
        # change réellement une entrée d'étude (``_ENTREES_ETUDE_ENTETE``).
        # ``etude_params`` est en lecture seule sur ce corps (QJR67) : un
        # PATCH vide, ou qui ne change que ``date_validite`` / ``note``, ne
        # ré-écrit donc AUCUNE étude (objet octet-identique, aucune trace).
        # Les CACHES (kWc depuis les lignes, marge interne — QJR554) ne
        # dépendent que des lignes et des prix : aucun champ hors
        # ``_ENTREES_ETUDE_ENTETE`` ne les bouge, ils ne sont pas relancés.
        if entrees_etude:
            appliquer(serializer.instance, IntentionDevis(
                origine=ORIGINE_ECRAN, mode=MODE_RAFRAICHIR,
                company=company, force_etudes=True))
        activite = fin_de_geste_devis(serializer.instance, self.request.user,
                                      avant=avant_geste, objet='en-tête')
        if (etude_avant is not None
                and _etude_en_base(serializer.instance) != etude_avant):
            _tracer_etude_reecrite(serializer.instance, self.request.user,
                                   activite)
        # QJR545 — les écritures de fin de geste passent en ``update_fields`` :
        # le jeton servi par la réponse est réaligné sur la base.
        from ..domain.verrou_devis import toucher
        toucher(serializer.instance)
        # Lot 7 (G3) — le total rangé, EN DERNIER : toute écriture de la ligne (note, validité, auteur)
        # le périme, y compris celles qui suivent ``finaliser_caches`` ci-dessus.
        from ..domain.etudes import ranger_total_affiche_apres_commit
        ranger_total_affiche_apres_commit(serializer.instance)
