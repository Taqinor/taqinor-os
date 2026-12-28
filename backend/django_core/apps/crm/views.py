import logging
from contextlib import contextmanager

from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework import filters, serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import APIException
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from core.entite_scoping import EntiteScopeMixin
from core.viewsets import CompanyScopedModelViewSet
from .params_requete import corps_objet, texte_verifie
from .models import Lead
from .serializers_lead import LeadSerializer
from .exemple_prise_en_main import refuser_champs_figes
from .exemple_views import ExempleDuLead, _leads_avec_jointures
from .actions_crud import READ_ACTIONS, WRITE_ACTIONS, _RepliIsAdminMixin
from .archivage_views import LeadArchivageMixin
from .chatter_views import LeadChatterMixin, ReportToucheEchoue
from .geo_views import LeadGeoMixin
from .leads_views import LeadIntakeActionsMixin
from .liste_views import LeadListeMixin
from .masse_export_views import LeadMasseExportMixin
from .clients_views import LeadClientsActionsMixin, _RechercheSansPii
from .visites_views import LeadVisitesActionsMixin
from .devis_views import LeadDevisActionsMixin
from .cadence_views import LeadCadenceActionsMixin, _best_effort, _parse_rappel
from . import activity, stages
from . import schema_docs as sd
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminRole, IsResponsableOrAdmin,
)
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC50

logger = logging.getLogger(__name__)


class SortieSigneRefusee(APIException):
    """Décision fondateur (08/10/2026) — le lead ne peut pas sortir de
    « Signé » : son devis accepté a déjà une suite réelle. 409, RIEN n'est
    écrit (ni étape, ni dés-acceptation) et ``detail`` nomme ce qui bloque."""
    status_code = 409
    default_detail = 'Impossible de sortir ce lead de cette étape.'
    default_code = 'sortie_signe_bloquee'


@contextmanager
def _save_borne_aux_champs(instance, champs):
    """CRX25 — force ``update_fields`` sur le prochain ``instance.save()``.

    ``ModelSerializer.update()`` termine par un ``instance.save()`` NU, qui
    réécrit TOUTES les colonnes depuis la copie en mémoire : deux requêtes
    concurrentes touchant des champs DISJOINTS se révertent alors l'une
    l'autre (lost update). DRF n'expose aucun crochet pour borner cette
    écriture ; on remplace donc la méthode LIÉE le temps de l'appel, puis on la
    restaure — le sérialiseur n'est pas modifié, les M2M (posés APRÈS le save
    par DRF) ne sont pas concernés, et un appelant qui passerait déjà un
    ``update_fields`` explicite garde le sien.

    ``champs`` vide ⇒ aucune borne (un ``update_fields=[]`` ne ferait
    strictement rien et perdrait l'écriture).
    """
    if not champs:
        yield
        return
    original = instance.save

    def _save(*args, **kwargs):
        kwargs.setdefault('update_fields', champs)
        return original(*args, **kwargs)

    instance.save = _save
    try:
        yield
    finally:
        try:
            del instance.save
        except AttributeError:  # pragma: no cover — défense en profondeur
            instance.save = original


def _droits_de_lecture(vue):
    """VTA4 (12/09/2026, bug CI #25 en sens inverse) — la lecture des leads
    exige le code fin ``crm_voir`` : get_permissions PRIME sur tout, donc
    l'attribut ``read_permission`` posé sur la classe était MORT et le rôle
    « Commercial terrain » (app Visites seule) listait l'annuaire leads en 200.
    ``OrLegacy`` préserve les comptes historiques sans Role fin ; tous les
    rôles métier seedés (Responsable :509, Commercial resp :641, Commercial
    :682, Viewer :807) portent déjà crm_voir.

    CRX19/CRX37 — l'historique COMPLET d'un lead (et ses jalons devis, qui sont
    le même historique vu côté ventes) exige ``crm_voir`` : posée seulement sur
    l'@action, la garde fine était morte — `historique` retombait sur IsAnyRole
    (ouvert à TOUT porteur de rôle) et `jalons_devis`, absent de toutes les
    listes, sur le `[IsAdminRole()]` final (403 pour la Commerciale).

    ASEC50 / D-ASEC-4 — l'export exige EN PLUS ``crm_export``."""
    return [HasPermissionOrLegacy('crm_voir')()] + droits_de_la_grille(
        vue, export_xlsx=[DroitDeLaGrille('crm_export')])


def _droits_resume_associe(vue):
    """AGR534 — la permission DÉCLARÉE sur l'@action (responsable ou admin)."""
    return [IsResponsableOrAdmin()]


def _droits_locataire(vue):
    """CAD164 — LIRE la proposition « locataire » est une lecture de la fiche
    (`crm_voir`) ; créer la fiche du propriétaire ou clore « Perdu —
    Locataire » est une écriture commerciale ordinaire (`crm_modifier`)."""
    code = ('crm_voir' if vue.request.method in ('GET', 'HEAD', 'OPTIONS')
            else 'crm_modifier')
    return [HasPermissionOrLegacy(code)()]


def _droits_de_modification(vue):
    """VX199 — fusion / conversion de lead : permission ERP FINE
    (crm_modifier), pas le grossier IsResponsableOrAdmin. LW28 —
    épingler/désépingler suivent la même règle."""
    return [HasPermissionOrLegacy('crm_modifier')()]


