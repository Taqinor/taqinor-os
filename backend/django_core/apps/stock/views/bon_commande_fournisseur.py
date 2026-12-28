from django.core.validators import RegexValidator
from django.db import transaction
from django.db.models import OuterRef, Prefetch, Q
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework.parsers import JSONParser
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework import serializers
from ..droits_gestes import chantier_tu
from ..droits_magasin import gere_le_magasin
from ..erreurs_achats import (
    controler_capacite_bcf, corps_du_refus, EtatIncompatible, IntrouvableMetier)
from ..utils.params import corps_objet, id_requete_ou_400
from ..corps_achats import (
    BcfConfirmerCorps, BcfReviserCorps, valider_corps)
from ..openapi_helpers import (
    BINARY, DATE_OU_VIDE, ID_ENTIER, ID_OU_VIDE, INT, LISTE, P, PDF, STR, corps, detail_reponse,
)
from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL
from core.idempotency import IdempotentCreateMixin  # ACNC23
from core.permissions import _user_has_or_legacy
from core.viewsets import CompanyScopedModelViewSet
from apps.ventes.utils.references import create_with_reference
from ..models import Fournisseur, BonCommandeFournisseur, ReceptionFournisseur
from ..serializers import FactureFournisseurSerializer
from ..services_verrous import (
    receptions_entrees, verrouiller_commande, verrouiller_pour_annulation)
from ..models_envois import EnvoiCommande
from ..abimes_reception import enregistrer_a_la_reception
from ..trop_recu import (
    BcfRecevoirAvecNoteCorps, BcfRecuSerializer, lignes_trop_recu, note_reception)
from ..envoi_fournisseur import (
    BcfSuiviSerializer, ConfirmerEnvoiCorps, EnvoyerEmailCorps, LienWhatsappCorps,
    confirmer_relance, envoyer_courriel, noter, refus_de_relance, rejouer, texte_relance, tracer_envoi)
from authentication.permissions import LectureDuModule, IsAdminRole, HasPermissionOrLegacy
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']
# ASTK17 — gestes « commander » gardés par ``achats_commander``.
COMMANDER_ACTIONS = WRITE_ACTIONS + [
    'envoyer', 'annuler', 'rouvrir', 'confirmer', 'reviser', 'dupliquer',
    'fusionner', 'whatsapp', 'envoyer_email', 'confirmer_envoi',
]

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


_UN_STATUT = '(' + '|'.join(BonCommandeFournisseur.Statut.values) + ')'
_MOTIF_STATUTS = f'^{_UN_STATUT}(,{_UN_STATUT})*$'


@extend_schema_view(list=extend_schema(parameters=[
    P('fournisseur', INT, False, 'Identifiant du fournisseur (fiche 360)'),
    P('statut', desc='Un ou plusieurs statuts, séparés par des virgules',
      pattern=_MOTIF_STATUTS, vide=True)]))
