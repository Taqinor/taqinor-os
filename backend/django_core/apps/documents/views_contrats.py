"""API du dossier contractuel d'un chantier (contract_samples/*.json).

Portée : société de l'utilisateur ET portée de rôle de la fiche chantier
(``views._get_chantier_or_404``) — un acte d'une autre société, ou d'un
chantier hors portée, répond 404. Lecture : ``LectureChantiersOuVentes`` ;
écriture : + ``IsResponsableOrAdmin`` + le code de grille ``installation_gerer`` ;
modèle de la société : Directeur.
Refus servis ``{detail, code}`` (409 refus d'état, 400 corps invalide).

Garde de classe (``test_adoc_garde_classe_endpoints``) : l'acte est résolu
AVANT les permissions — un id invisible (autre société, hors portée de rôle)
répond 404 même sur une route refusée au rôle ; un chantier annulé répond 409
``chantier_annule`` à chaque verbe SERVI par la route (ses actes sont annulés :
le dossier ne se lit ni ne s'écrit, ``conception.md`` § 5). Un verbe que la
route ne sert pas répond 405 quel que soit l'id (règle du fuzz de l'API :
« unsupported method » ; la réponse ne dépend pas de l'acte, rien ne fuit).
"""
from django.http import Http404, HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from core import passe_outre
from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin
from core.conflit_etat import ConflitEtat

from .contrats import liens, selectors, services
from .contrats import identite_client as IC
from .contrats import types as T
from .serializers_contrats import (
    CorpsMarquerSigneSerializer, CorpsPatchSerializer, CorpsSignerSerializer,
    CorpsWhatsappSerializer, DetailActeSerializer,
    DossierContractuelSerializer, EnvoiWhatsappSerializer,
    ErreurActeSerializer, ModeleActeReponseSerializer, RefusActeSerializer,
)
from .views import LectureChantiersOuVentes, _get_chantier_or_404

PARAM_LANGUE = OpenApiParameter(
    'langue', OpenApiTypes.STR, required=False, enum=list(T.LANGUES),
    description="Langue du contenu servi : fr (défaut) ou ar (traduction "
                "arabe).")
#: Erreurs servies (401, 403, 404, 429 : ajoutés par le crochet ``ErreurApi``
#: de ``core.openapi_erreurs`` — enveloppe ``{detail, error}``, sans ``code``,
#: d'où aucun 404 déclaré ici). Le 409 « chantier annulé » est servi à TOUT
#: verbe, lectures comprises.
_ERR_409 = {409: RefusActeSerializer}
_ERREURS = {400: ErreurActeSerializer, **_ERR_409}
#: Code de la grille des écritures d'un acte : celui des chantiers (un acte
#: est un document du chantier) — décocher « Modifier » dans l'éditeur de
#: rôles retire le geste.
CODE_ECRITURE = 'installation_gerer'


class EstDirecteur(BasePermission):
    """Réservé au Directeur : la règle est celle, unique, de
    ``core.passe_outre.est_directeur`` (jamais recopiée ici)."""
    message = 'Réservé au Directeur.'

    def has_permission(self, request, view):
        return passe_outre.est_directeur(request.user)


def _refus(code, detail, statut_http=status.HTTP_400_BAD_REQUEST):
    return Response({'detail': detail, 'code': code}, status=statut_http)


def _langue(request):
    """``?langue=`` (défaut fr) ; toute autre valeur → None (400)."""
    langue = request.query_params.get('langue', T.LANGUE_DEFAUT)
    return langue if langue in T.LANGUES else None


def _chantier_annule_409():
    return ConflitEtat({'detail': 'Chantier annulé',
                        'code': T.CODE_CHANTIER_ANNULE},
                       code=T.CODE_CHANTIER_ANNULE)


def _acte_ou_404(request, pk):
    acte = selectors.acte_de_la_societe(
        getattr(request.user, 'company', None), pk)
    if acte is None:
        raise Http404
    acte.chantier = _get_chantier_or_404(request, acte.chantier_id)
    return acte


