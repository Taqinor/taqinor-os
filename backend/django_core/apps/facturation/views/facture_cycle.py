"""VNT97 — cycle de la facture (émettre, remettre en brouillon, marquer
payée, annuler, montant de tranche) : actions de ``FactureViewSet`` portées par
``FactureCycleActionsMixin``, déplacées telles quelles depuis
``views/facture.py`` (et ``views/facture_montant_tranche.py``, VNT67). Aucune
route dans ``urls.py`` : le routeur les découvre sur le viewset.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from core.formats_fr import formater_montant_court

from authentication.permissions import (
    IsAdminOrResponsableTier, IsAdminRole, IsResponsableOrAdmin,
)
from apps.ventes.views import openapi_docs as D
from apps.ventes.models import Avoir, EmailLog, Facture, FactureActivity
from apps.facturation.serializers import FactureListeSerializer, FactureSerializer
from apps.ventes.utils.corps import valider_corps

from .facture_gardes import PeutEncaisser

#: VNT13 (D-VNT-1, arbitrage 5) — annuler une facture / supprimer un
#: brouillon : palier responsable/admin ET un code d'écriture ``ventes_*``.
#: Jamais un Commercial (codes sans palier), ni un Technicien responsable ou
#: un Admin RH (palier sans code ventes). Remplace IsSuperuserOnly (AUD103) :
#: la garde destructive est désormais ``perform_destroy`` (brouillon seul).
PEUT_ANNULER = [IsAdminOrResponsableTier, IsResponsableOrAdmin]


def _effet_remise_brouillon(facture, argent, envoyee):
    """Passe-outre du directeur — ce que devient la facture remise en
    brouillon, annoncé avant son oui (``passe_outre_effet``)."""
    from decimal import Decimal
    phrases = []
    if argent:
        phrases.append(f"L'argent déjà rattaché ({argent}) reste attaché à la "
                       'facture.')
    phrases.append(f'Elle garde son numéro {facture.reference} ; à sa '
                   'réémission, son statut sera recalculé d\'après ce qui est '
                   'payé.')
    if facture.statut == Facture.Statut.PAYEE and (
            facture.montant_du > Decimal('0.01')):
        phrases.append('Marquée payée sans encaissement enregistré, elle '
                       'redeviendra « émise » à sa réémission.')
    if envoyee:
        phrases.append('Le client a déjà reçu cette facture : la version '
                       'corrigée portera le même numéro'
                       + (' ; la dernière version rendue est gardée.'
                          if facture.fichier_pdf else '.'))
    return ' '.join(phrases)


def _tracer_remise_brouillon(facture, request, argent, envoyee):
    """La ligne « Passe-outre » de la remise en brouillon ; APOD69 — envoyée,
    sa dernière version rendue est d'abord gardée, sa clé citée ici et au fil."""
    from core import passe_outre
    from apps.ventes.utils.pdf import figer_pdf_envoye
    garde = ''
    if envoyee:
        cle = figer_pdf_envoye(facture)
        garde = (f'dernière version rendue gardée : {cle}' if cle
                 else 'aucun PDF stocké à garder')
        FactureActivity.objects.create(
            company=facture.company, facture=facture, user=request.user,
            kind=FactureActivity.Kind.NOTE, body=f'Avant correction, {garde}')
        garde = f' — {garde}'
    passe_outre.tracer(
        facture, request=request,
        geste=(f'Remise en brouillon de la facture {facture.reference} '
               f'({facture.get_statut_display()}){garde}'),
        changes=[{'field': 'statut', 'old': facture.statut,
                  'new': Facture.Statut.BROUILLON},
                 {'field': 'argent_rattache', 'old': argent or '',
                  'new': argent or ''}])