class BonCommandeFournisseurViewSet(IdempotentCreateMixin, CompanyScopedModelViewSet):  # ACNC23 — rejeu sans doublon
    """Bons de commande fournisseur (achats). Distinct du BC CLIENT de ventes.

    - référence numérotée sans trou (préfixe BCF) via references.py ;
    - réceptions partielles : l'action `recevoir` incrémente le stock via
      MouvementStock (ENTREE) pour les quantités reçues uniquement ;
    - les prix d'ACHAT restent internes (jamais sur un document client).
    """
    # APRF33 — acomptes (+ leur BCF, posé par le préchargement inverse) et
    # annonces de livraison préchargés : requêtes plates en liste.
    queryset = BonCommandeFournisseur.objects.select_related(
        'fournisseur', 'created_by',
    ).prefetch_related(
        'lignes__produit', 'lignes__restes_abandonnes', 'acomptes', 'annonces_livraison',
        Prefetch('envois', queryset=EnvoiCommande.objects.select_related('par'))).all()
    serializer_class = BcfSuiviSerializer  # ASTK292
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['reference', 'fournisseur__nom', 'note']
    ordering_fields = ['date_creation', 'date_commande', 'statut', 'reference']
    ordering = ['-date_creation']

    parser_classes = [JSONParser]

    def get_queryset(self):
        # ASTK178 — `?fournisseur=<id>` filtré côté serveur (fiche 360).
        from ..selectors import filtrer_par_fournisseur
        from ..utils.params import choix_ou_400, entier_ou_400, valeur_unique_ou_400
        qs = filtrer_par_fournisseur(
            super().get_queryset(), entier_ou_400(
                self.request.query_params.get('fournisseur'), 'fournisseur'))
        # ASTK291 — `?statut=envoye,recu` : toute valeur inconnue répond 400.
        brut = valeur_unique_ou_400(self.request, 'statut')
        if brut:
            valeurs = BonCommandeFournisseur.Statut.values
            qs = qs.filter(statut__in=[
                choix_ou_400(v, 'statut', valeurs) for v in brut.split(',')])
        user = self.request.user
        if not gere_le_magasin(user) and not _user_has_or_legacy(user, 'achats_commander'):
            # ASTK352 — qui ne commande ni ne gère le magasin ne lit pas le chantier d'un autre.
            qs = qs.annotate(**{nom: chantier_tu(user.company, user, Q(pk=OuterRef(champ))) for nom, champ in (
                ('origine_tue', 'chantier_origine_id'), ('livraison_tue', 'chantier_livraison_id'))})
        return qs

    def get_permissions(self):
        # QS1 — le PDF (interne) est une LECTURE : il rend exactement les
        # données que `retrieve` expose déjà à tout rôle authentifié. Le
        # laisser en IsResponsableOrAdmin faisait échouer (403) le bouton
        # « PDF (interne) » pour les rôles normaux qui voient pourtant le BCF.
        # ASTK10 (D-ASTK-2) — le PDF interne, l'historique des prix et le
        # rapport hors contrat SONT des prix d'achat : `prix_achat_voir`
        # requis (repli légacy can_view_buy_prices). Le PDF envoyé AU
        # FOURNISSEUR (envoyer-email / whatsapp) n'est pas concerné.
        if self.action in ('generer_pdf', 'historique_prix',
                           'achats_hors_contrat'):
            from ..permissions import PeutVoirPrixAchat
            return [LectureDuModule(), PeutVoirPrixAchat()]
        if self.action in READ_ACTIONS + ['lignes_import']:
            return [LectureDuModule()]
        elif self.action in COMMANDER_ACTIONS:
            # ASTK17 (D-ASTK-3) — « commander » : créer/modifier/envoyer/
            # réviser/annuler/rouvrir/confirmer/dupliquer/fusionner un BCF et
            # l'envoyer au fournisseur (whatsapp / envoyer-email, ex-QS3
            # stock_modifier) exigent le code fin ``achats_commander`` (repli
            # légacy responsable/admin pour les comptes sans rôle fin).
            return [HasPermissionOrLegacy('achats_commander')()]
        elif self.action == 'recevoir':
            # ASTK18 (D-ASTK-3) — recevoir un BCF = « réceptionner ».
            return [HasPermissionOrLegacy('achats_receptionner')()]
        elif self.action == 'facturer':
            # ASTK19 (D-ASTK-3) — facturer un BCF = « payer ».
            return [HasPermissionOrLegacy('achats_payer')()]
        elif self.action == 'en_retard':
            return [LectureDuModule()]
        elif self.action in (
                'bcf_similaires', 'historique_prix', 'achats_hors_contrat',
                'suggestions_consolidation'):
            return [LectureDuModule()]
        elif self.action == 'destroy':
            return [IsAdminRole()]
        return [IsAdminRole()]

    @staticmethod
    def _refus_approbation(bc):
        """YPROC4/ASTK22 — garde d'approbation par palier (FG312) commune à
        TOUS les gestes qui envoient un BCF brouillon au fournisseur
        (`envoyer`, `envoyer-email`, `whatsapp`). Renvoie une Response 409
        (même message partout) ou None. Sans seuil configuré, le sélecteur
        renvoie True : comportement strictement inchangé. Import paresseux
        (précédent : stock.services.reserved_quantity)."""
        if bc.statut != BonCommandeFournisseur.Statut.BROUILLON:
            return None
        from ..services import exiger_fournisseur_commandable
        try:  # AAPV29 — jamais d'envoi chez un fournisseur bloqué / non validé
            exiger_fournisseur_commandable(bc.company, bc.fournisseur)
        except EtatIncompatible as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        from apps.installations.selectors import (
            bcf_approbation_valide, palier_manquant_bcf_detail,
        )
        if bcf_approbation_valide(bc.company, bc.id, bc.total_achat):
            return None
        palier = palier_manquant_bcf_detail(bc.company, bc.total_achat)
        return Response(
            {'detail': (
                "Ce BCF dépasse le seuil d'approbation : une "
                f"approbation au palier « {palier} » est requise avant "
                'envoi (le montant a peut-être augmenté depuis une '
                'approbation existante).')},
            status=status.HTTP_409_CONFLICT,
        )

    def _mark_bcf_envoye(self, bc):
        """QS3 — Marque un BCF « envoyé » de façon idempotente et SANS régression.

        Seul un BROUILLON avance vers ENVOYE ; un BCF déjà ENVOYE reste tel quel
        (idempotent) ; RECU et ANNULE ne sont JAMAIS régressés. Renvoie True si
        une transition a eu lieu.

        Revue chantier (F2) — un BCF d'un chantier (``chantier_origine``)
        envoyé fait passer ce chantier « Signé » → « Matériel commandé » :
        UN bon envoyé suffit (ACHT1908, D-CHL5-17 — service de l'app
        installations, import paresseux ; ne lève jamais)."""
        if bc.statut == BonCommandeFournisseur.Statut.BROUILLON:
            dates = bc.dater_depart()
            bc.statut = BonCommandeFournisseur.Statut.ENVOYE
            bc.save(update_fields=['statut', *dates])
            if bc.chantier_origine_id:
                from apps.installations.services import (
                    avancer_materiel_commande_si_couvert,
                )
                avancer_materiel_commande_si_couvert(
                    bc.chantier_origine, getattr(self.request, 'user', None),
                    exiger_couverture=False)
            return True
        return False

    @extend_schema(request=LienWhatsappCorps, responses={200: corps(
        'BcfWhatsappReponse', wa_link=serializers.CharField(), wa_url=serializers.CharField(),
        phone=serializers.CharField(), message=serializers.CharField(),
        url=serializers.CharField(), statut=serializers.CharField()), 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='whatsapp')
    def whatsapp(self, request, pk=None):
        """QS3 — Lien wa.me PRÊT à envoyer vers le FOURNISSEUR + lien tokenisé
        vers le PDF du BCF.

        N'envoie RIEN : ouvre WhatsApp avec le message pré-rempli (l'acheteur
        appuie lui-même sur Envoyer). Le {lien} est un lien public tokenisé
        (30 j) vers le PDF du BCF — destiné au FOURNISSEUR (il voit légitimement
        les prix d'achat), imprévisible + expirant, jamais surfacé côté client.

        Marque le BCF « envoyé » (idempotent, ne régresse jamais RECU/ANNULE),
        sauf avec ``{"marquer": false}`` : le lien est rendu, rien ne change.
        ``relance: true`` : texte de relance sans prix ; 409 s'il n'y a rien à relancer.
        Le numéro vient de ``fournisseur.telephone``. 400 si aucun numéro."""
        from apps.ventes.utils.phone import normalize_phone_e164
        from apps.ventes.utils.whatsapp import build_wa_url
        from apps.ventes.services import bcf_share_url

        bc = self.get_object()
        saisie = valider_corps(LienWhatsappCorps, request)
        # Absent d'un formulaire, un booléen vaudrait « faux » : lu seulement
        # s'il est envoyé.
        marquer = 'marquer' not in request.data or saisie['marquer']
        relance = saisie.get('relance')
        if relance and (refus := refus_de_relance(bc)) is not None:
            return refus
        # ASTK22 — même garde d'approbation que `envoyer` : aucune commande
        # non approuvée ne part chez le fournisseur.
        refus = self._refus_approbation(bc)
        if refus is not None:
            return refus
        phone = bc.fournisseur.telephone if bc.fournisseur_id else ''
        if not normalize_phone_e164(phone):
            return Response(
                {'detail': 'Numéro de téléphone fournisseur invalide.'},
                status=status.HTTP_400_BAD_REQUEST)
        url, _token = bcf_share_url(bc, request)
        fournisseur_nom = bc.fournisseur.nom if bc.fournisseur_id else ''
        message = texte_relance(bc) if relance else (
            f'Bonjour {fournisseur_nom},\n\n'
            f'Voici notre bon de commande {bc.reference}. '
            f'Vous pouvez le consulter ici : {url}\n\n'
            f'Merci de nous confirmer la disponibilité.')
        # ASTK292 — sans marquer, ou en relance, on ne sait pas encore si le
        # message est parti : « inconnu » jusqu'à la confirmation.
        parti = marquer and bc.statut == bc.Statut.BROUILLON
        noter(bc, request.user, 'whatsapp', True if parti else None)
        if marquer:
            self._mark_bcf_envoye(bc)
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(AuditLog.Action.WHATSAPP, instance=bc,
                   detail=f'Lien WhatsApp BCF {bc.reference} préparé')
        except Exception:  # noqa: BLE001 — l'audit ne casse jamais l'action (D-ENF22-BLE001)
            logger.warning(
                "bon_commande_fournisseur.BonCommandeFournisseurViewSet.whatsapp "
                ": erreur ignorée (mode dégradé)", exc_info=True)
        lien = build_wa_url(phone, message)
        return Response({
            'wa_link': lien, 'wa_url': lien,
            'phone': phone, 'message': message, 'url': url,
            'statut': bc.statut,
        })

    @extend_schema(
        request=EnvoyerEmailCorps,
        parameters=[OpenApiParameter('Idempotency-Key', str, OpenApiParameter.HEADER)],
        # AAPV46 : UN seul composant partagé par 200 et 502 (deux appels à
        # ``corps`` = deux classes homonymes → avertissement de schéma).
        responses={**dict.fromkeys((200, 502), corps(
            'BcfEnvoyerEmailReponse', detail=serializers.CharField(), log_id=serializers.IntegerField(),
            email_statut=serializers.CharField(), statut=serializers.CharField())), 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='envoyer-email')
    def envoyer_email(self, request, pk=None):
        """QS3 — Envoie le BCF (PDF joint) au FOURNISSEUR par email + EmailLog.

        Le PDF est rendu à la volée (montre les prix d'achat — légitime pour le
        fournisseur). L'envoi + la trace EmailLog passent par le service ventes
        ``log_supplier_email`` (stock n'importe pas ventes.models).
        Marque le BCF « envoyé » (idempotent, ne régresse jamais RECU/ANNULE).

        ASTK292 — la même ``Idempotency-Key`` rend la même réponse sans rien
        renvoyer. Après un envoi au sort inconnu : 409, sauf ``renvoyer: true``.

        Body optionnel : ``to_email`` (défaut : email du fournisseur),
        ``sujet``, ``corps``, ``renvoyer``, ``relance`` (texte de relance)."""
        bc = self.get_object()
        cle = self._idempotency_key(request)
        deja = rejouer(bc, cle, self._mark_bcf_envoye)
        if deja is not None:
            return deja
        # ASTK22 — même garde d'approbation que `envoyer` (aucun EmailLog,
        # aucun PDF envoyé tant que l'approbation manque).
        refus = self._refus_approbation(bc)
        if refus is not None:
            return refus
        saisie = valider_corps(EnvoyerEmailCorps, request)
        if saisie.get('relance') and (refus := refus_de_relance(bc)) is not None:
            return refus
        to_email = ((saisie.get('to_email') or '').strip()
                    or (bc.fournisseur.email if bc.fournisseur_id else '')
                    or '')
        if not to_email:
            return Response(
                {'detail': 'Aucune adresse email fournisseur.'},
                status=status.HTTP_400_BAD_REQUEST)
        reponse = envoyer_courriel(
            bc, request.user, saisie, to_email, cle, self._mark_bcf_envoye)
        if reponse.status_code != status.HTTP_200_OK:
            return reponse
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(AuditLog.Action.EMAIL, instance=bc,
                   detail=f'Email BCF {bc.reference} envoyé à {to_email}')
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning(
                "bon_commande_fournisseur.BonCommandeFournisseurViewSet.envoyer_email "
                ": erreur ignorée (mode dégradé)", exc_info=True)
        return reponse

    def perform_create(self, serializer):
        company = self.request.user.company

        def _save(ref):
            # ZPUR8 — l'acheteur par défaut est le créateur (éditable
            # ensuite), sauf si explicitement fourni dans le corps.
            extra = {}
            if not serializer.validated_data.get('acheteur'):
                extra['acheteur'] = self.request.user
            return serializer.save(
                reference=ref, company=company,
                created_by=self.request.user,
                **extra,
            )
        bc = create_with_reference(
            BonCommandeFournisseur, 'BCF', company, _save)
        # ZPUR8 — reporte les défauts fournisseur (incoterm/conditions de
        # paiement) au document, une fois, sans écraser une valeur déjà
        # fournie. Best-effort : ne bloque jamais la création.
        try:
            from ..services import default_other_information_bcf
            default_other_information_bcf(bc)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning(
                "bon_commande_fournisseur.BonCommandeFournisseurViewSet.perform_create "
                ": erreur ignorée (mode dégradé)", exc_info=True)

    def perform_destroy(self, instance):
        """AUD207 — `AcompteFournisseur.bon_commande` est désormais PROTECT
        (une migration additive a converti le CASCADE hérité) : sans ce
        garde-fou EN AMONT, Django lèverait une brute `ProtectedError` (500)
        au lieu d'un refus métier explicite. Même patron que l'action
        `annuler` de `installations/views/facture_soustraitant.py`."""
        from ..erreurs_achats import ConflitEtat
        # ACNC21 — statut relu SOUS VERROU : un « Envoyer » croisé ⇒ 409, BCF gardé.
        with transaction.atomic():
            instance = BonCommandeFournisseur.objects.select_for_update().get(pk=instance.pk)
            if instance.acomptes.filter(montant__gt=0).exists():
                raise ConflitEtat({
                    'detail': (
                        'Ce bon de commande fournisseur porte des acomptes '
                        'réellement versés : suppression refusée.'
                    ),
                })
            # ASTK84 — un BCF sorti du brouillon, portant une quantité reçue ou
            # une facture fournisseur liée garde son historique (coût moyen des
            # réceptions, lien facture↔BCF) : on l'annule, on ne le supprime pas.
            if (instance.statut != BonCommandeFournisseur.Statut.BROUILLON
                    or instance.lignes.filter(quantite_recue__gt=0).exists()
                    or instance.factures_fournisseur.exists()):
                raise ConflitEtat({
                    'detail': (
                        'Bon de commande reçu ou facturé : suppression refusée '
                        '(annulez-le).'
                    ),
                })
            from ..services import emettre_bcf_annule
            # AAPV17 — budget rendu + DA rouverte avant le SET_NULL (même transaction).
            emettre_bcf_annule(instance, self.request.user, supprime=True)
            instance.delete()

    def create(self, request, *args, **kwargs):
        # XPUR4 — refuse la création si le fournisseur est bloqué commandes
        # (ou total). No-op pour un fournisseur actif (comportement
        # historique).
        # CI #997 fuzz (3) — `fournisseur: [null, null]` faisait un TypeError
        # ORM (500) dans ces pré-contrôles : seul un id entier bien formé y
        # entre ; toute autre forme (et un corps non objet) est refusée en 400
        # par le sérialiseur, comme le schéma le déclare.
        from ..utils.params import id_corps
        donnees = request.data if hasattr(request.data, 'get') else {}
        fournisseur_id = id_corps(donnees.get('fournisseur'))
        refus = self._refus_fournisseur(request, fournisseur_id)
        if refus is not None:
            return refus
        # XPUR1 — WARNING (non bloquant) si le fournisseur a un document de
        # conformité manquant/expiré ; ajouté à la réponse sans jamais
        # empêcher la création du BCF.
        response = super().create(request, *args, **kwargs)
        if response.status_code == status.HTTP_201_CREATED:
            try:
                from ..services import bcf_warning_conformite
                bc = BonCommandeFournisseur.objects.select_related(
                    'fournisseur').get(pk=response.data['id'])
                warning = bcf_warning_conformite(bc.fournisseur)
                if warning:
                    response.data['conformite_warning'] = warning
            except Exception:  # noqa: BLE001 — le warning ne casse jamais (D-ENF22-BLE001)
                logger.warning(
                    "bon_commande_fournisseur.BonCommandeFournisseurViewSet.create "
                    ": erreur ignorée (mode dégradé)", exc_info=True)
            self._attach_prix_warnings(response, request)
        return response

    @staticmethod
    def _refus_fournisseur(request, fournisseur_id):
        """AAPV29 — garde unique (statut bloqué XPUR4 + onboarding NTP2P7)
        d'un fournisseur NOMMÉ dans le corps : Response 409 ou None (ENF11 :
        fournisseur bloqué = état, pas un corps invalide)."""
        if not fournisseur_id:
            return None
        from ..services import exiger_fournisseur_commandable
        fournisseur = Fournisseur.objects.filter(
            pk=fournisseur_id, company=request.user.company).first()
        if fournisseur is None:
            return None
        try:
            exiger_fournisseur_commandable(request.user.company, fournisseur)
        except EtatIncompatible as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        return None

    def update(self, request, *args, **kwargs):
        # XPUR18 — un BCF ENVOYE/RECU se modifie UNIQUEMENT via l'action
        # `reviser` (tracée + ré-approbation) : l'édition directe (PUT/PATCH)
        # est refusée après l'envoi. Un BROUILLON garde l'édition normale
        # (comportement historique inchangé).
        bc = self.get_object()
        # ACNC21 — statut relu SOUS VERROU jusqu'à l'écriture (super().update
        # relit le BCF verrouillé) : un « Envoyer » croisé ⇒ 409.
        with transaction.atomic():
            bc = BonCommandeFournisseur.objects.select_for_update().get(pk=bc.pk)
            if bc.statut in (
                BonCommandeFournisseur.Statut.ENVOYE,
                BonCommandeFournisseur.Statut.RECU,
            ):
                return Response(
                    {'detail': (
                        "Ce BCF a été envoyé : utilisez l'action « réviser » "
                        'pour le modifier (traçabilité + ré-approbation).')},
                    status=status.HTTP_409_CONFLICT)
            from ..utils.params import id_corps
            donnees = request.data if hasattr(request.data, 'get') else {}
            nouveau = id_corps(donnees.get('fournisseur'))
            if nouveau and nouveau != bc.fournisseur_id:  # AAPV29 — réaffectation gardée
                refus = self._refus_fournisseur(request, nouveau)
                if refus is not None:
                    return refus
            response = super().update(request, *args, **kwargs)
            if response.status_code == status.HTTP_200_OK:
                self._attach_prix_warnings(response, request)
        return response

    @extend_schema(
        request=BcfReviserCorps,
        responses={200: BcfSuiviSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='reviser')
    def reviser(self, request, pk=None):
        """XPUR18 — SEUL chemin de modification d'un BCF déjà ENVOYE/RECU :
        journalise chaque changement (ancien→nouveau, records.Comment),
        incrémente `revision`, ré-exige une approbation FG312 si le montant
        augmente au-delà du seuil en vigueur. Corps optionnel :
        ``{"date_commande": "...", "date_livraison_prevue": "...",
        "note": "...", "lignes": [{"id": <id>, "quantite": ..., "prix_achat_unitaire": ..., "designation":
        "..."}]}``."""
        from ..services import reviser_bcf
        bc = self.get_object()
        saisie = valider_corps(BcfReviserCorps, request)
        date_commande = saisie.get('date_commande')
        date_livraison = saisie.get('date_livraison_prevue')
        try:
            # Quantité × prix qui ne tiendrait pas en base : 409, rien d'écrit
            # (la transaction est annulée avec l'exception).
            with transaction.atomic():
                bc, reapprobation_requise = reviser_bcf(
                    request.user.company, request.user, bc,
                    lignes=saisie.get('lignes'),
                    date_commande=date_commande and date_commande.isoformat(),
                    date_livraison_prevue=date_livraison and date_livraison.isoformat(),
                    note=saisie.get('note'),
                )
                controler_capacite_bcf(bc)
        except EtatIncompatible as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        data = self.get_serializer(bc).data
        data['reapprobation_requise'] = reapprobation_requise
        return Response(data)

    def _attach_prix_warnings(self, response, request):
        """XPUR13 — WARNING (non bloquant) : ajoute `prix_warnings` à la
        réponse pour chaque ligne dont le prix saisi dépasse le contrat en
        vigueur ou dévie au-delà du seuil société. Ne bloque jamais la
        création/mise à jour."""
        try:
            from ..services import check_prix_ligne_bcf
            fournisseur_id = response.data.get('fournisseur')
            lignes = response.data.get('lignes') or []
            prix_warnings = []
            for ligne in lignes:
                produit_id = ligne.get('produit')
                prix_saisi = ligne.get('prix_achat_unitaire')
                if not produit_id or prix_saisi is None:
                    continue
                result = check_prix_ligne_bcf(
                    request.user.company, produit_id=produit_id,
                    fournisseur_id=fournisseur_id, prix_saisi=prix_saisi)
                if result['warnings']:
                    prix_warnings.append({
                        'ligne_id': ligne.get('id'),
                        'produit': produit_id,
                        'warnings': result['warnings'],
                    })
            if prix_warnings:
                response.data['prix_warnings'] = prix_warnings
        except Exception:  # noqa: BLE001 — le warning ne casse jamais (D-ENF22-BLE001)
            logger.warning(
                "bon_commande_fournisseur.BonCommandeFournisseurViewSet._attach_prix_warnings "
                ": erreur ignorée (mode dégradé)", exc_info=True)

    @extend_schema(request=None, responses={200: BcfSuiviSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='envoyer')
    def envoyer(self, request, pk=None):
        bc = self.get_object()
        if bc.statut != BonCommandeFournisseur.Statut.BROUILLON:
            return Response(
                {'detail': 'Seul un BCF en brouillon peut être envoyé.'},
                status=status.HTTP_409_CONFLICT,
            )
        # YPROC4 — l'approbation par palier (FG312) doit BLOQUER l'envoi :
        # sans seuil configuré pour la société, comportement strictement
        # inchangé (le sélecteur renvoie True). Import paresseux (précédent
        # existant : stock.services.reserved_quantity importe déjà
        # apps.installations.selectors en lazy).
        refus = self._refus_approbation(bc)
        if refus is not None:
            return refus
        noter(bc, request.user, '', True)  # ASTK292 — canal non dit
        self._mark_bcf_envoye(bc)
        return Response(self.get_serializer(self.get_object()).data)

    # headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
    @extend_schema(request=ConfirmerEnvoiCorps,
                   responses={200: BcfSuiviSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='confirmer-envoi')
    def confirmer_envoi(self, request, pk=None):
        """« L'avez-vous envoyé ? » — oui : la commande passe « envoyée ».

        Mêmes gardes que ``envoyer``. Hors brouillon : ne vaut que pour une
        relance ouverte sur ce canal, sinon 409."""
        bc = self.get_object()
        return self._avec_idempotence(
            request, lambda: self._confirmer_envoi(request, bc), suffixe=f'confirmer_envoi.{bc.pk}')

    def _confirmer_envoi(self, request, bc):
        canal = valider_corps(ConfirmerEnvoiCorps, request)['canal']
        with transaction.atomic():
            # Verrou : deux réponses simultanées n'écrivent qu'un envoi.
            bc = BonCommandeFournisseur.objects.select_for_update().get(
                pk=bc.pk, company=request.user.company)
            if bc.statut == BonCommandeFournisseur.Statut.BROUILLON:
                refus = self._refus_approbation(bc)
                if refus is not None:
                    return refus
                noter(bc, request.user, canal, True)
                self._mark_bcf_envoye(bc)
                tracer_envoi(bc, canal, request.user)
            elif not (bc.statut in (BonCommandeFournisseur.Statut.ENVOYE,
                                    BonCommandeFournisseur.Statut.RECU)
                      and confirmer_relance(bc, canal, request.user)):
                return Response(
                    {'detail': 'Seule une commande en brouillon peut être '
                               'marquée envoyée.'},
                    status=status.HTTP_409_CONFLICT)
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request=corps('BcfAnnulerCorps', motif_annulation=serializers.CharField(
                       validators=[RegexValidator(MOTIF_NON_BLANC_SANS_NUL)])),
                   responses={200: BcfSuiviSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='annuler')
    def annuler(self, request, pk=None):
        bc = self.get_object()
        entrees = receptions_entrees(bc)
        if bc.statut == BonCommandeFournisseur.Statut.RECU:
            return Response(
                {'detail': 'Un BCF entièrement reçu ne peut pas être annulé.'},
                status=status.HTTP_409_CONFLICT,
            )
        # AAPV62 — un BCF facturé ou acompté ne s'annule pas (AP orpheline).
        from ..services import motif_bcf_engage
        engage = motif_bcf_engage(bc)
        if engage:
            return Response({'detail': f'{engage} : annulation refusée.'},
                            status=status.HTTP_409_CONFLICT)
        # ZPUR11 — motif OBLIGATOIRE (400 si vide), tracé horodaté + acteur.
        # ENF11 (nocturne 15/10) — même prédicat que le motif publié (texte
        # non blanc, sans caractère nul) : un nul faisait un ValueError SQL (500).
        motif = corps_objet(request).get('motif_annulation')
        motif = motif.strip() if isinstance(motif, str) and '\x00' not in motif else ''
        if not motif:
            return Response(
                {'detail': "Un motif d'annulation est requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # YPROC7 — cascade : les réceptions brouillon de ce BCF ne doivent
        # plus jamais être confirmables, et le créateur est notifié
        # (best-effort). Un BCF partiellement reçu reste annulable
        # (comportement inchangé) ; le détail des quantités déjà entrées en
        # stock est renvoyé pour décision (retour fournisseur éventuel).
        from ..services import annuler_bcf_cascade, log_bcf_chatter
        with transaction.atomic():  # AAPV17 — l'abonné (DA rouverte) est obligatoire
            verrouiller_pour_annulation(bc, entrees)
            bc.statut = BonCommandeFournisseur.Statut.ANNULE
            bc.motif_annulation = motif
            bc.save(update_fields=['statut', 'motif_annulation'])
            log_bcf_chatter(
                bc, user=request.user,
                body=f'BCF annulé — motif : {motif}')
            detail_cascade = annuler_bcf_cascade(bc, user=request.user)
        data = self.get_serializer(bc).data
        data['cascade'] = detail_cascade
        return Response(data)

    @extend_schema(request=None, responses={200: BcfSuiviSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='rouvrir')
    def rouvrir(self, request, pk=None):
        """ZPUR11 — réouvre un BCF ANNULE en BROUILLON (jamais si des
        réceptions CONFIRME existent — refus explicite 409). Journalise la
        réouverture (chatter, acteur + horodatage)."""
        bc = self.get_object()
        if bc.statut != BonCommandeFournisseur.Statut.ANNULE:
            return Response(
                {'detail': 'Seul un BCF annulé peut être réouvert.'},
                status=status.HTTP_409_CONFLICT,
            )
        if bc.receptions.filter(
                statut=ReceptionFournisseur.Statut.CONFIRME).exists():
            return Response(
                {'detail': (
                    'Ce BCF a des réceptions confirmées : impossible de le '
                    'réouvrir.')},
                status=status.HTTP_409_CONFLICT,
            )
        refus = self._refus_fournisseur(request, bc.fournisseur_id)  # AAPV29
        if refus is not None:
            return refus
        from apps.installations.services import recommander_demande_achat_bcf_rouvert
        with transaction.atomic():  # AAPV85 (D-AAPV-5) : DA re-commandée ou 409 nommé
            recommander_demande_achat_bcf_rouvert(bc, user=request.user)
            bc.statut = BonCommandeFournisseur.Statut.BROUILLON
            bc.save(update_fields=['statut'])
        from ..services import log_bcf_chatter
        log_bcf_chatter(
            bc, user=request.user,
            body='BCF réouvert (repassé en brouillon).')
        return Response(self.get_serializer(bc).data)

    @extend_schema(request=BcfConfirmerCorps, responses=BcfSuiviSerializer)
    @action(detail=True, methods=['post'], url_path='confirmer')
    def confirmer(self, request, pk=None):
        """XPUR7 — accusé de commande fournisseur : date confirmée + numéro
        de confirmation. La date DEMANDÉE d'origine (`date_livraison_prevue`)
        n'est jamais écrasée (préserve l'OTD promis-vs-reçu). Corps :
        ``{"date_confirmee_fournisseur": "YYYY-MM-DD",
        "numero_confirmation_fournisseur": "..."}``."""
        bc = self.get_object()
        saisie = valider_corps(BcfConfirmerCorps, request)
        bc.date_confirmee_fournisseur = saisie['date_confirmee_fournisseur']
        bc.numero_confirmation_fournisseur = (
            saisie.get('numero_confirmation_fournisseur') or '')
        bc.save(update_fields=[
            'date_confirmee_fournisseur', 'numero_confirmation_fournisseur'])
        return Response(self.get_serializer(bc).data)

    @extend_schema(parameters=[P('fournisseur', INT, True, 'Fournisseur (id)', mini=1, maxi=2147483647),
                               P('produits', STR, False, 'Ids produits séparés par virgule')],
                   responses=LISTE)
    @action(detail=False, methods=['get'], url_path='bcf-similaires')
    def bcf_similaires(self, request):
        """XPUR11 — panneau « BCF ouverts similaires » : BCF brouillon/envoyé
        du même fournisseur (optionnellement filtrés aux produits communs).
        Query params : ``fournisseur`` (requis), ``produits`` (ids séparés
        par virgule, optionnel). LECTURE SEULE, jamais bloquant."""
        from ..services import bcf_similaires_ouverts
        fournisseur_id = id_requete_ou_400(request, 'fournisseur')
        if not fournisseur_id:
            return Response(
                {'detail': 'Le paramètre fournisseur est requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        produits_param = request.query_params.get('produits') or ''
        produit_ids = [
            int(p) for p in produits_param.split(',')
            if p.strip().isascii() and p.strip().isdigit() and len(p.strip()) <= 9
        ]
        similaires = bcf_similaires_ouverts(
            request.user.company, fournisseur_id=fournisseur_id,
            produit_ids=produit_ids)
        return Response(similaires)

    @extend_schema(parameters=[P('produit', ID_ENTIER, True, 'Produit (id)'),
                               P('fournisseur', ID_OU_VIDE, False, 'Fournisseur (id)')], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='historique-prix')
    def historique_prix(self, request):
        """XPUR13 — popover « historique des prix » : derniers achats (toutes
        sources) d'un produit, optionnellement filtrés à un fournisseur.
        Query params : ``produit`` (requis), ``fournisseur`` (optionnel).
        LECTURE SEULE."""
        from ..services import historique_prix_produit
        from ..utils.params import id_requete_ou_400
        produit_id = id_requete_ou_400(request, 'produit')
        if not produit_id:
            return Response(
                {'detail': 'Le paramètre produit est requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        fournisseur_id = id_requete_ou_400(request, 'fournisseur')
        historique = historique_prix_produit(
            request.user.company, produit_id, fournisseur_id=fournisseur_id)
        return Response(historique)

    @extend_schema(parameters=[P('fournisseur', INT, False, 'Fournisseur (id)'),
                               P('date_debut', DATE_OU_VIDE), P('date_fin', DATE_OU_VIDE)],
                   responses=LISTE)
    @action(detail=False, methods=['get'], url_path='achats-hors-contrat')
    def achats_hors_contrat(self, request):
        """XPUR13 — rapport « achats hors contrat » : lignes de BCF dont le
        prix dépasse le prix convenu du contrat en vigueur, filtrable par
        fournisseur/période. LECTURE SEULE."""
        from ..services import rapport_achats_hors_contrat
        from ..utils.params import date_ou_400, entier_ou_400
        fournisseur_id = entier_ou_400(
            request.query_params.get('fournisseur'), 'fournisseur')
        date_debut = date_ou_400(
            request.query_params.get('date_debut'), 'date_debut')
        date_fin = date_ou_400(request.query_params.get('date_fin'), 'date_fin')
        rapport = rapport_achats_hors_contrat(
            request.user.company, fournisseur_id=fournisseur_id,
            date_debut=date_debut, date_fin=date_fin)
        return Response(rapport)

    @extend_schema(responses=LISTE)
    @action(detail=False, methods=['get'], url_path='suggestions-consolidation')
    def suggestions_consolidation(self, request):
        """NTP2P21 — suggestions de fusion des BCF brouillon vers un même
        fournisseur créés la même semaine (LECTURE SEULE, ne fusionne rien —
        l'acheteur confirme via l'action existante `fusionner`, ZPUR6)."""
        from ..selectors import suggestions_consolidation_bcf
        suggestions = suggestions_consolidation_bcf(request.user.company)
        # ASTK10 (D-ASTK-2) — montant d'achat de chaque BCF retiré sans
        # `prix_achat_voir` (la suggestion de fusion reste utilisable).
        if not getattr(request.user, 'can_view_buy_prices', True):
            for groupe in suggestions:
                for bon in groupe.get('bons_commande') or []:
                    bon.pop('montant', None)
        return Response(suggestions)

    @extend_schema(responses=BcfSuiviSerializer(many=True))
    @action(detail=False, methods=['get'], url_path='en-retard',
            pagination_class=None)
    def en_retard(self, request):
        """XPUR7 — liste des BCF ENVOYE en retard (prévue/confirmée dépassée
        sans réception complète). LECTURE SEULE."""
        from ..services import bcf_en_retard_list
        ids = [bc.pk for bc in bcf_en_retard_list(request.user.company)]
        # Relues avec les préchargements de la liste : requêtes constantes.
        par_id = {bc.pk: bc for bc in self.queryset.filter(
            company=request.user.company, pk__in=ids)}
        en_retard = [par_id[pk] for pk in ids]
        return Response(self.get_serializer(en_retard, many=True).data)

    @extend_schema(request=BcfRecevoirAvecNoteCorps,
                   responses={200: BcfRecuSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='recevoir')
    def recevoir(self, request, pk=None):
        """Réception (totale ou partielle) — incrémente le stock par ENTREE.

        Corps : {"receptions": [{"ligne": <id>, "quantite": <int>}, ...],
        "note": <texte facultatif>}. ``quantite`` est le COMPTÉ.
        Idempotent/sûr : on ne reçoit jamais plus que le reste dû ; le stock
        n'augmente que des quantités effectivement reçues.

        ASTK62 (C-ASTK-013) — plus de réimplémentation inline : l'action
        CRÉE une ``ReceptionFournisseur`` (lignes = le plan validé ici) puis
        appelle ``confirm_reception_fournisseur``, dans UNE transaction.
        Contrôle qualité, lots, séries, destination (dépôt / livraison
        directe chantier), événement de confirmation (GR/IR, réservation MTO,
        séries), annulation et facturation sont donc IDENTIQUES par les deux
        portes ; la réception créée est visible, annulable et facturable. Une
        quantité non entière répond 400 (plus de ``int()`` muet). Réponse :
        le BCF sérialisé, plus ``trop_recu`` (liste vide s'il n'y en a pas)
        et ``reception`` {id, reference}.
        """
        # ACNC23 — même ``Idempotency-Key`` + même corps ⇒ une seule réception.
        return self._avec_idempotence(request, lambda: self._recevoir(request), suffixe=f'recevoir.{pk}')

    def _recevoir(self, request):
        bc = self.get_object()
        saisie = valider_corps(BcfRecevoirAvecNoteCorps, request)
        if bc.statut in (
            BonCommandeFournisseur.Statut.BROUILLON,
            BonCommandeFournisseur.Statut.ANNULE,
            BonCommandeFournisseur.Statut.RECU,
        ):
            return Response(
                {'detail': (
                    'Seul un BCF envoyé (non encore entièrement reçu) '
                    'peut recevoir des quantités.'
                )},
                status=status.HTTP_409_CONFLICT,
            )

        # Index par id de ligne (scopé à ce BC uniquement).
        lignes = {ligne.id: ligne for ligne in bc.lignes.select_related(
            'produit')}
        from ..services import (
            convertir_en_unites_stock, resoudre_conditionnement,
        )
        plan = []
        for rec in saisie['receptions']:
            ligne = lignes.get(rec['ligne'])
            # ASTK2 — une ligne (héritée) pointant le produit d'une autre
            # société est traitée comme absente : jamais son stock touché.
            if ligne is not None and ligne.produit_id is not None and (
                    ligne.produit.company_id != bc.company_id):
                ligne = None
            if ligne is None:  # identifiant inconnu de CE bon : 404, comme un id de chemin
                return Response(
                    {'detail': f'Ligne {rec["ligne"]} introuvable sur ce BCF.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            qte = rec['quantite']
            # XSTK15 — conditionnement optionnel (touret/carton…) : la
            # quantité saisie compte des CONDITIONNEMENTS, convertie en
            # unités de stock avant tout plafonnement (comportement
            # historique inchangé quand aucun conditionnement n'est fourni).
            if rec.get('conditionnement') or rec.get('conditionnement_code_barres'):
                conditionnement = resoudre_conditionnement(
                    bc.company,
                    conditionnement_id=rec.get('conditionnement'),
                    code_barres=rec.get('conditionnement_code_barres'))
                if conditionnement is None:  # nommé mais inconnu : jamais des unités de stock devinées
                    return Response(
                        {'detail': 'Conditionnement introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
                qte = convertir_en_unites_stock(qte, conditionnement)
            # La ligne de réception garde le COMPTÉ ; seule la confirmation
            # plafonne au reste dû et dit le surplus (``trop_recu``).
            compte, qte = qte, min(qte, ligne.quantite_restante)
            series = rec.get('numeros_serie') or []
            from ..services import motif_series_en_trop  # ACHT122/AAPV68 : règle unique
            motif_series = motif_series_en_trop(len(series), compte)
            if motif_series:
                return Response({'detail': motif_series, 'produit': ligne.produit_id,
                                 'numero': str(series[compte]).strip()}, status=status.HTTP_400_BAD_REQUEST)
            rec['series_en_trop'] = series[qte:]  # leurs unités n'entrent pas
            if compte > 0 or rec.get('abimes'):
                plan.append((ligne, compte, series[:qte], (rec.get('numero_lot') or '').strip() or None,
                             rec.get('date_peremption')))  # AAPV39

        # Une livraison peut ne contenir QUE des articles hors commande.
        if (plan or not saisie.get('autres')) and not any(
                ligne.quantite_restante > 0 for ligne, *_reste in plan):
            return Response(
                {'detail': 'Rien à recevoir (quantités déjà reçues).'},
                status=status.HTTP_409_CONFLICT,
            )

        from django.utils import timezone
        from ..services import confirm_reception_fournisseur
        today = timezone.now().date()
        try:
            with transaction.atomic():
                verrouiller_commande(bc.pk)

                def _creer(reference):
                    return ReceptionFournisseur.objects.create(
                        company=bc.company, reference=reference,
                        bon_commande=bc,
                        statut=ReceptionFournisseur.Statut.BROUILLON,
                        date_reception=today, recu_par=request.user,
                        created_by=request.user,
                        note=note_reception(bc, saisie))

                reception = create_with_reference(
                    ReceptionFournisseur, 'REC', bc.company, _creer)
                for ligne, qte, series, lot, peremption in plan:
                    reception.lignes.create(
                        ligne_commande=ligne,
                        produit=ligne.produit if ligne.produit_id else None,
                        quantite=qte, numeros_serie=series or None,
                        numero_lot=lot, date_peremption=peremption)
                enregistrer_a_la_reception(reception, saisie)  # ASTK291
                # ASTK62 — survivant UNIQUE (XPUR16 lignes libres, XPUR23
                # destination, YPROC* GR/IR + réservation, NTWMS34 qualité,
                # XSTK6 lots) : la confirmation de réception.
                confirm_reception_fournisseur(reception, request.user)
        except EtatIncompatible as exc:
            return Response(corps_du_refus(exc), status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        bc.refresh_from_db()
        bc.trop_recu, bc.reception = lignes_trop_recu(reception), reception
        return Response(BcfRecuSerializer(bc, context=self.get_serializer_context()).data)

    @extend_schema(responses={PDF: BINARY})
    @action(detail=True, methods=['get'], url_path='pdf')
    def generer_pdf(self, request, pk=None):
        """PDF fournisseur (INTERNE — montre les prix d'achat). Jamais un
        document client."""
        from ..utils.pdf_fournisseur import generate_bcf_pdf
        bc = self.get_object()
        pdf_bytes = generate_bcf_pdf(bc)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        # QD2 — nom cohérent (société _ type _ fournisseur _ référence). Le
        # segment « fournisseur » réutilise le paramètre client du helper
        # (Fournisseur porte .nom) — jamais de prix d'achat dans le nom.
        from apps.ventes.utils.filenames import document_filename
        filename = document_filename(
            'Bon-de-commande', bc.reference,
            client=bc.fournisseur if bc.fournisseur_id else None,
            company=bc.company)
        response['Content-Disposition'] = (
            f'inline; filename="{filename}"')
        return response

    @extend_schema(responses=LISTE)
    @action(detail=True, methods=['get'], url_path='lignes-import')  # headless: D-ENF15-STOCK-22
    def lignes_import(self, request, pk=None):
        """XSTK19 — lignes candidates pour un dossier d'import ADII,
        pré-remplies (code SH + pays d'origine) depuis les SKUs de ce BCF."""
        from ..selectors import lignes_import_depuis_bcf
        bc = self.get_object()
        return Response(lignes_import_depuis_bcf(request.user.company, bc.pk))

    @extend_schema(request=None, responses={201: BcfSuiviSerializer})
    @action(detail=True, methods=['post'], url_path='dupliquer')
    def dupliquer(self, request, pk=None):
        """ZPUR4 — clone ce BCF en un nouveau BROUILLON (nouvelle référence,
        quantités reçues à zéro, statut réinitialisé), copiant fournisseur +
        lignes. La source n'est jamais modifiée."""
        from ..services import dupliquer_bcf
        bc = self.get_object()
        try:
            clone = dupliquer_bcf(request.user.company, request.user, bc)
        except EtatIncompatible as exc:  # AAPV29 — fournisseur bloqué
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        return Response(
            self.get_serializer(clone).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=corps('BcfFusionnerCorps',
                                 bons_commande=serializers.ListField(child=serializers.IntegerField(),
                                                                     min_length=2)),
                   responses={201: BcfSuiviSerializer})
    @action(detail=False, methods=['post'], url_path='fusionner')
    def fusionner(self, request):
        """ZPUR6 — fusionne plusieurs BCF BROUILLON du MÊME fournisseur (et
        de cette société) en un BCF cible unique aux quantités cumulées par
        produit ; les BCF sources passent en `annule` avec une note de
        fusion. Corps : ``{"bons_commande": [id, id, ...]}`` (≥ 2 requis)."""
        from ..services import fusionner_bcf
        ids = (request.data.get('bons_commande') or []
               if isinstance(request.data, dict) else [])
        if not isinstance(ids, list) or any(
                isinstance(i, bool) or not isinstance(i, int) for i in ids):
            return Response(
                {'detail': 'bons_commande doit être une liste d\'ids.'},
                status=status.HTTP_400_BAD_REQUEST)
        try:
            cible = fusionner_bcf(request.user.company, request.user, ids)
        except IntrouvableMetier as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except EtatIncompatible as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            self.get_serializer(cible).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={201: FactureFournisseurSerializer, 409: detail_reponse()})
    @action(detail=True, methods=['post'], url_path='facturer')
    def facturer(self, request, pk=None):
        """ZPUR1 — facture DIRECTEMENT ce BCF depuis ses lignes « sur
        commande » (`Produit.politique_facturation_achat`), SANS exiger de
        réception préalable. Les lignes « sur réception » (défaut) restent
        hors de ce chemin — elles ne se facturent que via FG56
        (`receptions-fournisseur/{id}/facturer/`)."""
        from ..services import facturer_bcf_sur_commande
        bc = self.get_object()
        try:
            facture = facturer_bcf_sur_commande(
                company=request.user.company, user=request.user,
                bon_commande=bc)
        except EtatIncompatible as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(
            FactureFournisseurSerializer(
                facture, context={'request': request}).data,
            status=status.HTTP_201_CREATED)
