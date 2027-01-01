from apps.ventes.openapi_params import ENTITE, entier_requete, qint
from drf_spectacular.utils import extend_schema, extend_schema_view
from apps.ventes.views import openapi_docs as D
from rest_framework.parsers import JSONParser
from rest_framework import filters
from apps.ventes.models import Facture
from apps.facturation.serializers import (
    FactureListeSerializer, FactureSerializer, FactureWriteSerializer)
from .facture_cycle import PEUT_ANNULER, FactureCycleActionsMixin
from .facture_documents import FactureDocumentsActionsMixin
from .facture_encaissement import FactureEncaissementActionsMixin
from .facture_lot import FactureLotActionsMixin
from .facture_recouvrement import FactureRecouvrementActionsMixin
from .facture_rectificatifs import FactureRectificatifsActionsMixin
from django.db import transaction
from .facture_portes import (  # AFAC66 / VNT89 / ACNC76
    refuser_portes_fermees, refuser_portes_sous_verrou)
from .facture_gardes import MOTIF_SANS_ENCAISSER, PeutEncaisser  # ADRG3
from rest_framework.exceptions import PermissionDenied
from apps.ventes.gardes_lecture import LectureFactures  # ERR-ASEC11-LISTE-FACTURES
from authentication.permissions import (
    IsAnyRole,
    IsResponsableOrAdmin,
    IsAdminRole,
    IsAdminOrResponsableTier,
)
from apps.roles.permissions import DroitDeLaGrille  # ASEC50 / D-ASEC-50
from core.conflit_etat import ConflitEtat
from core.texte_libre import voit_montants_vente
from core.events import facture_annulee  # ACSV112
from core.idempotency import IdempotentCreateMixin  # ACNC2
from core.permissions import declared_action_permissions

# ZFAC11 — `arrondir_au_pas` ré-exporté (déplacé dans domain/encaissements.py).
from apps.ventes.domain.encaissements import arrondir_au_pas
from authentication.scoping import scope_queryset
from core.viewsets import CompanyScopedModelViewSet
from core.pagination import OrdreTotalMixin  # ERR-FACTURES-LISTE-ORDRE-INSTABLE
from core.entite_scoping import EntiteScopeMixin
from apps.ventes.utils.company_settings import create_provisoire

__all__ = ['arrondir_au_pas']  # ré-export ZFAC11
READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# XFAC24/ATOT9/ATOT41 (D-ATOT-1) — LA liste des champs FIGÉS d'une facture
# dès qu'elle quitte le brouillon, QUEL QUE SOIT `factures_immuables` : une
# facture émise se corrige par avoir (ou `remettre-brouillon`), jamais en
# place. Refus dès que la VALEUR change (`argent_modifie`) ; l'admin la lit.
FACTURE_CHAMPS_FINANCIERS = frozenset([
    'client', 'montant_ht', 'montant_tva', 'montant_ttc', 'remise_globale',
    'taux_tva', 'escompte_pct', 'escompte_jours', 'pourcentage',
    'type_facture', 'arrondi_pas', 'arrondi_unites', 'ventilation_tva',
    'retenue_garantie_mad', 'devise', 'taux_change',
    # AARG28 — une facture émise ne quitte jamais sa vente (mise à nul comprise).
    'devis', 'bon_commande',
    # AARG49 — imprimés sur le PDF envoyé (objet ; art. 145 CGI).
    'libelle', 'date_livraison',
])
#: ADRG3 (D-ASEC-VER-1) — hors brouillon, suspendre/décaler la relance exige ``encaisser``.
FACTURE_CHAMPS_RELANCE = frozenset([
    'exclu_relances', 'exclu_relances_jusquau', 'contestee_le',
    'motif_contestation', 'prochaine_relance', 'date_echeance'])
MESSAGE_MONTANT_FIGE = (
    'Montant figé après émission : corrigez par un avoir '
    '(ou remettez la facture en brouillon).')