class FactureCycleActionsMixin:
    """Le cycle de vie d'une facture : émission, retour en brouillon,
    solde manuel, annulation et TTC d'un brouillon de tranche."""

    @extend_schema(request=None,
                   responses={200: D.FactureEmise, 403: D.ErreurDetail})
    # Garde explicite = celle du tiering de ``FactureViewSet.get_permissions``
    # ('emettre' → IsResponsableOrAdmin), inchangée depuis le déplacement VNT97.
    @action(detail=True, methods=['post'], url_path='emettre',
            permission_classes=[IsResponsableOrAdmin])
    def emettre(self, request, pk=None):
        facture = self.get_object()
        # AARG9 (D-AARG-3 = exiger_encaisser) — même garde que ``/facturer``.
        from .facture_gardes import MOTIF_SANS_ENCAISSER, PeutEncaisser
        if not PeutEncaisser().has_permission(request, self):
            return Response({'detail': MOTIF_SANS_ENCAISSER},
                            status=status.HTTP_403_FORBIDDEN)
        if facture.statut != Facture.Statut.BROUILLON:
            return Response(
                {'detail': 'Seule une facture brouillon peut être émise.'},
                status=status.HTTP_409_CONFLICT,
            )
        # AUD101 — l'émission (workflow de revue XFAC18, verrou de période,
        # blocage crédit XFAC28, dérivation d'échéance XFAC23, pose du statut
        # et émission de `facture_emise`) vit DANS le service unique. L'écran
        # ne fait plus que traduire ses refus en 400/403 français.
        from apps.ventes.domain.facturation_ops import EmissionRefusee, emettre_facture
        from apps.ventes.domain.recouvrement import CreditHoldError
        from core import passe_outre
        from apps.facturation.reemission import (
            effet_credit_trop_percu, refus_total_sous_le_paye)
        # APOD73 — sous son payé, le Directeur passe outre : le trop-perçu
        # devient une avance de son client.
        effet = (effet_credit_trop_percu(facture)
                 if refus_total_sous_le_paye(facture) else None)
        crediter = bool(effet) and passe_outre.accorde(request)
        # Lu AVANT d'émettre : un corps illisible refuse sans rien écrire. Lu
        # après, il répondait 415 sur une facture pourtant émise, sans trace.
        motif = passe_outre.motif_ecrit(request) if crediter else ''
        try:
            anomalies = emettre_facture(  # VNT32 : lignes OU libellé
                facture, user=request.user, source='ecran_facture',
                exiger_lignes=True, crediter_trop_percu=crediter)
        except EmissionRefusee as exc:
            vide = not (facture.lignes.exists() or facture.libelle)
            corps = {'detail': exc.motif}
            if exc.code:
                corps['code'] = exc.code
            if effet and exc.code == 'total_sous_le_paye':
                corps = passe_outre.marquer(corps, request, effet=effet)
            return Response(corps, status=(
                status.HTTP_409_CONFLICT if vide or exc.etat
                else status.HTTP_400_BAD_REQUEST))
        except CreditHoldError as exc:
            return Response({'detail': exc.motif},
                            status=status.HTTP_403_FORBIDDEN)
        if crediter:
            passe_outre.tracer(
                facture, request=request,
                motif=motif or None,
                geste=f'Émission de la facture {facture.reference} sous son '
                      f'payé — {effet}')
        data = FactureSerializer(facture, context={'request': request}).data
        if anomalies:
            data['anomalies'] = anomalies
        return Response(data)

    @extend_schema(request=None, responses=FactureListeSerializer)
    # ADRG1 (D-AARG-3) — retirer la créance est un geste d'argent : ``encaisser``.
    @action(detail=True, methods=['post'], url_path='remettre-brouillon',
            permission_classes=[IsResponsableOrAdmin, PeutEncaisser])
    def remettre_brouillon(self, request, pk=None):
        """ZFAC1 — Reset to Draft.

        Repasse une facture ÉMISE en brouillon UNIQUEMENT si elle ne porte
        AUCUN argent (AFAC11 : paiements, avances ventilées, notes de débit
        émises, retenues subies, avoirs actifs — prédicat unique
        ``argent_rattache``) et que XFAC24 (immutabilité) n'est pas activée
        pour la société. Contrôlé SOUS VERROU de la facture (un paiement
        concurrent ne peut pas passer entre la garde et la bascule). Le lien
        de paiement actif est RÉVOQUÉ : le client ne peut plus payer une
        facture en cours d'édition. Le numéro/référence est CONSERVÉ (pas de
        renumérotation) — seul le statut change. (Aucun contrôle de période
        comptable n'est fait ici — YLEDG3 hors périmètre.)

        Passe-outre du directeur (règle fondateur du 03/12/2026) — pour
        CORRIGER une facture, le Directeur la remet en brouillon à tout statut
        vivant (émise, en retard, payée), argent rattaché compris : ces refus
        reviennent marqués ``passe_outre`` et l'en-tête les lève (ligne au
        journal). Les paiements restent attachés ; à la réémission, le numéro
        est gardé et le statut recalculé d'après eux (``emettre_facture``).
        Restent fermés pour tous : brouillon (rien à remettre), annulée (elle
        se rétablit en annulant son avoir de contre-passation), immutabilité
        société (XFAC24) et facture transmise à la DGI."""
        from django.db import transaction

        from core import passe_outre
        from apps.ventes.domain.encaissements import (
            argent_rattache, decrire_argent_rattache, revoquer_lien_paiement,
        )
        from core.events import reste_du_facture_augmente
        facture = self.get_object()
        with transaction.atomic():
            facture = Facture.objects.select_for_update().get(pk=facture.pk)
            # Les refus de l'équipe, dans leur ordre et mot pour mot ; le
            # booléen dit si c'est un gel par statut (franchissable).
            refus = []
            if facture.statut != Facture.Statut.EMISE:
                refus.append(({'detail': (
                    'Seule une facture émise (sans paiement ni avoir) peut '
                    'être remise en brouillon.'
                )}, facture.statut in (Facture.Statut.EN_RETARD,
                                       Facture.Statut.PAYEE)))
            if facture.paiements.exists():
                refus.append(({'detail': (
                    'Impossible : cette facture a déjà au moins un '
                    'paiement enregistré.'
                )}, True))
            if facture.avoirs.exclude(statut=Avoir.Statut.ANNULEE).exists():
                refus.append(({'detail': (
                    'Impossible : cette facture a un avoir actif.'
                )}, True))
            argent = decrire_argent_rattache(argent_rattache(facture))
            if argent:
                refus.append(({'detail': (
                    'Impossible de remettre en brouillon : de l\'argent '
                    f'est rattaché à cette facture ({argent}). Corrigez '
                    'par un avoir ou une note de débit.'
                )}, True))
            from apps.parametres.models import CompanyProfile
            profile = CompanyProfile.lire(company=facture.company)
            if getattr(profile, 'factures_immuables', False):
                refus.append(({'detail': (
                    "Facture immuable : l'immutabilité (XFAC24) est activée "
                    "pour cette société — corrigez par un avoir puis une "
                    "nouvelle facture."
                )}, False))
            # AARG23 (D-AARG-4 = garder_date) — envoyée au client ou passée à
            # la DGI : le retour en brouillon est fermé.
            # ADRG101 — un lien WhatsApp généré (trace ``log_facture_whatsapp``) aussi.
            transmise_dgi = facture.dgi_statut != Facture.DgiStatut.A_TRANSMETTRE
            envoyee = (
                EmailLog.objects.filter(
                    facture=facture, direction=EmailLog.Direction.SORTANT,
                    statut=EmailLog.Statut.ENVOYE).exists()
                or facture.activites.filter(
                    kind=FactureActivity.Kind.NOTE,
                    body__startswith='Lien WhatsApp').exists())
            if transmise_dgi or envoyee:
                refus.append(({'detail': 'Facture déjà envoyée au client : corrigez par '
                                         'un avoir.'}, not transmise_dgi))
            if refus:
                durs = [corps for corps, franchissable in refus if not franchissable]
                directeur = passe_outre.est_directeur(request.user)
                if directeur and durs:
                    # Une impasse n'est jamais proposée au Directeur : il lit
                    # le refus qui tient vraiment.
                    return Response(durs[0], status=status.HTTP_409_CONFLICT)
                if not passe_outre.accorde(request):
                    # Équipe : le premier refus, tel quel ; Directeur : marqué.
                    return Response(passe_outre.marquer(
                        refus[0][0], request, effet=(
                            _effet_remise_brouillon(facture, argent, envoyee)
                            if directeur else None)),
                        status=status.HTTP_409_CONFLICT)
                _tracer_remise_brouillon(facture, request, argent, envoyee)
            ancien = facture.statut
            facture.statut = Facture.Statut.BROUILLON
            # AARG27 — jamais envoyée (refus ci-dessus) : la réémission re-fige
            # l'acheteur, un client corrigé entre-temps est pris en compte.
            facture.identite_acheteur = None
            facture.save(update_fields=['statut', 'identite_acheteur'])
            revoquer_lien_paiement(facture=facture, user=request.user)
            # Un brouillon ne compte plus dans le facturé : le reste de la
            # vente peut remonter, un quitus émis se relit.
            reste_du_facture_augmente.send(
                sender=Facture, facture=facture, company=facture.company,
                source='remise_brouillon')
        from apps.ventes import activity
        activity.log_facture_remise_brouillon(facture, request.user, ancien)
        return Response(FactureSerializer(facture, context={'request': request}).data)

    @extend_schema(request=D.MarquerPayeeRequest, responses=FactureListeSerializer)
    @action(detail=True, methods=['post'], url_path='marquer-payee',
            permission_classes=[IsAdminRole])
    def marquer_payee(self, request, pk=None):
        """Bascule MANUELLE en « payée » — resserrée par AUD124.

        Le geste reste légitime (constater un règlement enregistré hors ERP,
        solder un résiduel sous la tolérance société), mais il faisait
        DISPARAÎTRE une créance sans aucune contrepartie : le recouvrement
        filtre sur le STATUT (`ventes/recouvrement.py`
        ``.exclude(statut__in=['payee', …])``) et ``jours_retard`` retombe à 0
        dès que le statut vaut ``payee``, pendant que ``montant_du`` — dérivé
        des paiements — continue d'afficher la totalité. Une créance de
        40 000 MAD sortait de la balance âgée d'un clic, sans qu'aucun écran
        ne dise qui, quand ni pourquoi.

        Trois resserrages (le dépôt possédait déjà le geste correct :
        ``abandonner-solde``, qui exige un motif, passe l'écriture d'abandon
        et journalise) :
          * MOTIF obligatoire ;
          * un résiduel au-dessus de la tolérance société est REFUSÉ et
            redirigé vers ``abandonner-solde`` — c'est lui qui sait passer
            l'écriture d'abandon de créance ;
          * trace ``FactureActivity`` systématique nommant l'auteur et le
            motif, et permission dédiée (admin) distincte de l'édition
            courante (responsable), comme ``annuler``.
        """
        facture = self.get_object()
        if facture.statut not in [
            Facture.Statut.EMISE, Facture.Statut.EN_RETARD
        ]:
            return Response(
                {'detail': (
                    'Seule une facture émise ou en retard '
                    'peut être marquée payée.'
                )},
                status=status.HTTP_409_CONFLICT,
            )
        # AFAC9 — LA porte unique (acompte CAD122 avant J+7).
        from apps.ventes.domain.encaissements import motif_non_encaissable
        motif_refus = motif_non_encaissable(facture)
        if motif_refus:
            return Response({'detail': motif_refus},
                            status=status.HTTP_409_CONFLICT)
        motif = valider_corps(request, D.MarquerPayeeRequest)['motif'].strip()
        # Résiduel réel vs tolérance société (XFAC13, défaut 0 = aucun
        # résiduel toléré). Au-dessus, ce n'est pas un « marquer payée » :
        # c'est un abandon de créance, qui a son propre geste et son écriture.
        from decimal import Decimal
        from apps.parametres.models import CompanyProfile
        profile = CompanyProfile.lire(company=facture.company)
        tolerance = getattr(
            profile, 'tolerance_ecart_reglement', None) or Decimal('0')
        reste = facture.montant_du
        if reste > tolerance:
            return Response(
                {'detail': (
                    f'Cette facture a un reste dû de {formater_montant_court(reste)}, '
                    f'au-dessus de la tolérance société '
                    f'({formater_montant_court(tolerance)}). Utilisez « abandonner-solde » '
                    f'pour l\'abandonner avec son écriture, ou enregistrez '
                    f'l\'encaissement.'
                ),
                 'action_attendue': 'abandonner-solde'},
                status=status.HTTP_409_CONFLICT,
            )
        # AUD102 (P1) — la bascule passe par LE service unique. ``force`` : un
        # passage MANUEL « marquer payée » est un geste responsable/admin
        # délibéré qui solde sans encaissement — l'un des deux seuls cas
        # autorisés à sauter la garde centime-près. Le montant informatif
        # porté par l'événement reste le TTC du document, comme avant.
        from django.db import transaction
        from apps.ventes.domain.encaissements import marquer_facture_soldee
        with transaction.atomic():
            # ACNC7 (C-ACNC-002) — statut RELU SOUS VERROU : déjà payée par un
            # geste croisé ⇒ 200 sans 2e trace ; annulée entre-temps ⇒ 409.
            facture = Facture.objects.select_for_update().get(pk=facture.pk)
            bascule = facture.statut in (Facture.Statut.EMISE,
                                         Facture.Statut.EN_RETARD)
            if not bascule and facture.statut != Facture.Statut.PAYEE:
                return Response({'detail': 'Seule une facture émise ou en '
                                 'retard peut être marquée payée.'},
                                status=status.HTTP_409_CONFLICT)
            if bascule:
                marquer_facture_soldee(
                    facture, montant=facture.total_ttc, user=request.user,
                    source='marquer_payee_manuel', force=True)
        facture.refresh_from_db()
        # AUD124 — trace systématique : qui, quand, pourquoi (une seule fois).
        if bascule:
            from apps.ventes import activity
            activity.log_facture_marquee_payee(facture, request.user, motif)
        return Response(FactureSerializer(facture, context={'request': request}).data)

    @extend_schema(request=D.FactureAnnulerRequest, responses=D.FactureAnnulee,
                   extensions=D.CORPS_ANNULER_CIBLE_SI_TRANSFERT)
    @action(detail=True, methods=['post'], url_path='annuler',
            permission_classes=PEUT_ANNULER)
    def annuler(self, request, pk=None):
        """Annule une facture — délégué mince (VNT10) : le corps vit dans
        ``domain/annulation_facture.annuler_facture`` (FG50, AFAC12, AFAC23,
        YEVNT6) ; un refus y lève ``AnnulationRefusee`` → 409, corps inchangé.
        ENF11 : corps validé par son sérialiseur déclaré (400, jamais 500) ;
        réponse = facture + ``avoir`` (contrat ``facture_annulation.json``).
        """
        from apps.ventes.domain.annulation_facture import (
            AnnulationRefusee, annuler_facture, avoir_annulation_corps,
        )
        facture = self.get_object()
        directive = valider_corps(request, D.FactureAnnulerRequest).get(
            'acompte')
        # AARG7 (D-ASEC-VER-1) — rendre ou re-pointer l'argent (directive
        # d'acompte) est un geste d'argent : garde ``encaisser`` (ASEC29) ;
        # ASEC90 (D-ASEC-VER6-1) : une référence LÉGALE aussi (son avoir).
        from core.numbering import est_reference_provisoire
        from .facture_gardes import PeutEncaisser
        argent = bool(directive) and directive.get('action') in ('rembourser', 'transferer')
        if (argent or not est_reference_provisoire(facture.reference)) and not PeutEncaisser(
                ).has_permission(request, self):
            return Response(
                {'detail': ("Rendre ou transférer l'argent d'une facture " if argent else
                            "Annuler une facture numérotée (avoir de contre-passation) ")
                 + "exige le droit d'encaissement."},
                status=status.HTTP_403_FORBIDDEN)
        # ENF11 — la seule règle d'ENTRÉE d'une directive que le sérialiseur
        # ne porte pas (publiée en ``anyOf``) : « transferer » exige sa cible.
        if directive and directive.get('action') == 'transferer' and not (
                directive.get('facture_cible')):
            return Response({'detail': 'La facture cible est requise.'},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            facture = annuler_facture(
                facture, user=request.user, directive=directive)
        except AnnulationRefusee as refus:
            # ENF11 — le corps est valide : le refus vient de l'ÉTAT (payée,
            # déjà annulée, note de débit / avoir actif, argent rattaché sans
            # directive, cible d'un autre devis ou soldée, rien à rendre)
            # → 409, corps inchangé (``code`` lu par l'écran).
            return Response(refus.corps, status=status.HTTP_409_CONFLICT)
        return Response({**FactureSerializer(facture, context={'request': request}).data,
                         'avoir': avoir_annulation_corps(facture)})

    # api-only: l'écran arrive avec le panneau de vente (VNT75/VNT79).
    @extend_schema(
        request=inline_serializer('FactureMontantTranche', {
            'montant_ttc': serializers.CharField()}),
        responses={200: FactureListeSerializer, 400: D.ErreurDevisFige,
                   409: D.ErreurDevisFige})
    @action(detail=True, methods=['post'], url_path='montant-tranche',
            permission_classes=[IsAdminOrResponsableTier,
                                IsResponsableOrAdmin])
    def montant_tranche(self, request, pk=None):
        """VNT67 — le TTC d'un brouillon de tranche : HT / TVA / ventilation
        au prorata du plan, échéancier réécrit ; 409 sur une émise."""
        from apps.ventes.domain.facturation_vente import (
            FacturationVenteRefusee, modifier_montant_tranche)
        corps = request.data if isinstance(request.data, dict) else {}
        try:
            facture = modifier_montant_tranche(
                self.get_object(), corps.get('montant_ttc'),
                user=request.user)
        except FacturationVenteRefusee as exc:
            return Response(exc.corps, status=exc.status)
        return Response(FactureSerializer(facture, context={'request': request}).data)