def _droits_d_ecriture(vue):
    """L'archivage réversible est ouvert à la Commerciale.

    ASEC50 / D-ASEC-4 — réaffecter (bulk ``reassign`` ou changement d'``owner``
    au PATCH) exige ``crm_reassign`` ; la suppression en masse ``delete`` exige
    ``crm_supprimer``."""
    return [IsResponsableOrAdmin()] + droits_de_la_grille(
        vue, create=[DroitDeLaGrille('crm_creer')],  # ASEC76
        bulk=[DroitDeLaGrille('crm_reassign', operation='reassign'),
              DroitDeLaGrille('crm_supprimer', operation='delete')],
        update=[DroitDeLaGrille('crm_reassign', champ='owner')],
        partial_update=[DroitDeLaGrille('crm_reassign', champ='owner')])


def _droits_de_suppression(vue):
    """La suppression DÉFINITIVE reste réservée à l'admin/propriétaire ET
    exige ``crm_supprimer`` (ASEC50)."""
    return [IsAdminRole(), DroitDeLaGrille('crm_supprimer')()]


# Action -> droits de ``LeadViewSet``. Une action absente suit la chaîne des
# mixins (``super().get_permissions()``).
_DROITS_PAR_ACTION = {
    **dict.fromkeys(READ_ACTIONS + [
        'export_xlsx', 'historique', 'jalons_devis',
        # AGR516 — les réalisations proches sont une LECTURE de la fiche.
        'references_proches',
    ], _droits_de_lecture),
    'resume_associe': _droits_resume_associe,
    'locataire': _droits_locataire,
    **dict.fromkeys(('epingler', 'desepingler', 'whatsapp_ouvert'),
                    _droits_de_modification),
    **dict.fromkeys(WRITE_ACTIONS + [
        'noter', 'archiver', 'restaurer',
        'synchroniser_client',
        'bulk',
        'log_interaction',
        # GPS7 — sans cette ligne, resoudre-gps retomberait sur IsAdminRole et
        # la Commerciale serait refusée alors que l'@action déclare
        # crm_modifier.
        'resoudre_gps',
        # VREF — même motif (bug CI #25) pour « Vérifier la ville ».
        'ville_statut',
    ], _droits_d_ecriture),
    'destroy': _droits_de_suppression,
}