class _ActePortee:
    """Résout l'acte (société + portée de rôle de son chantier) AVANT les
    permissions de la vue : un id que l'utilisateur ne peut pas voir répond
    404 avant tout 403 ; un chantier annulé répond 409 dès que l'utilisateur
    a le droit de LIRE les chantiers (il voit alors la fiche : rien de nouveau
    n'est révélé) et avant les droits d'écriture ou de Directeur — sans cela
    une route réservée au Directeur répondait 403. Un verbe que la vue ne
    sert pas n'ouvre aucun acte : DRF répond 405, id connu ou non."""
    acte = None

    def check_permissions(self, request):
        user = request.user
        verbe = request.method.lower()
        servi = verbe != 'options' and getattr(self, verbe, None) is not None
        # Non authentifié : 401 par les permissions.
        if servi and user and user.is_authenticated:
            self.acte = _acte_ou_404(request, self.kwargs['pk'])
            if self.acte.chantier.annule:
                if not LectureChantiersOuVentes().has_permission(
                        request, self):
                    self.permission_denied(request)
                raise _chantier_annule_409()
        super().check_permissions(request)


#: D-CHL5-18 — les refus d'émission qui citent des montants de vente,
#: servis sans chiffre à qui ne les voit pas (même code).
_REFUS_SANS_MONTANT = {
    T.CODE_SOLDE_NON_REGLE: ("Le prix n'est pas réglé en totalité : le "
                             "bureau doit enregistrer le paiement du solde."),
    T.CODE_PAIEMENT_NON_ENREGISTRE: (
        "Les paiements de cette version ne sont pas tous enregistrés : le "
        "bureau doit les enregistrer avant l'émission."),
    T.CODE_MONTANT_FIGE: ("Les montants de cet acte ont changé : le bureau "
                          "doit le reprendre."),
}


def _erreur(exc, request=None):
    """Le refus servi ``{detail, code}``. Un gel par statut que le Directeur
    peut passer outre (``exc.effet``) revient marqué pour lui
    (``passe_outre`` + ``passe_outre_effet``, règle du 03/12/2026) ;
    inchangé pour tout autre compte. Un refus qui chiffre la vente est servi
    sans ses montants à qui ne les voit pas (D-CHL5-18)."""
    detail = exc.detail
    if (exc.code in _REFUS_SANS_MONTANT and request is not None
            and not voit_montants(request.user)):
        detail = _REFUS_SANS_MONTANT[exc.code]
    corps = {'detail': detail, 'code': exc.code}
    if getattr(exc, 'effet', None) and request is not None:
        corps = passe_outre.marquer(corps, request, effet=exc.effet)
    return Response(corps, status=exc.statut_http)


class _RequeteEcriture:
    """La requête vue comme un geste d'écriture (POST) : sert à évaluer les
    permissions des routes d'écriture pendant une lecture."""
    method = 'POST'

    def __init__(self, request):
        self._requete = request

    def __getattr__(self, nom):
        return getattr(self._requete, nom)


def ecrit_le_chantier(user, chantier):
    """Rejeu N1 — le chantier est dans la portée d'ÉCRITURE de ``user`` : la
    portée des écritures de la fiche (``scoper_chantiers``), sans l'ouverture
    en LECTURE au technicien affecté (``views._scope_chantier``)."""
    from apps.installations.selectors import scoper_chantiers
    return scoper_chantiers(
        type(chantier).objects.filter(pk=chantier.pk), user).exists()


def voit_montants(user):
    """D-ACAL-165 — les montants de vente : LA règle du lot,
    ``installations.prochaine_action.voit_montants_vente`` (``ventes_voir``
    ET ``prix_vente_voir`` ; compte hérité sans rôle fin : accès historique),
    jamais une copie."""
    from apps.installations.prochaine_action import voit_montants_vente
    return voit_montants_vente(user)


#: Le refus servi à qui ne voit pas les prix de vente, sur un acte à montants.
MSG_MONTANTS = ("Ce document porte des montants : il n'est pas visible avec "
                "votre profil.")