def _montant_devis_retenu(vue, facture):
    """D-CHL5-81 — acompte en brouillon dont le montant diffère de celui du
    devis : 409 marqué tant que ``montant_retenu`` ne dit pas lequel garder.
    Rend le montant du devis s'il est retenu, sinon ``None``."""
    from apps.ventes.domain.facturation_vente import montant_devis_divergent
    montant = montant_devis_divergent(facture)
    if montant is None:
        return None
    request = vue.request
    choix = request.data.get('montant_retenu')
    if choix == 'facture':
        return None
    if choix == 'devis':
        for garde in (IsAdminOrResponsableTier, IsResponsableOrAdmin):
            if not garde().has_permission(request, vue):
                raise PermissionDenied({'detail': (
                    "Changer le montant d'une facture exige le palier "
                    'responsable.')})
        return montant
    corps = {
        'code': 'montant_devis_different',
        'detail': ("Le montant de cet acompte dans le devis diffère de celui "
                   'de la facture en brouillon : choisissez lequel garder.'),
    }
    if voit_montants_vente(request.user):
        corps['montant_facture'] = str(facture.montant_ttc)
        corps['montant_devis'] = str(montant)
    raise ConflitEtat(corps)


def _prendre_montant_devis(request, serializer):
    """Le brouillon prend le montant du devis, dont l'échéancier garde sa
    forme ; la réponse sert la facture relue."""
    from apps.ventes.domain.facturation_vente import (
        FacturationVenteRefusee, prendre_montant_du_devis)
    try:
        serializer.instance = prendre_montant_du_devis(
            serializer.instance, user=request.user)
    except FacturationVenteRefusee as exc:
        raise ConflitEtat(exc.corps)


def _rappels_prepares():
    """Rappels WhatsApp préparés, en UNE requête pour toute la page."""
    from django.db.models import Prefetch

    from apps.ventes.activity import DEBUT_RAPPEL_PREPARE
    from apps.ventes.models import FactureActivity
    return Prefetch('activites', to_attr='rappels_prepares',
                    queryset=FactureActivity.objects.filter(
                        kind=FactureActivity.Kind.NOTE,
                        body__startswith=DEBUT_RAPPEL_PREPARE))


@extend_schema_view(list=extend_schema(
    parameters=[ENTITE, qint('client', desc="Filtre optionnel par client.")]),
    create=extend_schema(request=D.FactureCreationSerializer),  # VNT89
    # VNT14 — seul un « BROUILLON-<id> » se supprime : 409 sinon (ENF11).
    destroy=extend_schema(
        responses={204: None, 409: D.ErreurSuppressionFacture}))