@extend_schema_view(list=extend_schema(parameters=[sd.param('stage'), sd.param('source'), sd.P_ARCHIVED, sd.P_ENTITE]))
class LeadViewSet(ExempleDuLead, LeadCadenceActionsMixin, LeadIntakeActionsMixin,
                  LeadClientsActionsMixin, LeadVisitesActionsMixin,
                  LeadDevisActionsMixin, LeadArchivageMixin, LeadChatterMixin,
                  LeadMasseExportMixin, LeadGeoMixin, LeadListeMixin,
                  _RepliIsAdminMixin, EntiteScopeMixin, CompanyScopedModelViewSet):
    """Leads + historique « chatter » (journal automatique + notes manuelles).

    L'utilisateur acteur et la société viennent toujours de la requête côté
    serveur — jamais du corps envoyé par le navigateur.
    """
    # ENF6 (D2) — aucun upload sur cette vue ; api-fuzz-full 27/10 (ENF17) — l'entité
    # inconnue/étrangère répond 404 comme les autres FK (``IdInconnu404Mixin``).
    parser_classes, entite_inconnue_404 = [JSONParser], True
    # YOPSB13 — owner/client en jointure (owner_nom, client_nom : sinon 1
    # requête PAR LIGNE). ERR-PERF-CRM-N1 — les devis et TOUT ce que lit
    # ``lignes_devis_du_lead`` (lignes AVEC produit, successeur) : une seule
    # définition, ``lead_devis_payload.prefetch_devis_liste_leads()``.
    # AOOM2 — ``updated_by``/``archived_by`` EN JOINTURE : les champs
    # ``updated_by_nom``/``archived_by_nom`` du sérialiseur ont pour source
    # ``updated_by.username`` / ``archived_by.username``, donc une requête
    # ``authentication_customuser`` PAR LEAD sans elles (mesuré le 02/11/2026 :
    # 155 des 177 requêtes d'une page de 200 leads).
    queryset = _leads_avec_jointures()
    serializer_class = LeadSerializer
    # VTA4 (12/09/2026) — la frontière « pas d'accès CRM » est SERVEUR : la
    # liste/lecture des leads exige désormais le code fin `crm_voir`. Sans
    # cette ligne, ScopedPermission sans code = « authentifié suffit », et le
    # rôle « Commercial terrain » (app Visites seule) lisait tout l'annuaire
    # leads en appelant l'API directement — exactement ce que le fondateur a
    # exclu. Les rôles legacy (sans Role fin) gardent leur accès historique
    # (comportement OrLegacy de la garde).
    read_permission = 'crm_voir'
    filter_backends = [_RechercheSansPii, filters.OrderingFilter]  # ALEC47
    # WREF (fondateur 21/08) — client_ref = la référence remise au client :
    # stockée mais introuvable (3 recherches, 0 index). Depuis WREF2 c'est la
    # référence « NOM-N » attribuée par le serveur (les fiches d'avant portent
    # encore le « TQ-XXXX » du navigateur) — les deux formats se cherchent
    # ici de la même façon. NB :
    # code_parrainage vit sur crm.Client, PAS sur Lead — ne pas l'ajouter ici.
    search_fields = ['nom', 'prenom', 'societe', 'email', 'telephone', 'ville',
                     'client_ref', 'client_ref_provisoire']
    ordering_fields = ['nom', 'date_creation', 'stage', 'score']
    ordering = ['-date_creation', 'id']  # départage déterministe (golden GET leads ; même ligne que #956)

    def retrieve(self, request, *args, **kwargs):
        """LW30 — pose ``include_chatter_recent`` dans le contexte pour que
        ``LeadSerializer`` embarque les 50 dernières activités du chatter
        (``get_fields()`` ne garde le champ QUE quand ce flag est présent) —
        jamais sur list() (payload), l'ouverture de la fiche passe de 4
        requêtes (detail + historique/ + …) à 3."""
        instance = self.get_object()
        serializer = self.get_serializer(
            instance, context={
                **self.get_serializer_context(),
                'include_chatter_recent': True, 'include_vente': True,  # VNT70
            })
        return Response(serializer.data)

    def get_queryset(self):
        # PEM21 — société puis portée, sauf quand SA fiche d'exemple est ouverte.
        qs = self.portee_des_leads(super().get_queryset)
        # Optional filters: ?stage=NEW  &  ?source=odoo_import_test
        stage = self.request.query_params.get('stage')
        source = self.request.query_params.get('source')
        if stage:
            qs = qs.filter(stage=stage)
        if source:
            qs = qs.filter(source=source)
        # Archivage : par défaut on CACHE les leads archivés. ?archived=all
        # montre tout ; ?archived=only ne montre que les archivés (filtre UI
        # « Archivés »). Les actions detail (retrieve/archiver/restaurer/
        # destroy) doivent atteindre un lead archivé → pas de filtre alors.
        archived = self.request.query_params.get('archived')
        if self.action == 'list':
            if archived == 'only':
                qs = qs.filter(is_archived=True)
            elif archived != 'all':
                qs = qs.filter(is_archived=False)
        qs = self._annoter_prochaine_touche(qs, self.request.user.company)
        # CAD133 (correctif de budget) — le score d'une ligne lit désormais
        # des signaux de COMPORTEMENT (proposition ouverte/rouverte/lue,
        # questionnaire répondu, client joint) et la fraîcheur de la DERNIÈRE
        # interaction. Lus lead par lead, ils coûtaient 16 requêtes PAR LIGNE
        # (415 pour 25 leads). Posés ici en sous-requêtes, ils arrivent avec
        # la ligne : le budget de la liste ET de la fiche redevient fixe.
        # Seules les deux lectures les portent — aucune autre action n'en a
        # besoin, et un queryset annoté ne doit pas servir à un `update()`.
        if getattr(self, 'action', None) in ('list', 'retrieve'):
            from .signaux import annotations_signaux
            qs = qs.annotate(**annotations_signaux())
        return qs

    def _leads_en_portee(self):
        """ALEA27 — les leads que CET utilisateur peut voir (société + portée
        équipe/sous-arbre + entité), SANS les annotations de liste : la base
        de toute action annexe (bulk, doublons, contrôle de doublons). Une
        seule source de vérité : ``get_queryset()``.

        ACRM8 — la règle vit désormais dans ``selectors.leads_en_portee``
        (une seule définition, partagée avec les viewsets enfants) ; seul le
        filtre optionnel ``?entite=`` de la requête s'y ajoute ici."""
        from core.entite_scoping import filtre_entite_demandee

        from .selectors import leads_en_portee
        return filtre_entite_demandee(
            leads_en_portee(self.request.user), self.request)

    def perform_create(self, serializer):
        # COP2-C — UN SEUL chemin de création d'un lead saisi : le même que la
        # route de l'assistant (``leads_creation.creer_lead_saisi`` : société
        # serveur, responsable par défaut, journal, base légale, relance,
        # score, cadence).
        from .leads_creation import creer_lead_saisi
        creer_lead_saisi(serializer, self.request.user)

    #: CRX25 — colonnes DÉRIVÉES recalculées par ``Lead.save()`` (QW10) : sans
    #: elles dans ``update_fields``, un changement de téléphone/email ne serait
    #: pas répercuté sur les colonnes indexées de dédup. On ne les écrit QUE
    #: quand leur source est dans le corps : les inclure systématiquement
    #: réécrirait la dédup depuis une copie périmée.
    COLONNES_DERIVEES = {'telephone': 'phone_normalise',
                         'email': 'email_normalise',
                         'whatsapp': 'whatsapp_normalise'}  # ACRM32

    @staticmethod
    def _champs_ecrivables(noms):
        """Restreint ``noms`` aux champs LOCAUX CONCRETS de ``Lead``, en y
        ajoutant TOUJOURS les horodatages ``auto_now``.

        Deux pièges de ``update_fields`` :

        * il refuse un M2M, une relation inverse ou un nom inconnu
          (``ValueError``) — on filtre donc sur le méta du modèle plutôt que de
          faire confiance aux clés du corps ;
        * Django ne rafraîchit un champ ``auto_now`` que s'il figure DANS
          ``update_fields``. Sans cet ajout, ``date_modification`` cesserait
          d'avancer à chaque PATCH — la fraîcheur affichée mentirait.
        """
        concrets = set()
        horodatages = set()
        for f in Lead._meta.get_fields():
            if (not getattr(f, 'concrete', False)
                    or getattr(f, 'many_to_many', False)
                    or getattr(f, 'primary_key', False)):
                continue
            concrets.add(f.name)
            if getattr(f, 'auto_now', False):
                horodatages.add(f.name)
        return sorted({n for n in noms if n in concrets} | horodatages)

    @staticmethod
    def _a_un_changement(old, vd):
        """ALEA29 — vrai si au moins une valeur validée diffère de la base.
        Prudent : une valeur non comparable (M2M, type inconnu) compte comme
        un changement."""
        for nom, valeur in vd.items():
            champ = {f.name: f for f in Lead._meta.get_fields()}.get(nom)
            if champ is None:  # champ non modèle (ENF15)
                return True
            if getattr(champ, 'many_to_many', False):
                actuel = set(getattr(old, nom).values_list('pk', flat=True))
                voulu = {getattr(v, 'pk', v) for v in (valeur or [])}
                if actuel != voulu:
                    return True
                continue
            if getattr(old, nom) != valeur:
                return True
        return False

    def perform_update(self, serializer):
        # CAD156 — « Je vous rappelle jeudi à 18 h » : l'HEURE promise au
        # téléphone n'avait aucun champ (`relance_date` est une date). Elle
        # passe par le MÊME chemin que le report d'une touche (date + heure →
        # `reporter_prochaine_touche`), sans second champ ni second système de
        # rappel (MRY10). `relance_heure` (HH:MM) n'est pas une colonne : lue
        # dans le corps, validée AVANT toute écriture, refus qui NOMME le champ.
        quand_rappel = None
        brut_heure = self.request.data.get('relance_heure') \
            if hasattr(self.request.data, 'get') else None
        brut_heure = (str(brut_heure or '')).strip()
        if brut_heure:
            date_rappel = serializer.validated_data.get('relance_date')
            if not date_rappel:
                raise DRFValidationError({'relance_heure': [(
                    '« Heure du rappel » : choisissez d’abord la date de '
                    'relance.')]})
            quand_rappel = _parse_rappel(date_rappel.isoformat(), brut_heure)
            if quand_rappel is None:
                raise DRFValidationError({'relance_heure': [(
                    f'« Heure du rappel » : « {brut_heure} » n’est pas une '
                    'heure (HH:MM attendu).')]})
        # Snapshot avant écriture pour journaliser ancien → nouveau.
        old = Lead.objects.get(pk=serializer.instance.pk)
        instance = serializer.instance
        refuser_champs_figes(old, serializer.validated_data)  # PEM21

        # ALEA29 — un PATCH SANS changement réel (corps vide ou valeurs
        # identiques) n’écrit rien : ni date_modification ni updated_by
        # n'avancent (sinon l'autre onglet affichait un faux « modifié par
        # ailleurs »). Une heure de rappel dans le corps est un changement.
        if not brut_heure and not self._a_un_changement(
                old, serializer.validated_data):
            return

        # VX98 — dernier auteur de modification (server-side, jamais du corps) :
        # alimente la puce de fraîcheur. Pattern archived_by. CRX25 : posé
        # AVANT l'écriture et inclus dans update_fields, au lieu d'un second
        # save() (une écriture de moins, et jamais un lead sauvé deux fois).
        instance.updated_by = self.request.user

        # CRX25 — l'écriture est BORNÉE aux champs réellement touchés. Avant,
        # DRF faisait un ``instance.save()`` COMPLET : deux PATCH concurrents
        # sur des champs DISJOINTS (le commercial change la ville pendant que
        # l'assistante corrige le nom) se révertaient l'un l'autre — le second
        # save réécrivait TOUTES les colonnes depuis sa copie périmée.
        vd = serializer.validated_data
        # QJR583 — corriger la ville efface la ville de rattachement devenue
        # périmée (sinon l'ancienne ville continue de piloter productible,
        # PDF, transport). Une ville de rattachement envoyée avec la nouvelle
        # ville est gardée telle quelle.
        if ('ville' in vd and (vd['ville'] or '') != (old.ville or '')
                and old.ville_reference
                and ('ville_reference' not in vd
                     or vd['ville_reference'] == old.ville_reference)):
            vd['ville_reference'] = ''
        # QJR584 — le WhatsApp qui n'était qu'une copie du téléphone suit la
        # correction du téléphone ; un WhatsApp distinct n'est jamais touché.
        if 'telephone' in vd and 'whatsapp' not in vd:
            from .leads_doublons import normalize_phone
            if (old.whatsapp and normalize_phone(old.whatsapp)
                    == normalize_phone(old.telephone)
                    and normalize_phone(vd['telephone'])
                    != normalize_phone(old.telephone)):
                vd['whatsapp'] = vd['telephone']
        ecrits = set(vd.keys()) | serializer.colonnes_du_marqueur(vd)
        if self.request.user.company_id:
            ecrits.add('company')  # forcée côté serveur (TenantMixin)
        ecrits.add('updated_by')
        for source, derivee in self.COLONNES_DERIVEES.items():
            if source in ecrits:
                ecrits.add(derivee)
        # ALEA30 — l'écriture, son chatter et le report de la prochaine touche
        # forment UNE transaction : un report en panne n'écrit RIEN (avant, la
        # `relance_date` du lead était persistée et la touche restait à son
        # ancienne date — deux dates divergentes, sonde LCAD-6). Les effets
        # secondaires non critiques (score, premier contact, émission d'étape)
        # sont best-effort, chacun dans son point de sauvegarde : leur panne
        # est journalisée et n'échoue plus un PATCH déjà écrit (LFICHE-5).
        from django.db import transaction
        from .leads_score import recompute_lead_score
        from .cadence_plan import reporter_prochaine_touche, sync_relance_activity
        from .fiche_funnel import _emit_stage_changed
        from .leads_premier_contact import maybe_set_first_contacted_at
        with transaction.atomic():
            # Décision fondateur 08/10/2026 — SORTIR de « Signé » par une
            # action utilisateur dés-accepte le(s) devis du lead (retour à
            # « envoyé », chantier auto-créé annulé…), dans CETTE transaction
            # et AVANT l'écriture : un blocage (facture émise, chantier
            # avancé…) rend un 409 qui nomme la cause, rien n'est écrit.
            if (old.stage == stages.SIGNED and 'stage' in vd
                    and vd['stage'] != stages.SIGNED):
                from .fiche_funnel import SortieSigneBloquee, desaccepter_devis_du_lead
                try:
                    desaccepter_devis_du_lead(old, self.request.user)
                except SortieSigneBloquee as exc:
                    raise SortieSigneRefusee(exc.message) from exc
            with _save_borne_aux_champs(
                    instance, self._champs_ecrivables(ecrits)):
                super().perform_update(serializer)

            new_lead = serializer.instance
            # CRX25 — l'instance en mémoire peut porter des valeurs PÉRIMÉES
            # sur les champs NON écrits (une requête concurrente les a changés
            # entre la lecture et l'écriture) : on relit avant de journaliser,
            # sinon le chatter annoncerait un changement qui n'a jamais été
            # persisté — et la réponse renverrait au client un état qui n'est
            # pas celui de la base.
            new_lead.refresh_from_db()
            activity.log_changes(old, new_lead, self.request.user)
            _best_effort('relance', sync_relance_activity,
                         new_lead, self.request.user)
            # FG28 — Pose first_contacted_at à la première sortie de NEW.
            _best_effort('premier contact', maybe_set_first_contacted_at,
                         old, new_lead)
            # QJ6 — Recalcule et persiste le score après chaque mise à jour.
            _best_effort('score', recompute_lead_score, new_lead)
            # NTCRM12 — édition manuelle de l'étape depuis l'écran lead.
            _best_effort('étape', _emit_stage_changed, new_lead, old.stage,
                         new_lead.stage, self.request.user)
            # MRY10 — UN SEUL système de rappel. Le rival historique
            # (`CallLogPopover`, qui PATCHe `relance_date` seul) reste
            # fonctionnel : sur un lead à cadence active, ce PATCH est traité
            # comme un report de la prochaine touche, sinon les deux dates
            # divergeraient dès le premier appel — exactement ce que
            # l'invariant de `sync_relance_activity` interdit.
            # CAD156 — une HEURE saisie reporte la touche même si la date ne
            # change pas (« toujours jeudi, mais à 18 h »).
            if quand_rappel is not None or (
                    'relance_date' in serializer.validated_data
                    and new_lead.relance_date
                    and new_lead.relance_date != old.relance_date):
                try:
                    reporter_prochaine_touche(
                        new_lead, self.request.user,
                        quand_rappel or new_lead.relance_date)
                except Exception as exc:
                    logger.warning(
                        'ALEA30: report de touche échoué sur le lead #%s — '
                        'PATCH annulé', new_lead.pk, exc_info=True)
                    raise ReportToucheEchoue() from exc
        # AGR522 — au passage à « accordé » (approbation préalable FDA), une
        # étape MANUELLE datée rappelle le délai de 3 mois (interne, hors
        # gabarit). Best-effort : jamais bloquant pour l'enregistrement.
        # ACRM45 — et quand le statut QUITTE « accordé », l'étape est
        # annulée (même point d'entrée, clé stable ``rappel_fda``).
        accorde = Lead.DossierSubvention.ACCORDE
        if ((new_lead.dossier_subvention == accorde
             and (old.dossier_subvention != new_lead.dossier_subvention
                  or old.dossier_subvention_le
                  != new_lead.dossier_subvention_le))
                or (old.dossier_subvention == accorde
                    and new_lead.dossier_subvention != accorde)):
            from .cadence_filet import poser_rappel_subvention
            try:
                poser_rappel_subvention(new_lead, self.request.user)
            except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
                logger.warning('AGR522: rappel FDA non posé (lead #%s)',
                               new_lead.pk, exc_info=True)
        # CIQ513 — « Qui décide » noté au téléphone (conjoint/famille,
        # associé/direction, propriétaire tiers) pose l'étiquette « Décision à
        # plusieurs » (même effet que les réponses de touche). Idempotent ;
        # repasser à « seul » ne retire rien. Jamais bloquant.
        if old.decideur != new_lead.decideur:
            from .cadence_reponses import poser_decision_a_plusieurs_depuis_decideur
            try:
                poser_decision_a_plusieurs_depuis_decideur(
                    new_lead, self.request.user)
            except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
                logger.warning('CIQ513: étiquette non posée (lead #%s)',
                               new_lead.pk, exc_info=True)
        # AGR525 — la pompe passe au butane sur un agricole déjà contacté :
        # la tâche FDA apparaît pour les étapes atteintes (idempotent).
        if (old.pompe_alim_actuelle != new_lead.pompe_alim_actuelle
                and new_lead.pompe_alim_actuelle == 'butane'):
            from .fiche_funnel import rattraper_playbooks_pompe
            try:
                rattraper_playbooks_pompe(new_lead)
            except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
                logger.warning('AGR525: tâche FDA non générée (lead #%s)',
                               new_lead.pk, exc_info=True)
        # CIQ517 — un commercial/industriel déjà contacté passe en MT, en
        # régularisation 82-21 ou veut revendre : la tâche « raccordement et
        # autorisations du site » apparaît (idempotent, comme AGR525).
        if any(getattr(old, champ) != getattr(new_lead, champ)
               for champ in ('tension_raccordement', 'regularisation_8221',
                             'objectif_projet')):
            from .fiche_funnel import rattraper_playbooks_8221
            try:
                rattraper_playbooks_8221(new_lead)
            except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
                logger.warning('CIQ517: tâche 82-21 non générée (lead #%s)',
                               new_lead.pk, exc_info=True)
        # QJR590 — une correction d'identité du lead suit sur SA fiche Client
        # (imprimée sur le PDF) tant que celle-ci n'a pas divergé à la main.
        # CIQ403 — un client ENTREPRISE suit aussi son identité légale.
        if ecrits & {'nom', 'prenom', 'email', 'telephone', 'adresse',
                     'ville', 'societe', 'fonction_contact', 'ice', 'rc',
                     'if_fiscal', 'adresse_siege', 'tva_recuperable'}:
            from .clients_identite import synchroniser_identite_client
            try:
                synchroniser_identite_client(new_lead, old, self.request.user)
            except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
                logger.warning(
                    'QJR590: synchronisation client échouée (lead #%s)',
                    new_lead.pk, exc_info=True)
        # ACVI31 — bascules perdu, opposition, réouverture et responsable.
        from .fiche_ecritures import appliquer_bascules_fiche
        appliquer_bascules_fiche(old, new_lead, self.request.user)

    def get_permissions(self):
        # La table ``_DROITS_PAR_ACTION`` PRIME sur le permission_classes des
        # @action (bug CI #25) : une action à garde fine doit y figurer.
        droits = _DROITS_PAR_ACTION.get(self.action)
        if droits is not None:
            return droits(self)
        # SPL75 — les actions des mixins (cadence…) se gardent elles-mêmes ;
        # la chaîne finit sur _RepliIsAdminMixin ([IsAdminRole()]).
        return super().get_permissions()

    @extend_schema(request=sd.corps('CrmResumeAssocieRequest', accord_client=serializers.ChoiceField(choices=[True]),
                                    devis_id=serializers.IntegerField(),
                                    langue=serializers.CharField(required=False)),
                   responses=inline_serializer('CrmResumeAssocie', {
                       'wa_url': serializers.CharField(),
                       'phone': serializers.CharField(),
                       'message': serializers.CharField(),
                   }))
    @action(detail=True, methods=['post'], url_path='resume-associe',
            permission_classes=[IsResponsableOrAdmin])
    def resume_associe(self, request, pk=None):
        """AGR534 (contrat ``lead_resume_associe.json``, AGR504) — PRÉPARE le
        lien WhatsApp vers l'ASSOCIÉ (contact secondaire) avec le résumé de la
        proposition déjà envoyée. N'ENVOIE rien (décision D5) : le commercial
        ouvre ``wa_url``. Corps ``{devis_id, accord_client: true, langue?}``.

        Refus 403 sans ``client_pii_voir`` (le numéro est une PII) ; 400
        nommant ``accord_client`` (accord non coché),
        ``contact_secondaire_telephone`` (vide ou invalide) ou ``devis_id``
        (absent) ; ``devis_id`` d'un autre lead : 404, jamais envoyé : 409
        (ERR-ENF11-FUZZ-CRM). Effet : UNE ligne
        d'historique ; aucun statut, aucune date d'envoi, aucune cadence
        touchés (CAD144, règle #4 : le lien est la proposition existante)."""
        from apps.ventes.selectors import devis_for_lead
        from apps.ventes.utils.phone import normalize_phone_e164
        from apps.ventes.utils.whatsapp import build_wa_url

        from .models import LeadActivity
        from .serializers_communs import pii_masquee_pour
        from .cadence_messages import garde_contact_du_lead, message_resume_associe

        if pii_masquee_pour(request.user):
            return Response(
                {'detail': "Vous n'avez pas la permission de voir les "
                           'coordonnées du client.'},
                status=status.HTTP_403_FORBIDDEN)
        garde_contact_du_lead(lead := self.get_object())  # ACVI104 (D-ACVI-7) — opposé/perdu/archivé : 409
        accord = corps_objet(request).get('accord_client')  # fuzz #1176 : [null, null] → 400
        if not (accord is True or str(accord).strip().lower() == 'true'):
            return Response(
                {'accord_client': [
                    "Cochez l'accord du client avant de partager le résumé "
                    'avec son associé.']},
                status=status.HTTP_400_BAD_REQUEST)
        phone = (lead.contact_secondaire_telephone or '').strip()
        if not phone or not normalize_phone_e164(phone):
            return Response(
                {'contact_secondaire_telephone': [
                    'Aucun numéro valide pour le contact secondaire : '
                    'renseignez-le sur la fiche.']},
                status=status.HTTP_409_CONFLICT)  # donnée de la fiche : refus d'état
        brut = str(request.data.get('devis_id') or '').strip()
        devis = (devis_for_lead(lead, [int(brut)]) if brut.isdigit() else [])
        if not devis or devis[0].statut == 'brouillon':
            # ERR-ENF11-FUZZ-CRM — ``devis_id`` absent / non numérique : 400 ;
            # devis inconnu de CE lead : 404 ; jamais envoyé (brouillon) : 409.
            return Response(
                {'devis_id': [
                    "Ce devis n'a jamais été envoyé au client : rien à "
                    'partager.']},
                status=(status.HTTP_400_BAD_REQUEST if not brut.isdigit()
                        else status.HTTP_409_CONFLICT if devis
                        else status.HTTP_404_NOT_FOUND))
        devis = devis[0]
        langue = ((brut if isinstance(brut := request.data.get('langue'), str) else texte_verifie(request, 'langue'))
                  or lead.langue_preferee or 'fr').strip()  # fuzz #1176 : non texte → 400 nommé
        if langue not in ('fr', 'darija'):
            langue = 'fr'
        message = message_resume_associe(lead, devis, langue, user=request.user)  # AMSG12
        nom = (lead.contact_secondaire_nom or '').strip() or 'l’associé'
        activity.creer_activite(
            company=lead.company, lead=lead, user=request.user,
            kind=LeadActivity.Kind.NOTE,
            body=f'Résumé transmis à {nom} — accord du client noté '
                 f'(proposition {devis.reference}).')
        return Response({'wa_url': build_wa_url(phone, message),
                         'phone': phone, 'message': message})

    @extend_schema(request=None, responses=sd.OBJ)
    @action(detail=True, methods=['post'], url_path='synchroniser-client',
            permission_classes=[IsResponsableOrAdmin])
    def synchroniser_client(self, request, pk=None):
        """QJR590 (contrat ``lead_client_ecart.json``) — « Mettre à jour la
        fiche client » : recopie TOUT l'écart d'identité du lead vers SA fiche
        Client (``lead.client`` seulement, jamais un id du corps). 200
        ``{client_ecart, champs_mis_a_jour}`` | 409 ``{detail}`` (refus
        d'ÉTAT : aucune fiche liée, ou fiche anonymisée — ERR-ENF11-FUZZ-CRM)."""
        from .clients_identite import client_ecart, synchroniser_identite_client

        lead = self.get_object()
        if not lead.client_id:
            return Response(
                {'detail': "Ce lead n'est lié à aucune fiche client."},
                status=status.HTTP_409_CONFLICT)
        if getattr(lead.client, 'is_anonymized', False):
            return Response(
                {'detail': 'La fiche client est anonymisée : elle ne se '
                           'met plus à jour.'},
                status=status.HTTP_409_CONFLICT)
        champs, _message = synchroniser_identite_client(
            lead, None, request.user, force=True)
        lead.client.refresh_from_db()
        return Response({
            'client_ecart': client_ecart(lead),
            'champs_mis_a_jour': champs,
        })

    @extend_schema(responses=sd.OBJ)
    @action(detail=True, methods=['get'], url_path='jalons-devis',
            pagination_class=None,  # ENF15 : liste calculée complète, jamais paginée
            permission_classes=[HasPermissionOrLegacy('crm_voir')])
    def jalons_devis(self, request, pk=None):
        """CRX37 — jalons du cycle de vie des devis du lead (envoyé / ouvert /
        signé / refusé), pour fusion dans la timeline côté écran.

        Surface HTTP MINIMALE du sélecteur ``selectors.lead_jalons_devis``, qui
        lit ``apps.ventes.selectors.devis_events_for_lead`` (jamais un import
        de ``apps.ventes.models``). Additive : ``historique`` garde sa forme à
        l'octet, aucun mock existant n'est invalidé. Même permission que
        ``historique`` (``crm_voir``) — c'est le même historique de lead.

        Contrat : ``apps/crm/contract_samples/lead_jalons_devis.json``.
        """
        from .selectors import lead_jalons_devis

        lead = self.get_object()
        return Response({'results': lead_jalons_devis(lead)})

    # ── VISITE-CADENCE — LA VISITE TECHNIQUE, VUE DEPUIS LA FICHE LEAD ───────
    #
    # Ordre fondateur du 15/09/2026 : la visite est une ÉTAPE DU SUIVI
    # COMMERCIAL, proposée APRÈS l'envoi du devis. Elle doit donc se lire et se
    # PLANIFIER depuis la fiche du lead, pas seulement depuis l'app terrain.
    #
    # Ces trois routes appartiennent au CRM et portent SA portée de visibilité
    # (``crm_voir`` / ``crm_modifier``) — délibérément PAS la portée dure « mes
    # visites » de l'app terrain (VTA6), qui reste intacte sur SES routes : la
    # recopier ici cacherait à un responsable CRM les visites de son propre
    # dossier. La lecture des visites passe par le SÉLECTEUR de ``apps.visites``
    # (frontière M3) : ce module n'importe jamais ses modèles.

    # ENF11 (nocturne 15/10) — GET et POST ne servent pas la même forme : le
    # POST rend l'issue (201 fiche propriétaire créée, 200 sinon), déclarée.
    @extend_schema(methods=['GET'], responses=inline_serializer('CrmLeadLocataire', {
        'locataire': serializers.BooleanField(),
        'propose': serializers.ListField(child=serializers.CharField()),
        'motif_perte': serializers.CharField(),
    }))
    @extend_schema(methods=['POST'], request=sd.corps(
        'CrmLocataireRequest', proprietaire=serializers.DictField(required=False),
        proprietaire_inconnu=serializers.BooleanField(required=False)),
        extensions=sd.LOCATAIRE_SUITE, responses={code: sd.LOCATAIRE_ISSUE for code in (200, 201)})
    @action(detail=True, methods=['get', 'post'], url_path='locataire')
    def locataire(self, request, pk=None):
        """CAD164 — [TRANCHÉ 21/09/2026] le client est LOCATAIRE.

        ``GET`` : ce que l'écran propose — les deux suites (créer la fiche du
        propriétaire, ou « Perdu — Locataire ») quand la réponse est
        « locataire ».

        ``POST`` : ``{proprietaire: {nom, prenom?, telephone|whatsapp}}`` crée
        (ou relie, s'il est déjà connu) la fiche du propriétaire, liée au
        locataire — 201 ; ``{proprietaire_inconnu: true}`` clôt la fiche du
        locataire avec le motif EXISTANT « Locataire » — 200. Chaque refus
        NOMME son champ. Aucune valeur d'énumération neuve (contrat
        ``lead_locataire``)."""
        from .cadence_reponses import (
            clore_locataire_sans_proprietaire,
            creer_lead_proprietaire,
            proposition_locataire,
            refus_longueur_proprietaire,
            refus_proprietaire,
        )

        lead = self.get_object()
        if request.method == 'GET':
            return Response(proposition_locataire(lead))

        # Nocturne 24/10 : un corps qui n'est pas un objet JSON (texte, liste,
        # nombre) levait ``.get`` (500) — 400 nommé.
        if corps_objet(request).get('proprietaire_inconnu') is True:
            clore_locataire_sans_proprietaire(lead, request.user)
            lead.refresh_from_db()
            return Response({
                'issue': 'perdu_locataire',
                'lead_proprietaire': None,
                'locataire': {'id': lead.pk, 'ownership': lead.ownership,
                              'perdu': lead.perdu,
                              'motif_perte': lead.motif_perte or ''},
            })

        donnees = request.data.get('proprietaire')
        if donnees is None:
            return Response(
                {'proprietaire': ['« Propriétaire » : ses coordonnées, ou '
                                  '« propriétaire inconnu » pour clore la '
                                  'fiche avec le motif « Locataire ».']},
                status=status.HTTP_400_BAD_REQUEST)
        if refus := refus_proprietaire(donnees) or refus_longueur_proprietaire(donnees):
            # Les erreurs de CHAMP vivent sous `proprietaire` (même forme que
            # le corps) ; une charge illisible est refusée sur `proprietaire`.
            corps = refus if 'proprietaire' in refus else {'proprietaire': refus}
            return Response(corps, status=status.HTTP_400_BAD_REQUEST)
        # ACRM7 — rapprochement borné aux leads en portée (D-ACRM-1).
        proprietaire, cree = creer_lead_proprietaire(
            lead, request.user, donnees, queryset=self._leads_en_portee())
        lead.refresh_from_db()
        return Response({
            'issue': 'proprietaire_cree' if cree else 'proprietaire_relie',
            'lead_proprietaire': {'id': proprietaire.pk,
                                  'nom': proprietaire.nom,
                                  'prenom': proprietaire.prenom or ''},
            'locataire': {'id': lead.pk, 'ownership': lead.ownership,
                          'perdu': lead.perdu,
                          'motif_perte': lead.motif_perte or ''},
        }, status=status.HTTP_201_CREATED if cree else status.HTTP_200_OK)


# ── ZSAL2 — Plans d'activité ──────────────────────────────────────────────────


# ── FG36 — Modèles de messages WhatsApp/SMS ───────────────────────────────────


# ── QJ20 — Rendez-vous (visites commerciales/techniques) ──────────────────────


# ── FG39 — ObjectifCommercial / KPI Target ────────────────────────────────────


# ── FG242 — Suivi des concurrents sur deals perdus ────────────────────────────


# ── NTCRM4 — Catégories de forecast ──────────────────────────────────────────


# ── NTCRM10 — Plan de compte ─────────────────────────────────────────────────


# ── NTCRM12 — Playbooks de vente par étape ───────────────────────────────────


# ── QJ-EQUIPE-2 (14/09/2026) — écran de revue T-TRACE + registre équipe ──────


# ── CAD-D ── CAD45 — une touche « appel » traitée PAR ÉCRIT ──────────────────