class MontantsVisibles(BasePermission):
    """D-ACAL-165 (comportement figé n° 13) — le RENDU d'un acte à montants
    (contenu, éditeur, PDF, lien remis au client) n'est servi qu'à qui voit
    les prix de vente : 403 en clair sinon. Les droits d'écriture du
    registre ne changent pas ; la page publique du client n'est pas visée.
    D-CHL5-18 : livraison et réception se servent alors sans montant."""
    message = MSG_MONTANTS

    def has_permission(self, request, view):
        acte = getattr(view, 'acte', None)
        return acte is None or selectors.lisible(
            acte, voit_montants(request.user))


class EditeurMontantsVisibles(MontantsVisibles):
    """L'éditeur (PATCH) d'un acte à montants : réservé à qui voit les prix
    de vente, version sans montant comprise (il réécrirait les articles de
    paiement de la version du bureau)."""

    def has_permission(self, request, view):
        acte = getattr(view, 'acte', None)
        return (acte is None or voit_montants(request.user)
                or acte.type not in T.TYPES_A_MONTANTS)


def _sans_montant(request):
    """D-CHL5-18 — les gestes de qui ne voit pas les prix de vente
    (émettre, signer, remettre) portent la version sans montant."""
    return not voit_montants(request.user)


class PorteeEcritureDuChantier(BasePermission):
    """Rejeu N1 — un geste d'écriture sur un acte exige que son chantier soit
    dans la portée d'écriture de l'utilisateur : le technicien qui LIT la
    fiche de son chantier n'en émet ni n'en signe les actes."""
    message = ("Vous ne pouvez pas modifier les documents de ce chantier : "
               "il n'est pas dans votre portée.")

    def has_permission(self, request, view):
        acte = getattr(view, 'acte', None)
        return acte is None or ecrit_le_chantier(request.user, acte.chantier)


def _droits(request, chantier):
    """Les droits d'écriture de l'utilisateur, évalués avec les MÊMES
    permissions que les routes d'écriture (rôle + droit de la grille +
    portée d'écriture du chantier) et que l'enregistrement du modèle
    (Directeur) : les ``peut_*`` servis disent la vérité. ``voir_montants`` :
    sans le droit des prix de vente, aucun montant n'est servi."""
    ecriture = _RequeteEcriture(request)
    vue = ActeEmettreView()
    ecrire = all(p.has_permission(ecriture, vue) for p in (
        IsResponsableOrAdmin(), DroitDeLaGrille(CODE_ECRITURE)())) \
        and ecrit_le_chantier(request.user, chantier)
    return {'ecrire': ecrire,
            'enregistrer_modele': EstDirecteur().has_permission(
                request, ActeModeleView()),
            'voir_montants': voit_montants(request.user),
            'passe_outre': passe_outre.est_directeur(request.user)}


def _detail(acte, langue='fr', avertissements=None, request=None):
    donnees = selectors.detail_acte(
        acte, langue,
        droits=(_droits(request, acte.chantier) if request is not None
                else None))
    # ACTR71 : ce que CE geste a raté, à part du résumé permanent — servi à
    # QUICONQUE fait le geste, technicien sans le droit des prix compris
    # (D-CHL5-18) : ces phrases (PDF non produit, non rangé, non partagé —
    # ``services.deposer_pdfs``) ne portent aucun montant.
    donnees['avertissements_geste'] = list(avertissements or [])
    # D-ACAL-165 : rien n'est ajouté au résumé de qui ne voit pas les prix.
    if avertissements and (request is None or voit_montants(request.user)):
        donnees['avertissements'] = list(donnees['avertissements']) + list(
            avertissements)
    return Response(donnees)


def _corps_invalide(serializer):
    premier = next(iter(serializer.errors.items()), ('corps', ['invalide']))
    champ, messages = premier
    message = messages[0] if isinstance(messages, list) and messages else messages
    return _refus(T.CODE_CONTENU_INVALIDE, f'{champ} : {message}')


class DossierContractuelView(APIView):
    """Le dossier contractuel d'un chantier (cinq actes, prochaine action).
    Prépare le dossier s'il manque (idempotent)."""
    permission_classes = [LectureChantiersOuVentes]

    @extend_schema(responses={200: DossierContractuelSerializer, **_ERR_409})
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        if chantier.annule:
            raise _chantier_annule_409()
        return Response(selectors.dossier_du_chantier(
            chantier, request.user, droits=_droits(request, chantier)))