class FactureViewSet(OrdreTotalMixin, FactureCycleActionsMixin,
                     FactureEncaissementActionsMixin,
                     FactureRectificatifsActionsMixin,
                     FactureDocumentsActionsMixin,
                     FactureRecouvrementActionsMixin,
                     FactureLotActionsMixin, EntiteScopeMixin,
                     IdempotentCreateMixin,  # ACNC2 — sans en-tête : create inchangé
                     CompanyScopedModelViewSet):
    parser_classes = [JSONParser]  # ENF11/D2 : aucun envoi de fichier
    # api-fuzz-full 24/10 — FactureWriteSerializer porte IdInconnu404Mixin :
    # l'entité inconnue/étrangère répond 404 comme les autres FK.
    entite_inconnue_404 = True
    # ARC5 — sweep TenantMixin : base transverse unique (CompanyScopedModelViewSet
    # = TenantMixin + ModelViewSet). get_queryset/perform_create/perform_update/
    # get_permissions SURCHARGENT la base : scoping société et matrice 401/403/404
    # IDENTIQUES (règle #4 : aucun statut/sérialisation Facture touché ; la facture
    # garde son PDF légacy séparé, hors périmètre du moteur devis).
    # AUD157 (FAC-14) — LE PRÉFETCH DIT CE QUE LE SÉRIALISEUR LIT :
    # `FactureSerializer` lit, par facture, paiements imbriqués, avoirs,
    # `montant_paye` / `montant_du` (paiements, affectations, notes de débit,
    # retenues) et `mentions_manquantes` (≈6 requêtes par facture sans lui).
    # Résidu : `PaiementSerializer` imbriqué expose `montant_disponible`
    # (`Paiement.affectations`) — préfetcher la relation sert `.all()` ET
    # `.exists()` depuis le cache. `avoirs__lignes` / `notes_debit__lignes` :
    # le `total_ttc` d'un document non figé retombe sur SES lignes.
    queryset = Facture.objects.select_related(
        'client', 'created_by', 'bon_commande', 'devis', 'updated_by',
        'company', 'devis__bon_commande',
    ).prefetch_related(
        'lignes', 'paiements', 'paiements__affectations',
        'avoirs', 'avoirs__lignes',
        'notes_debit', 'notes_debit__lignes', 'retenues_subies',
        'affectations_paiement__paiement',
    ).all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        'reference', 'client__nom', 'client__prenom', 'client__email'
    ]
    ordering_fields = [
        'date_emission', 'date_echeance', 'statut', 'reference'
    ]
    ordering = ['-date_emission', '-id']  # ERR-FACTURES-LISTE-ORDRE-INSTABLE

    def get_queryset(self):
        qs = super().get_queryset()
        # AFAC17/ENF — `?client=` (réaffectation d'un paiement : factures du
        # MÊME client) ; CI #997 (2) : une valeur non entière ou répétée → 400
        # nommé (elle était ignorée en silence).
        client = (entier_requete(self.request, 'client')
                  if self.action == 'list' else None)
        if client is not None:
            qs = qs.filter(client_id=client)
        if self.action == 'list':
            qs = qs.prefetch_related('relances', _rappels_prepares())
        # Portée de visibilité (Feature F) — factures créées par soi / l'équipe.
        return scope_queryset(qs, self.request.user, ['created_by'])

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return FactureWriteSerializer
        if self.action == 'list':
            return FactureListeSerializer  # CI #997 : sans les blocs VNT91
        return FactureSerializer

    def get_permissions(self):
        # ASEC29 — la garde DÉCLARÉE par l'@action PRIME (patron AUD421) :
        # sans cette ligne, le ``permission_classes=`` des gestes d'argent
        # était jeté en silence au profit du tiering ci-dessous.
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared
        # ERR-ASEC11-LECTURE-FACTURES (D-ASEC11-LECTURE-FACTURES) — la liste
        # et la fiche exigent ``ventes_voir`` pour un rôle fin (Commercial
        # terrain, Admin RH → 403) ; compte hérité sans rôle fin inchangé.
        if self.action in READ_ACTIONS:
            requete = getattr(self, 'request', None)
            if requete is not None and getattr(requete.user, 'role_id', None):
                return [IsAnyRole(), DroitDeLaGrille('ventes_voir')()]
            return [IsAnyRole()]
        if self.action in [
            'paiements', 'relances', 'emails', 'arrondi_caisse', 'kpis',
        ]:
            # ERR-ASEC11-LISTE-FACTURES — lecture bornée au module Ventes.
            return [LectureFactures()]
        elif self.action in WRITE_ACTIONS + [
            'emettre', 'enregistrer_paiement',
            'generer_pdf', 'telecharger_pdf', 'envoyer_email',
            'relancer', 'relance_apercu', 'exclure_relance', 'whatsapp', 'ubl',
            'dgi_export', 'dgi_conformite', 'dgi_transmettre',
            'bulk', 'lien_paiement', 'revoquer_lien_paiement',
            'retour_client',
            'facturer_penalites', 'consolider', 'abandonner_solde',
            'remettre_brouillon', 'encaissement_groupe',
            # CIQ214 — libérer la retenue de garantie (date de réception
            # définitive) : édition courante du responsable, pas un geste admin.
            'liberer_retenue',
        ]:
            return [IsResponsableOrAdmin()]
        # VNT13 — supprimer un brouillon : même garde qu'annuler,
        # plus ``ventes_supprimer`` (ASEC50 / D-ASEC-50).
        elif self.action == 'destroy':
            return [p() for p in PEUT_ANNULER] + [
                DroitDeLaGrille('ventes_supprimer')()]
        # AUD124 — `marquer_payee` : geste comptable, palier admin.
        elif self.action == 'marquer_payee':
            return [IsAdminRole()]
        # creer_avoir tombe ici → IsAdminRole (création d'avoir = admin).
        return [IsAdminRole()]

    def perform_create(self, serializer):
        from rest_framework.exceptions import ValidationError
        company = self.request.user.company
        # ERR14 — client/bon_commande du corps doivent appartenir à la
        # société (refuse de lier une facture aux enregistrements d'un autre
        # tenant).
        if company is not None:
            client = serializer.validated_data.get('client')
            bon_commande = serializer.validated_data.get('bon_commande')
            if client is not None and client.company_id != company.id:
                raise ValidationError({'client': 'Client inconnu.'})
            if bon_commande is not None and \
                    bon_commande.company_id != company.id:
                raise ValidationError(
                    {'bon_commande': 'Bon de commande inconnu.'})
        # AFAC66 — BC d'un devis ; VNT89 — devis dans le corps : portes FERMÉES
        # (« Facturer la vente » / ``creer-facture`` du BC seulement).
        refuser_portes_fermees(serializer.validated_data)
        # FG52 — devise : si le corps n'en fournit pas, appliquer la devise par
        # défaut de la société (CompanyProfile.devise_defaut), repli MAD.
        save_kwargs = dict(
            created_by=self.request.user,
            company=company,
        )
        if 'devise' not in serializer.validated_data:
            from apps.parametres.models import CompanyProfile
            save_kwargs['devise'] = (
                getattr(CompanyProfile.lire(company=company), 'devise_defaut', '')
                or 'MAD')

        # XFAC12 — escompte : si le corps n'en fournit pas, proposer les
        # défauts société (surchargeables — un devis explicite dans le corps
        # reste prioritaire). NULL/absent des deux côtés = comportement actuel
        # inchangé (aucun escompte).
        from apps.parametres.models import CompanyProfile
        profile = CompanyProfile.lire(company=company)
        if 'escompte_pct' not in serializer.validated_data and \
                getattr(profile, 'escompte_pct_defaut', None) is not None:
            save_kwargs['escompte_pct'] = profile.escompte_pct_defaut
        if 'escompte_jours' not in serializer.validated_data and \
                getattr(profile, 'escompte_jours_defaut', None) is not None:
            save_kwargs['escompte_jours'] = profile.escompte_jours_defaut

        # XFAC18 — workflow de revue : flag OFF (défaut) → rien ne change
        # (revue_statut reste vide). ON et créateur du tier LIMITÉ (menu_tier
        # 'normal' — ex. un rôle Commercial avec seulement ventes_creer, qui
        # passe IsResponsableOrAdmin via ses permissions d'écriture fines mais
        # n'est PAS du palier responsable/admin) → démarre « à valider ». Un
        # responsable/admin qui crée directement n'a pas besoin d'être
        # re-validé.
        from authentication.models import CustomUser
        if getattr(profile, 'revue_factures_active', False) and \
                self.request.user.menu_tier not in (
                    CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE):
            save_kwargs['revue_statut'] = Facture.RevueStatut.A_VALIDER

        # ATOT27 (D-ATOT-5) — brouillon hors série : « BROUILLON-<id> ».
        with transaction.atomic():  # ACNC76 — BC relu sous verrou avant l'INSERT
            refuser_portes_sous_verrou(serializer.validated_data)
            create_provisoire(
                lambda ref: serializer.save(reference=ref, **save_kwargs),
            )

    def perform_destroy(self, instance):
        """AUD103 (FICHE-DEL) — la suppression d'une facture cesse d'emporter
        les encaissements en cascade (DRF appelait ``instance.delete()`` nu :
        une facture émise/payée partait avec ses ``Paiement``, l'écriture au
        grand livre survivait en orphelin).

        Gardes, plus une traduction :
          1. seul un BROUILLON est supprimable (tout le reste s'ANNULE) ;
          1 bis. VNT14 (D-VNT-1) — seul un « BROUILLON-<id> » : une référence
             LÉGALE remise en brouillon s'annule (409 ``reference_legale``),
             sinon « plus-haut-utilisé + 1 » réutiliserait le numéro ;
          2. aucun paiement, même rejeté (piste d'audit) ;
          3. verrou de période comptable ;
          4. ``ProtectedError`` (avoir, note de débit, intention de paiement
             portail) devient un refus français, plus une 500 non traduite.
        Chaque refus dépend de l'ÉTAT de la facture, pas du corps : 409
        ``ConflitEtat`` (ENF11, ``core/conflit_etat.py``), jamais un 400.

        Passe-outre du directeur (règle fondateur du 03/12/2026) — ces quatre
        refus sont des GELS PAR STATUT : pour le Directeur, le premier revient
        marqué ``passe_outre`` avec l'effet annoncé (ce qui part avec elle, ce
        que devient son numéro) ; sur l'en-tête, la facture est supprimée avec
        ce qui en dépend (``apps/facturation/suppression.py``) et le geste est
        journalisé. Sans l'en-tête, rien ne change pour personne.
        """
        from django.db import transaction
        from django.db.models import ProtectedError
        from core import passe_outre
        from apps.facturation import suppression
        from core.numbering import est_reference_provisoire

        requete = getattr(self, 'request', None)
        user = getattr(requete, 'user', None)
        # ACNC5 (C-ACNC-002) — gardes et suppression portent sur la ligne
        # RELUE SOUS VERROU : un DELETE qui croise « Émettre » attend son
        # verrou puis voit la facture émise, numérotée (409, rien d'effacé).
        with transaction.atomic():
            if instance.devis_id:
                # Même verrou de vente que l'annulation (vente puis facture) :
                # deux gestes croisés se suivent, le stock n'est rendu qu'une fois.
                from apps.ventes.domain.facturation_vente import verrouiller_vente
                verrouiller_vente(instance.devis)
            instance = Facture.objects.select_for_update().get(pk=instance.pk)
            statut_avant = instance.statut
            gels = []  # les refus de l'équipe, dans leur ordre, mot pour mot
            if instance.statut != Facture.Statut.BROUILLON:
                gels.append(suppression.REFUS_NON_BROUILLON)
            if not est_reference_provisoire(instance.reference):
                gels.append(suppression.refus_reference_legale(instance))
            if instance.paiements.exists():
                gels.append(suppression.REFUS_PAIEMENT)
            if suppression.a_des_dependances_protegees(instance):
                gels.append(suppression.REFUS_PROTEGEE)
            pk = instance.pk  # ACSV112 — Django remet ``pk`` à nul à la suppression
            if gels:
                inv = effet = None
                if passe_outre.est_directeur(user):
                    # APOD67 — elle efface les paiements : droit d'encaissement.
                    if not PeutEncaisser().has_permission(requete, self):
                        raise PermissionDenied(MOTIF_SANS_ENCAISSER)
                    inv = suppression.inventaire(instance)
                    bloque = suppression.blocage(instance, inv)
                    if bloque is not None:  # une impasse : jamais proposée
                        raise ConflitEtat(bloque)
                    effet = suppression.effet(instance, inv)
                passe_outre.franchir(
                    gels[0], request=requete, objet=instance, action='delete',
                    geste=(f'Suppression de la facture {instance.reference} '
                           f'({instance.get_statut_display()})'),
                    changes=suppression.changements(instance, inv) if inv else None,
                    effet=effet)
                suppression.supprimer(
                    instance, inv or suppression.inventaire(instance),
                    user=user, statut_avant=statut_avant)
            else:
                try:
                    instance.delete()
                except ProtectedError:
                    raise ConflitEtat(suppression.REFUS_PROTEGEE)
            instance.pk = pk  # ACSV112 — mêmes abonnés que l'annulation d'un brouillon (sav, installations)
        facture_annulee.send(sender=Facture, instance=instance, company=instance.company)

    @transaction.atomic
    def perform_update(self, serializer):
        # Refus d'ÉTAT (facture non brouillon) : 409 ConflitEtat (ENF11).
        # ATOT41 — hors brouillon, tout champ de FACTURE_CHAMPS_FINANCIERS
        # dont la valeur change est refusé, quel que soit le réglage ; les
        # champs non financiers (conditions, notes…) restent libres.
        facture = self.get_object()
        # AFAC66 / VNT89 — mêmes portes fermées en modification (BC d'un
        # devis, devis posé ou changé par le corps).
        refuser_portes_fermees(serializer.validated_data, facture)
        montant_devis = _montant_devis_retenu(self, facture)
        from apps.ventes.domain.facturation_ops import argent_modifie  # ATOT35
        argent_touche = argent_modifie(
            facture, serializer.validated_data, FACTURE_CHAMPS_FINANCIERS)
        if facture.statut != Facture.Statut.BROUILLON and argent_touche:
            raise ConflitEtat({
                'detail': MESSAGE_MONTANT_FIGE,
                'champs_refuses': sorted(argent_touche),
            })
        relance_touchee = argent_modifie(
            facture, serializer.validated_data, FACTURE_CHAMPS_RELANCE)
        if (facture.statut != Facture.Statut.BROUILLON and relance_touchee
                and not PeutEncaisser().has_permission(self.request, self)):
            raise PermissionDenied({'detail': (  # ADRG3
                "Suspendre ou décaler la relance d'une facture émise exige le "
                "droit d'encaissement (encaisser)."),
                'champs_refuses': sorted(relance_touchee)})
        # AARG56 — l'échéance posée d'une émise se reporte, elle ne s'efface pas.
        if (facture.statut != Facture.Statut.BROUILLON and facture.date_echeance
                and serializer.validated_data.get(
                    'date_echeance', facture.date_echeance) is None):
            raise ConflitEtat("L'échéance d'une facture émise ne s'efface pas.")
        # ATOT9 — toute modification d'argent ACCEPTÉE (brouillon) laisse une
        # trace avant/après dans le chatter de la facture.
        avant = {champ: getattr(facture, champ) for champ in argent_touche}
        # VX98 — dernier auteur de modification (server-side, jamais du corps) :
        # alimente la puce de fraîcheur. Pattern created_by.
        # AARG26 — édité à la main : le brouillon n'est plus « automatique ».
        serializer.save(updated_by=self.request.user, **(
            {'acompte_auto_le': None} if facture.acompte_auto_le else {}))
        if montant_devis is not None:
            _prendre_montant_devis(self.request, serializer)
        if argent_touche:
            from apps.ventes.models import FactureActivity
            instance = serializer.instance
            for champ in sorted(argent_touche):
                apres = getattr(instance, champ)
                if apres == avant[champ]:
                    continue
                FactureActivity.objects.create(
                    company=instance.company, facture=instance,
                    user=self.request.user,
                    kind=FactureActivity.Kind.MODIFICATION,
                    field=champ, field_label=champ,
                    old_value='' if avant[champ] is None else str(avant[champ]),
                    new_value='' if apres is None else str(apres),
                    body=(f'Montant modifié sur le brouillon : {champ} '
                          f'{avant[champ]} -> {apres}.'),
                )
