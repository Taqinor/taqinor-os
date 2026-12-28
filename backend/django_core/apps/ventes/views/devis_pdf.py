"""SPL139 — le rendu PDF du devis (``/proposal``, ``generer-pdf``,
``etat-pdf``, ``telecharger-pdf``), déplacement pur depuis
``views/devis.py`` : corps octet-identiques, routes inchangées.

RÈGLE #4 : ``/proposal`` reste le SEUL chemin du PDF client ; ce module ne
fait que RENDRE (aucun statut écrit), le routage ``USE_PREMIUM_QUOTE_ENGINE``
est inchangé et ``quote_engine/**`` n'est pas touché. Les imports
``from ..quote_engine import …`` / ``from ..utils.pdf import …`` restent
function-locaux (les ``mock.patch`` ``apps.ventes.quote_engine.*`` /
``apps.ventes.utils.pdf.*`` n'interceptent qu'ainsi).
"""
from django.http import HttpResponse
from drf_spectacular.utils import extend_schema
from drf_spectacular.utils import OpenApiParameter
from drf_spectacular.utils import OpenApiResponse
from drf_spectacular.types import OpenApiTypes
from . import openapi_docs as D
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response
from ..models import Devis
from authentication.permissions import IsAnyRole, IsResponsableOrAdmin
from apps.roles.permissions import IsInternalWriterOrPortalClientOwner
from ..domain.pdf_signe import FORMAT_POSSIBLE_SANS_ONDULEUR, FRAGMENT_REFUS_SANS_ONDULEUR
from ..gardes_lecture import LectureVentesHorsPortail
import logging

logger = logging.getLogger(__name__)


#: ADEV31 — le seul texte servi quand le rendu de ``/proposal`` échoue.
#: ENF11 (api-fuzz « Server error ») — la RÈGLE DURE du moteur (« une option
#: ne se rend jamais sans onduleur », ``quote_engine/builder.py``) lève un
#: ``ValueError`` dont ce fragment est stable : c'est un refus tenant au
#: CONTENU du devis (409), pas une panne (500). Le moteur n'est pas touché.
#: Fragment et format possible : ``domain/pdf_signe.py`` (lus aussi par la page
#: de suivi du client).
#: T4-X6-017 — une phrase de vendeur (aucun paramètre d'adresse) ; le format
#: possible est servi en CHAMP (contrat ``devis_proposal_refus.json``).
MSG_PROPOSITION_SANS_ONDULEUR = (
    "Aucune option de ce devis ne contient d'onduleur : le document à "
    "options ne peut pas être généré. Le format une page reste possible.")
MSG_PROPOSITION_INDISPONIBLE = (
    'Génération de la proposition momentanément indisponible.')


#: T4-X6-004 — « Devis final » refusé tant que la visite exigée n'est pas faite.
MSG_DEVIS_FINAL_SANS_VISITE = (
    "Devis final impossible : ce site demande une visite technique avant le "
    "devis final (%s). Enregistrez d'abord la visite (case « Visite effectuée » "
    "de la fiche du lead, ou visite validée), puis cochez « Devis final ».")


def refus_devis_final(devis):
    """T4-X6-004 — le motif (409) qui refuse « Devis final » (visite faite),
    sinon ``None``. Refusé quand le lead du devis exige une visite AVANT le
    devis (commercial / industriel : moyenne tension ou données du site
    inconnues — ``crm.services.visite_pro_avant_devis``, le drapeau du devis
    automatique, CIQ404) et qu'aucune visite n'est enregistrée : ni la case
    « Visite effectuée » du lead, ni une visite validée (``visites.selectors.
    visite_feu_vert``). Lecture seule ; le rendu d'une case légitime ne change
    pas."""
    lead = devis.lead if getattr(devis, 'lead_id', None) else None
    if lead is None:
        return None
    from apps.crm.services import visite_pro_avant_devis
    bloc = visite_pro_avant_devis(lead)
    if not bloc or getattr(lead, 'visite_effectuee', False):
        return None
    from apps.visites.selectors import visite_feu_vert
    if visite_feu_vert(devis.company_id, lead.id) is not None:
        return None
    return MSG_DEVIS_FINAL_SANS_VISITE % ', '.join(bloc.get('motifs') or [])