class _ActeVue(_ActePortee, APIView):
    # Rejeu direct 4 R2 : un geste d'écriture (émettre, régénérer, rouvrir,
    # signer, marquer signé, remettre) sur un acte à montants est refusé à
    # qui ne les lit pas, avec la phrase de la lecture ; droits du registre
    # inchangés.
    permission_classes = [LectureChantiersOuVentes, IsResponsableOrAdmin,
                          DroitDeLaGrille(CODE_ECRITURE),
                          PorteeEcritureDuChantier, MontantsVisibles]


class ActeDetailView(_ActePortee, APIView):
    """Détail d'un acte (résumé + contenu) ; PATCH = personnaliser un
    brouillon."""

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            # L'éditeur ne s'ouvre pas sur un acte qu'on ne peut pas lire.
            return [LectureChantiersOuVentes(), MontantsVisibles()]
        return [LectureChantiersOuVentes(), IsResponsableOrAdmin(),
                DroitDeLaGrille(CODE_ECRITURE)(), PorteeEcritureDuChantier(),
                EditeurMontantsVisibles()]

    @extend_schema(parameters=[PARAM_LANGUE],
                   responses={200: DetailActeSerializer, **_ERREURS})
    def get(self, request, pk):
        langue = _langue(request)
        if langue is None:
            return _refus(T.CODE_CONTENU_INVALIDE,
                          'Langue inconnue : fr ou ar attendu.')
        acte = self.acte
        return Response(selectors.detail_acte(
            acte, langue, droits=_droits(request, acte.chantier)))

    @extend_schema(request=CorpsPatchSerializer,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def patch(self, request, pk):
        corps = CorpsPatchSerializer(data=request.data)
        if not corps.is_valid():
            return _corps_invalide(corps)
        acte = self.acte
        langue = corps.validated_data['langue']

        def modifier():
            try:
                frais = services.modifier(
                    acte, corps.validated_data['surcharges'], request.user,
                    langue, passe_outre=passe_outre.accorde(request))
            except services.ErreurActe as exc:
                return _erreur(exc, request)
            return _detail(frais, langue,
                           getattr(frais, 'avertissements_depot', None),
                           request=request)
        # Modifier un acte ÉMIS le réémet : même garde d'étape (ACHT1428).
        if acte.statut == T.EMIS:
            return _emission_pv_gardee(request, acte, modifier)
        return modifier()


class ActePdfView(_ActePortee, APIView):
    """Le PDF d'un acte : vivant pour un brouillon, figé ensuite."""
    permission_classes = [LectureChantiersOuVentes, MontantsVisibles]

    @extend_schema(parameters=[PARAM_LANGUE],
                   responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                              **_ERREURS})
    def get(self, request, pk):
        langue = _langue(request)
        if langue is None:
            return _refus(T.CODE_CONTENU_INVALIDE,
                          'Langue inconnue : fr ou ar attendu.')
        acte = self.acte
        pdf = services.pdf_de_l_acte(acte, langue,
                                     sans_montant=_sans_montant(request))
        nom = (acte.reference or f'acte-{acte.pk}') + (
            '-ar' if langue == 'ar' else '')
        reponse = HttpResponse(pdf, content_type='application/pdf')
        reponse['Content-Disposition'] = f'inline; filename="{nom}.pdf"'
        return reponse


def _emission(request, acte, geste, **options):
    """Un geste qui (ré)émet un acte : son détail avec les avertissements du
    dépôt, ou le refus servi ``{detail, code}``."""
    try:
        acte, avertissements = geste(acte, request.user, **options)
    except services.ErreurActe as exc:
        return _erreur(exc, request)
    return _detail(acte, avertissements=avertissements, request=request)


def _emission_pv_gardee(request, acte, lancer):
    """ACHT1428 — pas de PV de réception (ré)émis avant l'étape « Installé » :
    la règle (et le passe-outre du Directeur) vit côté chantiers. Vaut pour
    TOUT geste qui (ré)émet : émettre, régénérer, modifier un acte déjà émis
    (un chantier reculé d'étape ne réémet pas son PV en silence). Le
    passe-outre n'est inscrit au journal qu'après une émission RÉUSSIE, dans
    la même transaction. ``lancer()`` rend la réponse du geste.
    Le motif du passe-outre est facultatif (Reda, 25/12/2026) : écrit, il va
    au journal ; absent, le geste passe quand même."""
    if acte.type != T.RECEPTION:
        return lancer()
    from django.db import transaction

    from apps.installations import regles_etape
    chantier = acte.chantier
    refus = regles_etape.refus_emission_pv_reception(chantier, request)
    if refus:
        return _erreur(services.ErreurActe(
            T.CODE_ETAT, refus[0], effet=refus[1]), request)
    if not regles_etape.raison_pv_reception_avant_installe(chantier):
        return lancer()
    motif = regles_etape.motif_du_saut(request)   # facultatif : tracé s'il est écrit
    with transaction.atomic():  # émission par passe-outre
        reponse = lancer()
        if reponse.status_code == status.HTTP_200_OK:
            regles_etape.tracer_emission_pv_reception(chantier, request, motif)
    return reponse