def _reponse_refus_devis_final(motif):
    return Response({'detail': motif, 'field': 'devis_final'},
                    status=status.HTTP_409_CONFLICT)


def _signaler_pdf_devis_genere(devis, user):
    """ADEV22 — émet ``document_pdf_generated(kind='devis')`` (journal
    d'audit) ; jamais bloquant pour le rendu. PEM11 — ``user`` : le compte
    connecté qui a demandé le PDF (les pages publiques n'émettent pas)."""
    from core.events import document_pdf_generated
    try:
        document_pdf_generated.send(
            sender=Devis, instance=devis, kind='devis', user=user)
    except Exception:  # noqa: BLE001 — un journal raté ne casse pas le rendu (D-ENF22-BLE001)
        logger.warning("devis_pdf._signaler_pdf_devis_genere : erreur ignorée (mode dégradé)", exc_info=True)
        import logging
        logging.getLogger(__name__).exception(
            'ADEV22 : audit PDF devis ignoré (devis %s)', devis.pk)


def _memes_options(devis, options):
    """R1-02/R1-03 — le dernier rendu persisté porte-t-il ces options ?"""
    from ..quote_engine import clean_pdf_options
    meta = devis.pdf_render_meta if isinstance(devis.pdf_render_meta, dict) else {}
    memorisees = meta.get('options')
    return (isinstance(memorisees, dict)
            and clean_pdf_options(memorisees) == clean_pdf_options(options))


class DevisPdfActionsMixin:
    """SPL139 — actions de rendu PDF de ``DevisViewSet`` (mixin, aucune base)."""

    @extend_schema(request=D.PdfOptionsRequest, responses={202: D.PdfTaskResponse, 409: D.ErreurDetail})
    @action(
        detail=True,
        methods=['post'],
        url_path='generer-pdf',
        permission_classes=[IsResponsableOrAdmin],
    )
    def generer_pdf(self, request, pk=None):
        devis = self.get_object()
        from ..quote_engine import clean_pdf_options
        from ..tasks import task_generate_devis_pdf
        # CI #997 — corps validé contre sa forme PUBLIÉE (400 nommé : drapeau
        # non booléen, texte blanc, corps non objet) ; puis whitelist moteur.
        from core.parseurs import corps_valide
        corps_valide(request, D.PdfOptionsRequest)
        # Format options (simulator parity) — whitelisted server-side.
        pdf_options = clean_pdf_options(request.data)
        # T4-X6-004 — pas de « Devis final » sans la visite que le site exige.
        motif = refus_devis_final(devis) if pdf_options.get('devis_final') else None
        if motif:
            return _reponse_refus_devis_final(motif)
        # L93G-22 — une annexe que ce document ne porte jamais : refusée en le disant.
        from ..quote_engine.options_pdf import refus_annexe_technique
        from ..quote_engine.residential.renderer import is_residential
        motif = refus_annexe_technique(devis, pdf_options, is_residential)
        if motif:
            return Response({'detail': motif, 'field': 'include_annexe_technique'},
                            status=status.HTTP_409_CONFLICT)
        # R1-02/R1-03 — la demande est consignée AVANT la mise en file (une
        # tâche exécutée sur-le-champ la clôt donc toujours APRÈS) ; elle
        # devient la dernière demande, ce qui efface aussi l'échec consigné
        # (WIR217 : un « Réessayer » ne repart pas déjà marqué en échec).
        from ..tasks import ouvrir_demande_pdf_devis
        demande = ouvrir_demande_pdf_devis(devis, pdf_options)
        task = task_generate_devis_pdf.delay(
            devis.id, pdf_options, demande=demande, user_id=request.user.id)
        # ADEV22 (C-ADEV-028) — l'entrée d'audit « PDF devis généré » n'est
        # plus écrite à la DEMANDE (202) : la tâche l'émet à son rendu réussi.
        return Response(
            {'task_id': task.id, 'demande': demande,
             'detail': 'Génération PDF lancée.'},
            status=status.HTTP_202_ACCEPTED,
        )

    @extend_schema(parameters=[OpenApiParameter('demande', OpenApiTypes.STR, required=False)],
                   responses=D.EtatPdfResponse)
    @action(
        detail=True,
        methods=['get'],
        url_path='etat-pdf',
        # Tout compte interne : un état de rendu, pas une donnée métier de plus.
        permission_classes=[IsAnyRole],
    )
    def etat_pdf(self, request, pk=None):
        """WIR217 — état de la génération du PDF : prêt / en cours / ÉCHEC.

        Le sondage du frontend ne lisait que ``fichier_pdf`` : un échec
        DÉFINITIF de ``task_generate_devis_pdf`` (retries épuisés) était donc
        invisible et le sondage tournait sans fin. Cet endpoint expose l'état
        consigné par la tâche (patron EXPORT_JOB, cache scopé société).

        ``erreur``/``date`` ne sont renseignés QUE sur l'état ``echec`` ; un
        rendu déjà prêt l'emporte toujours sur un échec plus ancien.

        R1-02/R1-03 — l'état est celui de la demande ``?demande=`` (rendue par
        ``generer-pdf``), sinon de la DERNIÈRE demande : un ANCIEN fichier
        (d'un autre format) ne fait plus dire « prêt » tant que cette demande
        n'est pas rendue ; une demande jamais close passe en ``echec`` après
        ``PDF_DEMANDE_DELAI_MAX_S``. ``fichier_pdf`` vaut « prêt ».
        """
        from ..tasks import etat_pdf_devis

        devis = self.get_object()  # scoping société (404 hors société)
        # Défense en profondeur (société de l'entrée de cache) : etat_pdf_devis.
        statut, erreur, date = etat_pdf_devis(
            devis, request.query_params.get('demande'))
        return Response({
            'devis': devis.pk,
            'statut': statut,
            'fichier_pdf': statut == 'pret',
            'erreur': erreur if statut == 'echec' else None,
            'date': date if statut == 'echec' else None,
        })

    @extend_schema(parameters=[OpenApiParameter('pdf_mode', OpenApiTypes.STR, required=False, enum=['full', 'onepage']),
                               OpenApiParameter('show_monthly', OpenApiTypes.STR, required=False),
                               OpenApiParameter('devis_final', OpenApiTypes.STR, required=False),
                               OpenApiParameter('include_etude', OpenApiTypes.STR, required=False),
                               OpenApiParameter('include_calepinage', OpenApiTypes.STR, required=False),
                               OpenApiParameter('include_note_calcul', OpenApiTypes.STR, required=False),
                               OpenApiParameter('langue', OpenApiTypes.STR, required=False)],
                   responses={(200, 'application/pdf'): OpenApiTypes.BINARY, 409: D.ErreurDetail})
    @action(
        detail=True,
        methods=['get'],
        url_path='proposal',
        # NTPRT10 — le client portail, propriétaire. ADVS23 — hors portail, la
        # lecture exige en plus un rôle du module Ventes.
        permission_classes=[IsInternalWriterOrPortalClientOwner,
                            LectureVentesHorsPortail],
    )
    def proposal(self, request, pk=None):
        """Canonical client-facing quote PDF path (CLAUDE.md rule #4).

        Renders the premium quote PDF for this devis (synchronously, via the
        vendored quote engine), stores it in MinIO and streams it inline.
        """
        devis = self.get_object()
        try:
            from ..quote_engine import clean_pdf_options, generate_premium_devis_pdf
            from ..utils.pdf import download_pdf
            # Format via query params, e.g. ?pdf_mode=onepage&devis_final=1
            raw = {
                'pdf_mode': request.query_params.get('pdf_mode'),
            }
            if 'show_monthly' in request.query_params:
                raw['show_monthly'] = request.query_params['show_monthly'] not in ('0', 'false')
            if 'devis_final' in request.query_params:
                raw['devis_final'] = request.query_params['devis_final'] in ('1', 'true')
            motif = refus_devis_final(devis) if raw.get('devis_final') else None
            if motif:  # T4-X6-004
                return _reponse_refus_devis_final(motif)
            # Page « Étude » (une page de plus au premium) — dégrade proprement sans elle
            # si le devis n'a pas de données d'étude (géré par le moteur).
            if 'include_etude' in request.query_params:
                raw['include_etude'] = request.query_params['include_etude'] in ('1', 'true')
            # CAL183 — page « Calepinage » (planche cotée). Le défaut est AUTO
            # (présente dès que le devis porte un calepinage dessinable) : le
            # paramètre n'existe donc QUE pour trancher explicitement, et son
            # absence laisse l'AUTO décider. `?include_calepinage=0` est
            # l'opt-out ; toute autre valeur vaut « oui » — même lecture que
            # `include_etude` juste au-dessus, jamais une seconde convention.
            if 'include_calepinage' in request.query_params:
                raw['include_calepinage'] = (
                    request.query_params['include_calepinage'] in ('1', 'true'))
            # APDF16 (C-APDF-007) / AMOT68 — annexe « Note de calcul » agricole
            # (AGR319) : même convention que `include_etude` (`1`/`true` =
            # oui). Absent ⇒ défaut moteur (pas d'annexe) ; un devis non
            # agricole ignore l'option (le moteur en décide).
            if 'include_note_calcul' in request.query_params:
                raw['include_note_calcul'] = (
                    request.query_params['include_note_calcul'] in ('1', 'true'))
            # NTI18N4 — langue de sortie du document, INDÉPENDANTE de la
            # langue d'interface de qui génère le PDF. `?langue=` écrase la
            # résolution auto (priorité : explicite > Client.langue_document
            # > repli société [NTI18N34, pas encore construit] > FR). Le
            # moteur reçoit toujours une valeur DÉJÀ résolue — jamais un
            # second moteur, jamais de logique de langue dupliquée ici.
            # APDF18 — la résolution AUTOMATIQUE (client, repli société) vit
            # désormais dans le moteur (APDF7) : la vue ne transmet que le
            # `?langue=` EXPLICITE (validé par le résolveur).
            if request.query_params.get('langue'):
                from apps.parametres.i18n_resolver import resolve_langue_sortie
                raw['langue_sortie'] = resolve_langue_sortie(
                    langue_explicite=request.query_params.get('langue'),
                    client=devis.client, company=devis.company)
            # ERR74 — /proposal is a safe GET: render + stream, but do NOT
            # persist fichier_pdf on every call (persist=False). The single
            # engine picks the residential (redesigned) or legacy renderer.
            key = generate_premium_devis_pdf(
                devis.id, clean_pdf_options(raw), persist=False)
            pdf_bytes = download_pdf(key)
        except Exception as exc:
            if (isinstance(exc, ValueError)
                    and FRAGMENT_REFUS_SANS_ONDULEUR in str(exc)):
                return Response({'detail': MSG_PROPOSITION_SANS_ONDULEUR,
                                 'format_possible': FORMAT_POSSIBLE_SANS_ONDULEUR},
                                status=status.HTTP_409_CONFLICT)
            # ADEV88 (C-ACI-012) — refus NOMMÉ du rendu premium C&I (AMOT79,
            # repli legacy fermé) : 409 + motif du builder, jamais un 500.
            from ..quote_engine.builder import FRAGMENT_REFUS_CI
            if isinstance(exc, ValueError) and FRAGMENT_REFUS_CI in str(exc):
                logger.warning('/proposal : rendu C&I refusé (devis %s) : %s',
                               devis.pk, exc)
                motif = str(exc).partition(' : ')[2].split(' ; aucun repli')[0]
                return Response(
                    {'detail': f'Devis commercial incomplet : {motif}'},
                    status=status.HTTP_409_CONFLICT)
            # ADEV31 (C-ADEV-043) — jamais le texte brut de l'exception au
            # client (hôte, bucket, chemin) : message neutre, pile au journal.
            logger.warning("devis_pdf.DevisPdfActionsMixin.proposal : erreur ignorée (mode dégradé)", exc_info=True)
            import logging
            logging.getLogger(__name__).exception(
                '/proposal : rendu échoué (devis %s)', devis.pk)
            return Response(
                {'detail': MSG_PROPOSITION_INDISPONIBLE},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        # ADEV22 — audit au RENDU réussi (M4 : ventes émet, le satellite audit
        # journalise AuditLog.Action.PDF ; signal synchrone, même acteur).
        _signaler_pdf_devis_genere(devis, request.user)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        # QD2 — nom cohérent (société _ type _ client _ référence).
        from ..utils.filenames import document_filename
        filename = document_filename(
            'Proposition', devis.reference,
            client=devis.client if devis.client_id else None,
            company=devis.company)
        response['Content-Disposition'] = (
            f'inline; filename="{filename}"'
        )
        return response

    # ENF49 (api-fuzz-full 42128456456, T6SpeD) — devis existant, PDF jamais
    # généré (ou fichier absent du stockage) = 409, règle d'ENF40 ; 404 reste
    # au devis absent / d'une autre société (``get_object``).
    @extend_schema(parameters=[OpenApiParameter('demande', OpenApiTypes.STR, required=False)], responses={
        (200, 'application/pdf'): OpenApiTypes.BINARY,
        409: OpenApiResponse(
            description='PDF pas encore généré (ou fichier absent du stockage).'),
    })
    @action(
        detail=True,
        methods=['get'],
        url_path='telecharger-pdf',
        permission_classes=[IsResponsableOrAdmin],
    )
    def telecharger_pdf(self, request, pk=None):
        devis = self.get_object()
        if not devis.fichier_pdf:
            return Response(
                {'detail': (
                    'PDF non disponible. '
                    'Cliquez d\'abord sur « Générer PDF ».'
                )},
                status=status.HTTP_409_CONFLICT,
            )
        try:
            from ..utils.pdf import download_pdf
            # PVFRESH — ce bouton livrait les octets du DERNIER rendu, quelle
            # que soit l'ancienneté de ce rendu : « Générer PDF », puis on
            # corrige une quantité, puis « Télécharger » → le commercial
            # repartait avec le PDF d'AVANT la correction et l'envoyait au
            # client, pendant que la page /proposition (qui, elle, re-rend à
            # chaque appel) montrait les chiffres à jour. C'est exactement la
            # divergence page/PDF signalée le 18/08/2026. On compare donc
            # l'empreinte des données à celle du fichier stocké : identiques →
            # aucun re-rendu (le cache garde tout son intérêt), différentes →
            # re-rendu dans LE MÊME format avant de servir.
            #
            # DÉGRADATION : si le rafraîchissement lui-même échoue (moteur ou
            # stockage momentanément indisponible), on retombe sur le fichier
            # stocké plutôt que de refuser le téléchargement — ce bouton
            # fonctionnait avant PVFRESH, il doit continuer de fonctionner.
            from ..quote_engine import cle_pdf_a_jour
            # R1-02/R1-03 — ``?demande=`` : le fichier remis est rendu dans les
            # options de CETTE demande (``cle_pdf_a_jour`` re-rend si le dernier
            # rendu persisté porte d'autres options), jamais le format d'une
            # autre demande. Sans paramètre : options du dernier rendu (inchangé).
            from ..tasks import options_demande_pdf_devis
            options = options_demande_pdf_devis(
                devis, request.query_params.get('demande'))
            try:
                cle = cle_pdf_a_jour(devis, options)
            except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
                logger.warning(
                    "devis_pdf.DevisPdfActionsMixin.telecharger_pdf : erreur ignorée (mode dégradé)", exc_info=True)
                import logging as _logging
                _logging.getLogger(__name__).warning(
                    'PVFRESH: rafraîchissement impossible pour %s — le fichier '
                    'stocké est servi tel quel', devis.reference,
                    exc_info=True)
                if options is not None and not _memes_options(devis, options):
                    # Le fichier stocké est d'un AUTRE format : ne jamais le
                    # remettre à la place de celui demandé.
                    raise
                cle = devis.fichier_pdf
            pdf_bytes = download_pdf(cle)
        except Exception:
            logger.warning(
                "devis_pdf.DevisPdfActionsMixin.telecharger_pdf : erreur ignorée (mode dégradé)", exc_info=True)
            return Response(
                {'detail': 'Fichier introuvable. Régénérez le PDF.'},
                status=status.HTTP_409_CONFLICT,
            )
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        # QD2 — nom cohérent (société _ type _ client _ référence).
        from ..utils.filenames import document_filename
        filename = document_filename(
            'Devis', devis.reference,
            client=devis.client if devis.client_id else None,
            company=devis.company)
        response['Content-Disposition'] = (
            f'inline; filename="{filename}"'
        )
        return response