class ActeEmettreView(_ActeVue):
    """Fige le contenu (français et arabe) et les PDF ; statut « émis »."""

    @extend_schema(request=None,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def post(self, request, pk):
        acte = self.acte
        return _emission_pv_gardee(request, acte, lambda: _emission(
            request, acte, services.emettre,
            sans_montant=_sans_montant(request)))


class ActeRegenererView(_ActeVue):
    """Refait un acte émis non signé avec les textes et les données du jour
    (nouvelle version), sans repasser par le brouillon (signé : passe-outre
    du directeur)."""

    @extend_schema(request=None,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def post(self, request, pk):
        acte = self.acte
        return _emission_pv_gardee(request, acte, lambda: _emission(
            request, acte, services.regenerer,
            passe_outre=passe_outre.accorde(request),
            sans_montant=_sans_montant(request)))


class ActeRouvrirView(_ActeVue):
    """Retour au brouillon d'un acte émis non signé (signé : passe-outre
    du directeur, version signée conservée)."""

    @extend_schema(request=None,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def post(self, request, pk):
        acte = self.acte
        try:
            acte = services.rouvrir(acte, request.user,
                                    passe_outre=passe_outre.accorde(request))
        except services.ErreurActe as exc:
            return _erreur(exc, request)
        return _detail(acte, request=request)


def _agent(request):
    return str(request.META.get('HTTP_USER_AGENT', ''))[:300]


def _ip(request):
    from core.throttling import ip_de_requete
    return ip_de_requete(request) or ''


class ActeSignerView(_ActeVue):
    """Signature tracée sur place (composant SignaturePad)."""

    @extend_schema(request=CorpsSignerSerializer,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def post(self, request, pk):
        corps = CorpsSignerSerializer(data=request.data)
        if not corps.is_valid():
            return _corps_invalide(corps)
        acte = self.acte
        try:
            acte, avertissements = services.signer_sur_place(
                acte, user=request.user, ip=_ip(request), agent=_agent(request),
                sans_montant=_sans_montant(request), **corps.validated_data)
        except services.ErreurActe as exc:
            return _erreur(exc, request)
        return _detail(acte, avertissements=avertissements,
                       request=request)


class ActeMarquerSigneView(_ActeVue):
    """Signature sur papier : l'exemplaire signé à la main est noté."""

    @extend_schema(request=CorpsMarquerSigneSerializer,
                   responses={200: DetailActeSerializer, **_ERREURS})
    def post(self, request, pk):
        corps = CorpsMarquerSigneSerializer(data=request.data)
        if not corps.is_valid():
            return _corps_invalide(corps)
        acte = self.acte
        signe_le = corps.validated_data.get('signe_le')
        try:
            acte, avertissements = services.marquer_signe_papier(
                acte, signataire_nom=corps.validated_data['signataire_nom'],
                signe_le=signe_le.isoformat() if signe_le else None,
                version=corps.validated_data['version'],
                user=request.user, ip=_ip(request), agent=_agent(request),
                sans_montant=_sans_montant(request))
        except services.ErreurActe as exc:
            return _erreur(exc, request)
        return _detail(acte, avertissements=avertissements,
                       request=request)


class ActeModeleView(_ActePortee, APIView):
    """Enregistre les sections de texte de l'acte comme modèle de la société
    (Directeur)."""
    permission_classes = [LectureChantiersOuVentes, EstDirecteur]

    @extend_schema(request=None,
                   responses={200: ModeleActeReponseSerializer, **_ERR_409})
    def post(self, request, pk):
        acte = self.acte
        return Response({'detail': services.enregistrer_modele(
            acte, request.user)})


class ActeWhatsappView(_ActeVue):
    """Remettre un acte émis ou signé au client par WhatsApp. N'envoie
    RIEN : rend le message pré-rempli et son lien ``wa.me`` ; le lien du
    message ouvre la page publique de l'acte, sans compte
    (``liens.DUREE_JOURS`` jours) : le client y lit le PDF et, si l'acte est
    émis et signable à distance, le signe (``public_views``).
    Mêmes droits que les autres gestes d'un acte (qui émet un acte le remet) :
    le geste écrit une ligne à l'historique du chantier. D-ACAL-165 : le
    lien rendu ouvre l'acte et ses montants — refusé à qui ne les voit pas ;
    D-CHL5-18 : livraison et réception, le lien ouvre leur version sans
    montant. Client opposé au contact (D-ACTR-12) : l'envoi reste permis,
    ``client_oppose`` le dit et l'écran avertit l'agent."""

    @extend_schema(request=CorpsWhatsappSerializer,
                   responses={200: EnvoiWhatsappSerializer, **_ERREURS})
    def post(self, request, pk):
        from apps.ventes.domain.encaissements import public_url
        from apps.ventes.utils.whatsapp import build_wa_url
        corps = CorpsWhatsappSerializer(data=request.data)
        if not corps.is_valid():
            return _corps_invalide(corps)
        acte = self.acte
        langue = corps.validated_data['langue']
        if not liens.envoyable(acte):
            return _refus(
                T.CODE_ETAT,
                "Émettez l'acte avant de l'envoyer : un brouillon porte la "
                "mention PROJET." if acte.statut == T.BROUILLON
                else (IC.avertissement_autre_client(acte)
                      or ["Cet acte est annulé : il ne s'envoie pas."])[0],
                status.HTTP_409_CONFLICT)
        telephone = liens.telephone_du_client(acte.chantier)
        if not telephone:
            # Le numéro vient de la fiche, pas du corps : refus d'état (409).
            return _refus(
                T.CODE_SANS_TELEPHONE,
                "Le client n'a pas de numéro de téléphone valide : "
                "complétez sa fiche.", status.HTTP_409_CONFLICT)
        jeton = liens.jeton_public(acte, langue,
                                   sans_montant=_sans_montant(request))
        url = public_url(liens.CHEMIN_PAGE.format(jeton=jeton), request)
        message = liens.message_whatsapp(acte, langue, url)
        # Trace au journal du chantier : qui a préparé l'envoi de quel acte,
        # et vers quel numéro (jamais dans le jeton : il est dans l'adresse).
        # Le numéro n'y est lu que par qui voit celui de la fiche.
        from apps.installations import activity
        oppose = liens.client_oppose(acte.chantier, telephone)
        activity.log_note(
            acte.chantier, request.user,
            f'Lien WhatsApp préparé pour {acte.reference or T.TITRES[acte.type]}'
            f' ({T.TITRES[acte.type]}, version {acte.version}), pour le '
            f'{telephone}.' + (
                " Le client a demandé à ne plus être contacté : l'agent en a "
                'été averti.' if oppose else ''),
            cite=activity.CITE_TELEPHONE)
        return Response({'wa_url': build_wa_url(telephone, message),
                         'phone': telephone, 'message': message, 'url': url,
                         'signable': liens.signable_a_distance(acte),
                         'duree_jours': liens.DUREE_JOURS,
                         # D-ACTR-12 : rien n'est refusé, l'écran avertit.
                         'client_oppose': oppose})
