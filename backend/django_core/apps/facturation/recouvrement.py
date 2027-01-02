"""Recouvrement (workstream E) : niveaux de relance, liste des impayés, balance
âgée, relevé de compte client. VUE / CONSIGNE / IMPRESSION uniquement — aucun
envoi (email/SMS/courrier). L'envoi reste pour une session future.
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from apps.ventes import openapi_shapes as SH
from apps.ventes.openapi_params import qstr
import re
from decimal import Decimal

from django.db import transaction
from django.http import HttpResponse
from rest_framework.parsers import JSONParser
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from apps.crm.selectors import client_base_qs
from authentication.permissions import (
    IsAdminRole, IsResponsableOrAdmin, LectureDuModule,
)

from apps.ventes.gardes_lecture import LectureFactures
from apps.ventes.models import (
    Facture, FollowupLevel, Paiement, ParametrageRelanceClient,
    PromessePaiement,
)
from apps.facturation.serializers import (
    FollowupLevelSerializer,
    ParametrageRelanceClientSerializer,
    PromessePaiementSerializer,
)
import logging

logger = logging.getLogger('apps.ventes.recouvrement')


def _s(x):
    """Decimal → chaîne au centime (2 décimales)."""
    return str(Decimal(x).quantize(Decimal('0.01')))


# ── AUD130 — UN SEUL rendu de message de relance ───────────────────────────
# `seed_defaults` (plus bas) sème trois messages contenant `{reference}` et
# AUCUN code ne les formatait : l'email faisait `message.strip()` et la lettre
# PDF rendait `{{ message }}` tel quel, si bien que le client recevait
# littéralement « Mise en demeure : la facture {reference} est en retard ».
# Arbitrage retenu (la tâche impose de trancher) : les placeholders RESTENT
# dans les messages configurables et sont rendus ici — jamais ailleurs.

#: Jeu de variables DÉCLARÉ, la seule chose qu'un message de relance peut citer.
VARIABLES_RELANCE = ('reference', 'client', 'montant_du', 'jours_retard',
                     'date_echeance')

#: Une accolade ouvrante suivie de n'importe quoi jusqu'à la fermante. Volontai-
#: rement large : un `{ }` ou un `{variable_inexistante}` doit disparaître, pas
#: faire échouer le rendu (un KeyError de `str.format` renverrait un 500 sur la
#: lettre de relance — le contraire du but).
_PLACEHOLDER_RE = re.compile(r'\{[^{}]*\}')


def mots_non_remplis(texte):
    """Morceaux à accolades que le rendu ferait disparaître (D-PP-47)."""
    texte = texte or ''
    fautifs = [m for m in _PLACEHOLDER_RE.findall(texte)
               if m[1:-1].strip() not in VARIABLES_RELANCE]
    reste = _PLACEHOLDER_RE.sub('', texte)
    return fautifs + [a for a in '{}' if a in reste]


def variables_relance(facture):
    """Valeurs des variables déclarées pour ``facture``, prêtes à insérer."""
    from core.money import quantize_mad

    client = getattr(facture, 'client', None)
    nom_client = ''
    if client is not None:
        nom_client = (
            f"{getattr(client, 'nom', '') or ''} "
            f"{getattr(client, 'prenom', '') or ''}").strip()
    try:
        # CIQ214 — la relance ne réclame que l'EXIGIBLE (retenue de garantie
        # non libérée exclue).
        montant = quantize_mad(montant_exigible(facture) or 0)
    except Exception:  # pragma: no cover — facture sans montant exploitable
        logger.warning("recouvrement.variables_relance : erreur ignorée (mode dégradé)", exc_info=True)
        montant = Decimal('0.00')
    jours = getattr(facture, 'jours_retard', 0) or 0
    # AARG53 — l'échéance de la part encore due, celle de ``jours_retard``.
    echeance = getattr(facture, 'echeance_exigible', None)
    return {
        'reference': getattr(facture, 'reference', '') or '',
        'client': nom_client,
        'montant_du': f'{montant:.2f}',
        'jours_retard': str(jours),
        # AARG24 — ce que le client lit, jamais un champ vide dans la phrase.
        'date_echeance': (echeance.strftime('%d/%m/%Y') if echeance
                          else 'non précisée'),
    }


def rendre_message_relance(niveau, facture):
    """Message de relance RENDU : le seul endroit où `{…}` est substitué.

    ``niveau`` accepte les trois formes qui circulent dans le code : un
    ``FollowupLevel``, le dict `{ordre, nom, delai_jours}` que le beat fabrique,
    ou directement la chaîne du message. Retourne toujours une chaîne SANS
    accolade : une variable hors du jeu déclaré (``VARIABLES_RELANCE``) est
    retirée silencieusement plutôt que de faire échouer l'envoi ou la lettre.
    """
    if niveau is None:
        message = ''
    elif isinstance(niveau, str):
        message = niveau
    elif isinstance(niveau, dict):
        message = niveau.get('message') or ''
    else:
        message = getattr(niveau, 'message', '') or ''
    message = (message or '').strip()
    if not message:
        return ''
    valeurs = variables_relance(facture)
    # AARG24 — dans le texte client, le montant s'écrit à la française (700,00).
    valeurs['montant_du'] = valeurs['montant_du'].replace('.', ',')

    def _remplacer(match):
        cle = match.group(0)[1:-1].strip()
        return valeurs.get(cle, '') if cle in VARIABLES_RELANCE else ''

    rendu = _PLACEHOLDER_RE.sub(_remplacer, message)
    # Accolades orphelines (message mal formé saisi à la main) : elles ne
    # doivent jamais atteindre un document client.
    rendu = rendu.replace('{', '').replace('}', '')
    # Une variable retirée laisse un double espace — on recolle proprement.
    return re.sub(r'[ \t]{2,}', ' ', rendu).strip()


# ── AUD131 — UN SEUL prédicat « cette facture est-elle relançable ? » ──────
# La vue `relancer` ne vérifiait NI le statut NI le reste dû, alors que le cron
# excluait payee/annulee/brouillon et court-circuitait `montant_du <= 0` : une
# facture déjà payée pouvait donc recevoir une mise en demeure. Les trois
# surfaces (vue, `_facture_due_rows`, `relance_reminders`) partagent désormais
# cette définition — la changer les change toutes les trois.

#: Statuts qui sortent une facture de toute file de relance.
STATUTS_NON_RELANCABLES = ('payee', 'annulee', 'brouillon')

#: AFAC40 (C-AFAC-032) — UNE définition « document visible du client » : un
#: brouillon (non émis) ou une facture annulée n'existe pas pour le client ;
#: ni relevé (écran, PDF, portail, envoi mensuel) ni balance portail ne les
#: comptent — même règle que ``kpis_factures`` (brouillons exclus).
STATUTS_HORS_RELEVE = ('brouillon', 'annulee')


def facture_envoyable(facture):
    """AMSG31 — ``(True, '')`` si la facture peut partir au client par e-mail
    (émise, payée, en retard), sinon ``(False, motif)`` : un document
    ``STATUTS_HORS_RELEVE`` n'existe pas pour le client."""
    if getattr(facture, 'statut', '') in STATUTS_HORS_RELEVE:
        return False, (f'Statut {facture.get_statut_display()} : seule une facture '
                       'émise, payée ou en retard part au client.')
    return True, ''


def facture_relancable(facture):
    """``(True, '')`` si ``facture`` peut être relancée, sinon ``(False, motif)``.

    Le motif est un message destiné à l'utilisateur (renvoyé tel quel en 400).
    """
    statut = getattr(facture, 'statut', '')
    if statut in STATUTS_NON_RELANCABLES:
        libelle = statut
        try:
            libelle = facture.get_statut_display()
        except Exception:  # pragma: no cover — objet non-modèle
            logger.warning("recouvrement.facture_relancable : erreur ignorée (mode dégradé)", exc_info=True)
        return False, (
            f'Statut {libelle} : la relance ne concerne qu\'une facture '
            f'ouverte et due.')
    if getattr(facture, 'contestee_le', None):  # AARG22 — D-AFAC-89 (a)
        return False, 'Facture contestée : la relance est suspendue.'
    if (montant_exigible(facture) or 0) <= 0:
        return False, 'Facture soldée : plus rien à relancer.'
    return True, ''


def facture_en_retard_a_relancer(facture):
    """Échéance passée ET relançable ET non exclue des relances : la règle des
    « factures en retard » de la page « À faire » (:func:`factures_dues_qs` +
    :func:`facture_relancable`), lue facture par facture sur la liste."""
    return (not facture.exclu_relances and facture.jours_retard > 0
            and facture_relancable(facture)[0])


def montant_exigible(facture):
    """CIQ214 — ce qu'une relance peut réclamer : ``Facture.
    montant_exigible`` (``montant_du`` − retenue de garantie non libérée),
    repli sur ``montant_du`` pour un objet qui ne la porte pas."""
    if hasattr(facture, 'montant_exigible'):
        return facture.montant_exigible
    return getattr(facture, 'montant_du', 0)


# ── Niveaux de relance par défaut — LA source unique (fondateur, 05/10/2026) ──
# Les 3 niveaux canoniques de la migration ``ventes/0010_seed_followup_levels``
# (ordre 1-3, J+7 / J+15 / J+30, canal email par défaut). ``seed-defaults``
# semait jusqu'ici un SECOND jeu divergent (Rappel / Relance / Mise en demeure,
# ordre 0-2) : il lit désormais celui-ci. Une migration ne doit pas importer le
# code de l'app (état figé) : 0010 garde sa copie de l'ancien texte, et
# ``facturation/0027`` (AARG24) réécrit les niveaux encore à cet ancien texte.
NIVEAUX_RELANCE_DEFAUT = (
    (1, 'Rappel courtois', 7,
     "Sauf erreur de notre part, la facture {reference} reste en attente de "
     "règlement : {montant_du} MAD dus (échéance : {date_echeance}). "
     "Merci de votre retour."),
    (2, 'Relance', 15,
     "Malgré notre précédent rappel, la facture {reference} demeure impayée : "
     "{montant_du} MAD dus (échéance : {date_echeance}). "
     "Merci de procéder au règlement dans les meilleurs délais."),
    (3, 'Relance ferme', 30,
     "La facture {reference} est en retard de paiement important : "
     "{montant_du} MAD dus (échéance : {date_echeance}). À défaut de "
     "règlement, nous serons contraints d'envisager des mesures de "
     "recouvrement."),
)


# TP-06 — champs d'un niveau tracés au journal des réglages, en mots d'équipe.
_CHAMPS_NIVEAU = {
    'nom': 'nom',
    'ordre': 'ordre',
    'delai_jours': 'délai en jours',
    'canal': "moyen d'envoi",
    'message': 'message',
    'taux_interet_annuel': "taux d'intérêt par an",
    'frais_fixes': 'frais fixes',
}


def _valeurs_niveau(pk, verrou=False):
    """Valeurs d'un niveau telles qu'ENREGISTRÉES (relues en base, pour que
    « 0 » et « 0.00 » soient la même), ``{}`` s'il n'existe pas."""
    qs = FollowupLevel.objects.filter(pk=pk)
    niveau = (qs.select_for_update() if verrou else qs).first()
    if niveau is None:
        return {}
    return {
        champ: (niveau.get_canal_display() if champ == 'canal'
                else getattr(niveau, champ))
        for champ in _CHAMPS_NIVEAU}


def _tracer_niveau(niveau, avant, apres, user):
    """Une ligne au journal par champ réellement changé (création : avant
    vide ; suppression : après vide). À appeler dans la transaction de
    l'écriture : sans trace, rien n'est enregistré."""
    from apps.parametres.models_audit import SettingsAuditLog
    nom = apres.get('nom') or avant.get('nom')
    for champ, libelle in _CHAMPS_NIVEAU.items():
        ancien, nouveau = avant.get(champ), apres.get(champ)
        if ancien == nouveau or (ancien in (None, '') and nouveau in (None, '')):
            continue
        SettingsAuditLog.log_change(
            company=niveau.company, user=user, section='relances',
            field=f'niveau_relance.{niveau.pk}.{champ}',
            field_label=f'Niveau « {nom} » : {libelle}',
            old=ancien, new=nouveau)


def ensure_default_followup_levels(company, user=None):
    """Garantit qu'une société a ses niveaux de relance : crée les 3 niveaux
    canoniques (``NIVEAUX_RELANCE_DEFAUT``) SEULEMENT si elle n'en a AUCUN.

    Idempotent ; ne touche JAMAIS des niveaux existants (même un seul niveau
    personnalisé suffit à ne rien créer). ``company`` None → no-op (jamais de
    niveaux orphelins). Renvoie le nombre de niveaux créés (0 ou 3).

    TP-06 — chaque niveau posé est tracé ; ``user`` None = posé tout seul."""
    if company is None:
        return 0
    with transaction.atomic():
        if FollowupLevel.objects.filter(company=company).exists():
            return 0
        for ordre, nom, delai, message in NIVEAUX_RELANCE_DEFAUT:
            niveau = FollowupLevel.objects.create(
                company=company, ordre=ordre, nom=nom,
                delai_jours=delai, message=message)
            _tracer_niveau(niveau, {}, _valeurs_niveau(niveau.pk), user)
    return len(NIVEAUX_RELANCE_DEFAUT)


def _niveau_dict(niveau):
    return {'id': niveau.id, 'ordre': niveau.ordre, 'nom': niveau.nom,
            'delai_jours': niveau.delai_jours}


def apercu_relance(facture, request=None):
    """Fenêtre « Relancer » : QUEL niveau part maintenant + l'aperçu EXACT de
    l'email (contrat ``contract_samples/facture_relance_apercu.json``).

    * niveaux = ceux de la société (créés par défaut s'il n'y en a aucun) ;
    * niveau_suivant = le niveau qui suit le plus haut déjà consigné dans le
      journal (``RelanceLog.niveau`` = ORDRE) — le premier s'il n'y en a
      aucun ; tous partis → le dernier, ``deja_tous_envoyes`` = true ;
    * sujet/message = rendus par ``email_service.composer_relance_email``, la
      MÊME fonction que l'envoi (``send_relance_email``) : aperçu == envoi ;
    * jours_retard = jours depuis l'échéance (0 sans échéance ou non échue).
    """
    from apps.ventes.email_service import composer_relance_email
    from apps.ventes.models import RelanceLog

    ensure_default_followup_levels(facture.company)
    # AFAC46 — LE prochain niveau partagé avec la liste, les relances et le
    # beat (journal effectif, un seul tri).
    from apps.ventes.domain.recouvrement import niveaux_cadence, prochain_niveau
    niveaux = niveaux_cadence(facture.company)
    suivant, deja_tous = prochain_niveau(facture, niveaux)
    # Même valeur que la variable `{jours_retard}` du message (propriété
    # canonique : 0 sans échéance, non échue, ou soldée).
    jours = int(getattr(facture, 'jours_retard', 0) or 0)
    client = getattr(facture, 'client', None)
    email = ((getattr(client, 'email', '') or '').strip()
             if client is not None else '')
    sujet, message = composer_relance_email(
        facture,
        niveau_nom=suivant.nom if suivant is not None else '',
        message=suivant.message if suivant is not None else '',
        request=request, apercu=True)
    return {
        'facture_id': facture.id,
        'facture_reference': facture.reference,
        'montant_du': _s(montant_exigible(facture)),
        'jours_retard': jours,
        'niveaux': [_niveau_dict(n) for n in niveaux],
        'niveau_suivant': (_niveau_dict(suivant)
                           if suivant is not None else None),
        'deja_tous_envoyes': deja_tous,
        'relances_envoyees': RelanceLog.objects.filter(
            facture=facture).count(),
        'email_client': email,
        'peut_envoyer_email': bool(email),
        'sujet': sujet,
        'message': message,
    }


def _scope(qs, user):
    if user.company_id:
        return qs.filter(company=user.company)
    if user.is_superuser:
        return qs
    return qs.none()


def _levels(company):
    return list(FollowupLevel.objects.filter(company=company).order_by('delai_jours'))


def _current_level(jours_retard, levels, montant_du=None):
    """Niveau de relance courant : le plus haut seuil atteint, ou None.

    XFAC6 — quand ``montant_du`` est fourni, le dict porte aussi la pénalité
    de retard calculée pour ce niveau (indicative, taux 0 → 0.00)."""
    current = None
    for lvl in levels:
        if jours_retard >= lvl.delai_jours:
            current = lvl
    if current is None:
        return None
    out = {'ordre': current.ordre, 'nom': current.nom,
           'delai_jours': current.delai_jours,
           'message': current.message or ''}
    if montant_du is not None:
        out['penalite'] = str(current.calcul_penalite(montant_du, jours_retard))
    return out


def _niveau_suivant_ligne(facture, niveaux):
    """AFAC46 — ``niveau_suivant`` d'une ligne d'impayé : LE prochain
    niveau de la cadence (``None`` quand tous sont partis)."""
    from apps.ventes.domain.recouvrement import prochain_niveau
    niveau, deja_tous = prochain_niveau(facture, niveaux)
    if niveau is None or deja_tous:
        return None
    return {'ordre': niveau.ordre, 'nom': niveau.nom,
            'delai_jours': niveau.delai_jours}


class FollowupLevelViewSet(viewsets.ModelViewSet):
    """Configuration des niveaux de relance (Paramètres). Lecture tout rôle,
    écriture admin."""
    parser_classes = [JSONParser]  # ENF11/D2 : aucun envoi de fichier
    # ENF11 — type du paramètre de chemin ``id`` pour le schéma (le vrai
    # queryset, borné société, est celui de ``get_queryset``).
    queryset = FollowupLevel.objects.all()
    serializer_class = FollowupLevelSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [LectureDuModule()]
        return [IsAdminRole()]

    def get_queryset(self):
        # Fondateur 05/10/2026 — les 3 niveaux par défaut existent TOUJOURS :
        # une société qui n'en a aucun les reçoit à la première LISTE.
        if getattr(self, 'action', None) == 'list' \
                and self.request.user.company_id:
            ensure_default_followup_levels(self.request.user.company)
        return _scope(FollowupLevel.objects.all(), self.request.user)

    def perform_create(self, serializer):
        company = self.request.user.company if self.request.user.company_id else None
        with transaction.atomic():
            niveau = serializer.save(company=company)
            _tracer_niveau(niveau, {}, _valeurs_niveau(niveau.pk),
                           self.request.user)

    def perform_update(self, serializer):
        with transaction.atomic():
            avant = _valeurs_niveau(serializer.instance.pk, verrou=True)
            niveau = serializer.save()
            _tracer_niveau(niveau, avant, _valeurs_niveau(niveau.pk),
                           self.request.user)

    def perform_destroy(self, instance):
        with transaction.atomic():
            _tracer_niveau(
                instance, _valeurs_niveau(instance.pk, verrou=True), {},
                self.request.user)
            instance.delete()

    # api-fuzz-full 27/10 (ENF11) : aucun corps ; 201 (niveaux créés) publié
    # — le schéma n'annonçait que 200.
    # Liste en schéma brut : un sérialiseur ``many=True`` ferait publier la
    # pagination et les filtres de la liste sur ce POST.
    @extend_schema(request=None, responses={201: {
        'type': 'array',
        'items': {'$ref': '#/components/schemas/FollowupLevel'}}})
    @action(detail=False, methods=['post'], url_path='seed-defaults')
    def seed_defaults(self, request):
        """Crée les niveaux de relance par défaut (J+7 / J+15 / J+30) quand la
        société n'en a aucun (L768). Idempotent : ne fait rien si des niveaux
        existent déjà. Réservé à l'admin (mêmes permissions que l'écriture).

        05/10/2026 — sème LE jeu canonique ``NIVEAUX_RELANCE_DEFAUT`` (Rappel
        courtois / Relance / Relance ferme, ordre 1-3, celui de la migration
        0010) via ``ensure_default_followup_levels`` ; l'ancien second jeu
        (Rappel / Relance / Mise en demeure, ordre 0-2) est retiré."""
        company = request.user.company if request.user.company_id else None
        if FollowupLevel.objects.filter(company=company).exists():
            return Response(
                {'detail': 'Des niveaux de relance existent déjà.'},
                status=status.HTTP_409_CONFLICT)
        ensure_default_followup_levels(company, user=request.user)
        levels = FollowupLevel.objects.filter(company=company).order_by(
            'delai_jours')
        return Response(
            FollowupLevelSerializer(levels, many=True).data,
            status=status.HTTP_201_CREATED)


class ParametrageRelanceClientViewSet(viewsets.ModelViewSet):
    """ZFAC8 — réglage par client du responsable/mode de relance. Lecture
    tout rôle, écriture responsable/admin (même tier que les autres réglages
    de recouvrement)."""
    parser_classes = [JSONParser]  # ENF11/D2 : aucun envoi de fichier
    queryset = ParametrageRelanceClient.objects.all()  # type de ``id`` (schéma)
    serializer_class = ParametrageRelanceClientSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        return _scope(
            ParametrageRelanceClient.objects.select_related(
                'client', 'responsable'),
            self.request.user)

    def perform_create(self, serializer):
        company = self.request.user.company if self.request.user.company_id else None
        client = serializer.validated_data.get('client')
        if client is not None and client_base_qs(company).filter(
                pk=client.pk).exists() is False:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'client': 'Client introuvable.'})
        serializer.save(company=company)

    def perform_update(self, serializer):
        """AFAC47 (C-AFAC-035) — même borne qu'à la création : un PATCH/PUT ne
        re-pointe jamais le paramétrage sur le client d'une autre société
        (le sérialiseur borne déjà le champ ; défense en profondeur)."""
        company = self.request.user.company if self.request.user.company_id else None
        client = serializer.validated_data.get('client')
        if client is not None and client_base_qs(company).filter(
                pk=client.pk).exists() is False:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'client': 'Client introuvable.'})
        serializer.save()


def _facture_due_rows(user):
    """Factures ouvertes RELANÇABLES de la portée (:func:`factures_dues_qs`
    filtré par :func:`facture_relancable` — AUD131, même prédicat que la vue
    `relancer` et que le beat)."""
    return [f for f in factures_dues_qs(user) if facture_relancable(f)[0]]


def factures_dues_qs(user):
    """Factures ouvertes (dues) de la société, non exclues des relances, dans la
    portée de ``user`` — contestées comprises (copilote vague 2 : « qui me doit
    de l'argent ? » les compte ; la relance, elle, les écarte)."""
    return _factures_ouvertes_qs(user).filter(exclu_relances=False)


def _factures_ouvertes_qs(user):
    """Factures émises, ni payées ni annulées, dans la portée de ``user``.

    AUD158 — LE PRÉFETCH DIT EXACTEMENT CE QUE ``montant_du`` LIT. La propriété
    touche ``lignes``, ``paiements``, ``affectations_paiement``, ``avoirs``,
    ``notes_debit`` et ``retenues_subies`` ; il n'y en avait que trois ici, donc
    les TROIS relations manquantes déclenchaient une requête par facture — et
    ``montant_du`` est réévalué plusieurs fois par ligne. Les deux relations que
    les vues interrogeaient PAR LIGNE (``relances.count()`` et un
    ``promesses_paiement.filter(...)``) sont préchargées ici : un portefeuille
    de 600 factures ouvertes déclenchait plusieurs milliers de requêtes.
    """
    from authentication.scoping import scope_queryset
    from django.db.models import Prefetch
    # APRF11 — les relations de `montant_du` viennent du helper partagé
    # (`facturation.selectors.factures_avec_montant_du`, survivant unique).
    from apps.facturation.selectors import factures_avec_montant_du
    qs = _scope(
        factures_avec_montant_du(
            Facture.objects.select_related('client')).prefetch_related(
            'relances',
            Prefetch(
                'promesses_paiement',
                queryset=PromessePaiement.objects.filter(
                    statut__in=[PromessePaiement.Statut.EN_COURS,
                                PromessePaiement.Statut.ROMPUE],
                ).order_by('-id'),
                to_attr='promesses_actives'),
        ),
        user
    ).exclude(statut__in=STATUTS_NON_RELANCABLES)
    # Portée de visibilité (Feature F) : relances/balance restreintes aux
    # factures créées par soi / l'équipe pour un rôle restreint. 'all' → inchangé.
    return scope_queryset(qs, user, ['created_by'])


@extend_schema(
    parameters=[qstr('mes_relances', desc='1/true : seulement mes relances.')],
    responses=SH.RelancesListResponse)
@api_view(['GET'])
@permission_classes([LectureFactures])
def relances_list(request):
    """Impayés à relancer : factures dues, jours de retard, niveau courant.

    ZFAC8 — ``?mes_relances=1`` restreint aux clients dont le
    ``ParametrageRelanceClient.responsable`` est l'utilisateur courant
    (« mes relances »). Sans ce paramètre : comportement inchangé (toutes
    les factures dues visibles à l'utilisateur)."""
    levels = _levels(request.user.company if request.user.company_id else None)
    # AFAC46 — `niveau_suivant` = LE prochain niveau (même calcul que
    # l'aperçu et le beat), plus une estimation par jours de retard.
    from apps.ventes.domain.recouvrement import niveaux_cadence
    niveaux_seq = niveaux_cadence(
        request.user.company if request.user.company_id else None)
    from apps.ventes.models import ParametrageRelanceClient
    from apps.ventes.selectors import comportement_paiement
    scores_cache = {}
    param_par_client = {
        p.client_id: p for p in ParametrageRelanceClient.objects.filter(
            company_id=request.user.company_id)
    }
    mes_relances = str(request.GET.get('mes_relances') or '').strip() in (
        '1', 'true', 'True')
    rows = []
    pii = getattr(request.user, 'can_view_client_pii', True)
    for f in _facture_due_rows(request.user):
        param = param_par_client.get(f.client_id)
        if mes_relances and (
                param is None or param.responsable_id != request.user.id):
            continue
        # AUD158 — `montant_du` est LU UNE FOIS par ligne (il l'était quatre
        # fois : le filtre `facture_relancable`, `jours_retard`, la colonne
        # montant et le calcul de pénalité — chacune ré-agrégeant les six
        # relations).
        # CIQ214 — le tableau des relances réclame l'EXIGIBLE.
        du = montant_exigible(f)
        jr = f.jours_retard
        echeance = f.echeance_exigible  # AARG53 — celle de ``jr``.
        # XFAC5 — promesse de paiement active/rompue (priorité haute), servie
        # par le `Prefetch` filtré de `_facture_due_rows` (AUD158) : plus de
        # requête par ligne.
        promesses = getattr(f, 'promesses_actives', None)
        promesse = promesses[0] if promesses else None
        # XFAC15 — score comportemental agrégé du client (mis en cache par
        # client sur la durée de la requête : plusieurs factures partagent le
        # même client).
        if f.client_id not in scores_cache:
            scores_cache[f.client_id] = comportement_paiement(f.client)
        score = scores_cache[f.client_id]
        rows.append({
            'id': f.id, 'reference': f.reference,
            'client_id': f.client_id,
            'client_nom': f"{f.client.nom} {f.client.prenom or ''}".strip(),
            # L853 — téléphone client pour valider/désactiver le bouton WhatsApp
            # côté front (aucun envoi ici ; affichage/validation seulement).
            # APFS27 — masqué sans ``client_pii_voir``.
            'client_telephone': (f.client.telephone if f.client_id and pii
                                 else None),
            'date_echeance': echeance.isoformat() if echeance else None,
            'montant_du': _s(du),
            'jours_retard': jr,
            'niveau': _current_level(jr, levels, montant_du=du),
            'niveau_suivant': _niveau_suivant_ligne(f, niveaux_seq),
            'prochaine_relance': (f.prochaine_relance.isoformat()
                                  if f.prochaine_relance else None),
            # AUD158 — `relances` est préchargé : `len()` lit le cache, là où
            # `.count()` repartait en base pour CHAQUE facture.
            'nb_relances': len(f.relances.all()),
            'promesse': ({
                'id': promesse.id, 'statut': promesse.statut,
                'montant_promis': _s(promesse.montant_promis),
                'date_promise': promesse.date_promise.isoformat(),
            } if promesse else None),
            # XFAC15 — badge de comportement de paiement (lettre A–E).
            'score_comportement': score['lettre'],
            # ZFAC8 — mode de relance du client (auto par défaut) + responsable.
            'relance_mode': param.mode if param else 'auto',
            'relance_responsable_id': param.responsable_id if param else None,
        })
    rows.sort(key=lambda r: (
        r['promesse'] is not None and r['promesse']['statut'] == 'rompue',
        r['jours_retard']), reverse=True)
    return Response(rows)


# ── Copilote vague 2 (VAD2) — « qui me doit de l'argent ? » ─────────────────
#: Les quatre tranches d'âge (mêmes bornes que la balance âgée).
TRANCHES_AGE = (('b0_30', 30), ('b31_60', 60), ('b61_90', 90),
                ('b90_plus', None))


def _tranche_age(jours_retard):
    return next(cle for cle, borne in TRANCHES_AGE
                if borne is None or jours_retard <= borne)


def _a_faire_impaye(facture, jours_retard, promesse, aujourdhui):
    """Ensemble FERMÉ : traiter_contestation | attendre_promesse | relancer |
    rien (une facture non échue n'appelle aucun geste)."""
    if getattr(facture, 'contestee_le', None):
        return 'traiter_contestation'
    if (promesse is not None and promesse.statut == PromessePaiement.Statut.EN_COURS
            and promesse.date_promise >= aujourdhui):
        return 'attendre_promesse'
    return 'relancer' if jours_retard > 0 else 'rien'


def _ligne_impaye(facture, du, jours_retard, levels, aujourdhui):
    """Une ligne de ``assistant_impayes.json`` : jamais le téléphone, l'e-mail,
    la note de recouvrement ni le score de crédit."""
    promesses = getattr(facture, 'promesses_actives', None)
    promesse = promesses[0] if promesses else None
    niveau = _current_level(jours_retard, levels)
    return {
        'facture_id': facture.id,
        'reference': facture.reference,
        'client_id': facture.client_id,
        'client_nom': (f"{facture.client.nom} {facture.client.prenom or ''}".strip()
                       if facture.client_id else ''),
        'montant_du': _s(du),
        'jours_retard': jours_retard,
        'niveau': niveau['nom'] if niveau else None,
        'promesse': ({'statut': promesse.statut,
                      'date_promise': promesse.date_promise.isoformat()}
                     if promesse else None),
        'contestee': bool(getattr(facture, 'contestee_le', None)),
        'a_faire': _a_faire_impaye(facture, jours_retard, promesse, aujourdhui),
        'lien': f'/ventes/factures?facture={facture.id}',
    }


def _retenue_par_filtres(facture, q, client_id, responsables, user):
    """Les filtres facultatifs de la lecture : client, « mes relances »,
    texte (référence ou nom du client, sans casse)."""
    if client_id is not None and facture.client_id != client_id:
        return False
    if responsables is not None and responsables.get(facture.client_id) != user.id:
        return False
    if not q:
        return True
    client = facture.client if facture.client_id else None
    texte = ' '.join([facture.reference or '', getattr(client, 'nom', '') or '',
                      getattr(client, 'prenom', '') or '']).lower()
    return q.lower() in texte


def impayes_assistant(user, *, q='', client_id=None, mes_relances=False,
                      limite=10, aujourdhui=None):
    """Ce que doivent les clients de la portée de ``user`` (contrat
    ``ventes/contract_samples/assistant_impayes.json``) : total EXIGIBLE,
    nombre de factures et quatre tranches d'âge sur TOUTES les factures
    retenues (contestées comprises), ``lignes`` = les ``limite`` plus en
    retard d'abord. Mêmes calculs que la liste des relances (exigible, niveau,
    promesse). Lecture pure."""
    from django.utils import timezone
    aujourdhui = aujourdhui or timezone.localdate()
    company = user.company if user.company_id else None
    levels = _levels(company)
    responsables = ({p.client_id: p.responsable_id
                     for p in ParametrageRelanceClient.objects.filter(
                         company_id=user.company_id)}
                    if mes_relances else None)
    retenues, tranches = [], {cle: Decimal('0') for cle, _b in TRANCHES_AGE}
    for f in factures_dues_qs(user):
        du = montant_exigible(f) or Decimal('0')
        if du <= 0 or not _retenue_par_filtres(f, q, client_id, responsables, user):
            continue
        jr = f.jours_retard
        tranches[_tranche_age(jr)] += du
        retenues.append((f, du, jr))
    retenues.sort(key=lambda r: (r[2], r[1]), reverse=True)
    return {
        'total_du': _s(sum((du for _f, du, _j in retenues), Decimal('0'))),
        'nb_factures': len(retenues),
        'tranches': {cle: _s(v) for cle, v in tranches.items()},
        'limite': limite,
        'lignes': [_ligne_impaye(f, du, jr, levels, aujourdhui)
                   for f, du, jr in retenues[:limite]],
    }


@extend_schema(responses=SH.BalanceAgeeResponse)
@api_view(['GET'])
@permission_classes([LectureFactures])
def balance_agee(request):
    """Balance âgée : encours par client, bucketé 0–30/31–60/61–90/90+ jours."""
    from apps.ventes.selectors import comportement_paiement
    by_client = {}
    # AUD158 — le score comportemental est mis en cache PAR CLIENT, comme dans
    # `relances_list`. Passé en argument de `setdefault`, il était évalué pour
    # CHAQUE facture (Python calcule l'argument avant l'appel, même quand
    # l'entrée existe déjà) : sur un portefeuille d'un même client, le coût
    # devenait quadratique.
    scores_cache = {}
    for f in _facture_due_rows(request.user):
        cid = f.client_id
        if cid not in scores_cache:
            scores_cache[cid] = comportement_paiement(f.client)['lettre']
        entry = by_client.setdefault(cid, {
            'client_id': cid,
            'client_nom': f"{f.client.nom} {f.client.prenom or ''}".strip(),
            'b0_30': Decimal('0'), 'b31_60': Decimal('0'),
            'b61_90': Decimal('0'), 'b90_plus': Decimal('0'),
            'total': Decimal('0'),
            # XFAC15 — score comportemental agrégé du client (priorise les
            # clients à risque dans la balance).
            'score_comportement': scores_cache[cid],
        })
        # AUD158 — une seule lecture de `montant_du` par facture.
        due = f.montant_du
        jr = f.jours_retard
        if jr <= 30:
            entry['b0_30'] += due
        elif jr <= 60:
            entry['b31_60'] += due
        elif jr <= 90:
            entry['b61_90'] += due
        else:
            entry['b90_plus'] += due
        entry['total'] += due
    out = []
    for e in by_client.values():
        out.append({k: (_s(v) if isinstance(v, Decimal) else v)
                    for k, v in e.items()})
    out.sort(key=lambda r: Decimal(r['total']), reverse=True)
    return Response(out)


def ecart_balance(user):
    """Ce qui sépare la balance âgée du « reste à payer » de la liste des factures
    (D-VENTES-13) : ``balance = reste + retenues - exclues - contestées``, au centime.
    La balance somme ``montant_du`` des factures relançables ; la liste somme
    ``montant_exigible`` de toutes les factures ouvertes."""
    reste = balance = retenues = exclues = contestees = Decimal('0')
    for f in _factures_ouvertes_qs(user):
        exigible, du = montant_exigible(f) or Decimal('0'), f.montant_du
        reste += exigible
        if f.exclu_relances:
            exclues += exigible
        elif f.contestee_le:
            contestees += exigible
        elif exigible > 0:
            balance += du
            retenues += du - exigible
    return {'reste_a_payer': reste, 'balance_agee': balance, 'retenues': retenues,
            'exclues_relances': exclues, 'contestees': contestees}


@extend_schema(responses=SH.EcartBalanceAgeeResponse)
@api_view(['GET'])
@permission_classes([LectureFactures])
def balance_agee_ecart(request):
    """L'écart entre la balance âgée et le reste à payer, poste par poste."""
    return Response({cle: _s(v) for cle, v in ecart_balance(request.user).items()})


def _releve_data(client, user=None):
    """Relevé de compte : factures (payé/avoir/dû), paiements, avoirs, soldes.

    ERR73 — applique la portée de visibilité (Feature F) : un rôle restreint ne
    voit que les factures créées par soi / son équipe, exactement comme la liste
    des impayés et la balance âgée. L'isolation société tient déjà (le client est
    scopé) ; on ajoute la portée propriétaire. ``user=None`` (chemin interne) →
    aucun filtre de portée, comportement historique préservé.
    """
    qs = Facture.objects.filter(client=client).exclude(
        statut__in=STATUTS_HORS_RELEVE)
    if user is not None:
        from authentication.scoping import scope_queryset
        qs = scope_queryset(qs, user, ['created_by'])
    # APRF11 — toutes les relations lues par `montant_du` (helper partagé),
    # + le détail des paiements imprimé (escomptes / avances ventilées).
    from apps.facturation.selectors import factures_avec_montant_du
    factures = list(
        factures_avec_montant_du(qs).order_by('date_emission'))
    lignes = []
    paiements = []
    avoirs = []
    total_facture = total_paye = total_avoir = total_du = Decimal('0')
    # AFAC31 (C-AFAC-031) — les SIX termes de `decomposition_du` : le relevé
    # se rapproche à la main (facture + ND − payé − RAS − avoirs − abandons
    # = dû) ; il taisait les notes de débit, les RAS et les abandons.
    from apps.facturation.models import decomposition_du
    total_nd = total_ras = total_abandon = Decimal('0')
    for f in factures:
        dec = decomposition_du(f)
        paye = dec['paye']
        avo = dec['avoirs']
        # XFAC25 — une facture déjà soldée (payée) ne compte jamais dans
        # l'encours du relevé, même si son solde brut n'est pas nul (ex.
        # statut forcé sans paiement enregistré) : le statut fait foi, comme
        # pour la liste des impayés/balance âgée (_facture_due_rows).
        du = f.montant_du if f.statut != Facture.Statut.PAYEE else Decimal('0')
        total_facture += f.total_ttc
        total_paye += paye
        total_avoir += avo
        total_du += du
        total_nd += dec['notes_debit']
        total_ras += dec['retenues']
        total_abandon += dec['abandons']
        lignes.append({
            'reference': f.reference,
            'date': f.date_emission.isoformat(),
            'statut': f.get_statut_display(),
            'total_ttc': _s(f.total_ttc),
            'notes_debit': _s(dec['notes_debit']),
            'paye': _s(paye),
            'retenues': _s(dec['retenues']),
            'avoirs': _s(avo),
            'abandons': _s(dec['abandons']),
            'du': _s(du),
        })
        # ── AUD132 (PAY-11) — UN SEUL propriétaire du détail ──────────────
        # Le détail était construit par `for p in f.paiements.all()` SANS aucun
        # filtre : un chèque rejeté restait imprimé au client comme un
        # règlement, tandis que les escomptes et les avances ventilées — qui
        # COMPTENT tous deux dans `montant_paye` — n'étaient jamais listés.
        # Les lignes reprennent maintenant EXACTEMENT les trois termes de
        # `Facture.montant_paye` : paiements non rejetés + escomptes + avances
        # ventilées dont le paiement source n'est pas rejeté. La somme des
        # lignes égale donc `totaux.paye`, sur l'écran interne, le PDF et le
        # portail client (tous trois alimentés par ce même dict).
        for p in f.paiements.all():
            if p.statut in Paiement.STATUTS_NON_COMPTES:
                continue
            date_p = (p.date_paiement.isoformat()
                      if p.date_paiement else None)
            paiements.append({
                'facture': f.reference,
                'date': date_p,
                'mode': p.get_mode_display(),
                'montant': _s(p.montant),
                'type': 'paiement',
                # AARG1 — la sortie d'un trop-perçu se nomme.
                'libelle': (p.note if p.montant < 0 and p.note
                            else p.get_mode_display()),
            })
            escompte = p.escompte_montant or Decimal('0')
            if escompte:
                paiements.append({
                    'facture': f.reference,
                    'date': date_p,
                    'mode': 'Escompte',
                    'montant': _s(escompte),
                    'type': 'escompte',
                    'libelle': 'Escompte de règlement',
                })
        # Avances ventilées SUR cette facture (le paiement source vit ailleurs).
        # APRF11 — préchargé (avec le paiement source) par le helper.
        for a in f.affectations_paiement.all():
            source = a.paiement
            if source.statut in Paiement.STATUTS_NON_COMPTES:
                continue
            paiements.append({
                'facture': f.reference,
                'date': (source.date_paiement.isoformat()
                         if source.date_paiement else None),
                'mode': source.get_mode_display(),
                'montant': _s(a.montant),
                'type': 'avance',
                'libelle': f'Avance ventilée (encaissement #{source.id})',
                'reference_source': str(source.id),
            })
        # Détail des avoirs actifs (date / référence / montant) par facture.
        for a in f.avoirs.all():
            if a.statut == 'annulee':
                continue
            avoirs.append({
                'facture': f.reference,
                'reference': a.reference,
                'date': (a.date_emission.isoformat()
                         if a.date_emission else None),
                'motif': a.motif,
                'total_ttc': _s(a.total_ttc),
            })
    paiements.sort(key=lambda r: r['date'] or '')
    avoirs.sort(key=lambda r: r['date'] or '')
    # AARG1 (D-AARG-1) — avances encore disponibles : `solde` = dû − avances
    # dit le crédit du client ; `du` reste le terme de l'identité AFAC97.
    avances_qs = Paiement.objects.filter(
        client=client, facture__isnull=True,
    ).exclude(statut__in=Paiement.STATUTS_NON_COMPTES).prefetch_related(
        'affectations').order_by('date_paiement', 'id')
    if user is not None:
        from authentication.scoping import scope_queryset
        avances_qs = scope_queryset(avances_qs, user, ['created_by'])
    avances = [
        {'date': p.date_paiement.isoformat() if p.date_paiement else None,
         'reference': p.reference, 'libelle': p.note or 'Avance client',
         'montant': _s(p.montant_disponible)}
        for p in avances_qs if p.montant_disponible > 0]
    total_avances = sum((Decimal(a['montant']) for a in avances), Decimal('0'))
    # ALEC33 — coordonnées masquées pour un rôle sans ``client_pii_voir``.
    pii = user is None or user.can_view_client_pii
    return {
        'client': {'id': client.id,
                   'nom': f"{client.nom} {client.prenom or ''}".strip(),
                   'email': client.email if pii else None,
                   'telephone': client.telephone if pii else None,
                   'adresse': client.adresse if pii else None},
        'lignes': lignes,
        'paiements': paiements,
        'avoirs': avoirs,
        'avances': avances,
        'totaux': {
            'facture': _s(total_facture),
            'notes_debit': _s(total_nd),
            'paye': _s(total_paye),
            'retenues': _s(total_ras),
            'avoirs': _s(total_avoir),
            'abandons': _s(total_abandon),
            'du': _s(total_du),
            'avances': _s(total_avances),
            'solde': _s(total_du - total_avances),
        },
    }


@extend_schema(responses={200: SH.ReleveClientResponse,
                          404: SH.DetailResponse})
@api_view(['GET'])
@permission_classes([LectureFactures])
def client_releve(request, client_id):
    client = _scope(client_base_qs(), request.user).filter(
        pk=client_id).first()
    if client is None:
        return Response({'detail': 'Client introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
    return Response(_releve_data(client, request.user))


@extend_schema(responses={200: SH.ScoreComportementResponse,
                          404: SH.DetailResponse})
@api_view(['GET'])
@permission_classes([LectureFactures])
def client_score_comportement(request, client_id):
    """XFAC15 — badge de comportement de paiement d'un client (fiche client).

    Agrège FG365 (``core.payment_delay``) sur les factures ouvertes du client
    + son retard moyen réel. Client sans historique → score neutre."""
    client = _scope(client_base_qs(), request.user).filter(
        pk=client_id).first()
    if client is None:
        return Response({'detail': 'Client introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
    from apps.ventes.selectors import comportement_paiement
    return Response(comportement_paiement(client))


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          404: SH.DetailResponse,
                          500: SH.DetailResponse})
@api_view(['GET'])
@permission_classes([LectureFactures])
def client_releve_pdf(request, client_id):
    client = _scope(client_base_qs(), request.user).filter(
        pk=client_id).first()
    if client is None:
        return Response({'detail': 'Client introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
    from apps.ventes.utils.pdf import generate_releve_pdf
    try:
        pdf_bytes = generate_releve_pdf(client, _releve_data(client, request.user))
    except Exception as exc:
        logger.warning("recouvrement.client_releve_pdf : erreur ignorée (mode dégradé)", exc_info=True)
        return Response({'detail': f'PDF indisponible : {exc}'},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    resp = HttpResponse(pdf_bytes, content_type='application/pdf')
    # ENF11 nocturne - le nom du client est du texte libre : un caractere de
    # controle (\x03) dans l'en-tete faisait rejeter la reponse par gunicorn
    # (400 text/html). Meme slug ASCII que tous les documents telecharges.
    from apps.ventes.utils.filenames import _slug
    segment = _slug(client.nom)
    resp['Content-Disposition'] = (
        'inline; filename="Releve%s.pdf"' % ('_' + segment if segment else ''))
    return resp


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          400: SH.DetailResponse,
                          404: SH.DetailResponse,
                          409: SH.DetailResponse,
                          500: SH.DetailResponse})
@api_view(['GET'])
@permission_classes([LectureFactures])
def lettre_relance_pdf(request, facture_id):
    # AFAC54 (C-AFAC-048) — portée de `FactureViewSet` (créée par soi /
    # l'équipe) : hors portée = 404, indistinct d'un id inexistant.
    from authentication.scoping import scope_queryset
    facture = scope_queryset(_scope(
        Facture.objects.select_related('client'), request.user),
        request.user, ['created_by']).filter(pk=facture_id).first()
    if facture is None:
        return Response({'detail': 'Facture introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
    # AFAC24 (C-AFAC-019) — même garde que `relancer` : une facture payée,
    # annulée, brouillon ou sans exigible ne reçoit pas de lettre de relance.
    # ENF11 — refus d'ÉTAT de la facture : 409 (la requête est valide).
    ok, motif = facture_relancable(facture)
    if not ok:
        return Response({'detail': motif},
                        status=status.HTTP_409_CONFLICT)
    levels = _levels(facture.company)
    niveau = _current_level(
        facture.jours_retard, levels, montant_du=montant_exigible(facture))
    message = ''
    if niveau:
        lvl = next((x for x in levels if x.ordre == niveau['ordre']), None)
        message = lvl.message if lvl else ''
    from apps.ventes.utils.pdf import generate_lettre_relance_pdf
    try:
        pdf_bytes = generate_lettre_relance_pdf(facture, niveau, message)
    except Exception as exc:
        logger.warning("recouvrement.lettre_relance_pdf : erreur ignorée (mode dégradé)", exc_info=True)
        return Response({'detail': f'PDF indisponible : {exc}'},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    resp = HttpResponse(pdf_bytes, content_type='application/pdf')
    resp['Content-Disposition'] = (
        f'inline; filename="Relance_{facture.reference}.pdf"')
    return resp


# ── XFAC5 — Promesse de paiement (promise-to-pay) ──────────────────────────

#: AUD133 — horizon MAXIMAL d'une promesse de paiement, en jours. Au-delà, la
#: « promesse » n'est plus un engagement client mais un gel de la relance : le
#: serveur écrit `date_promise` dans `facture.exclu_relances_jusquau`, et
#: `relance_reminders` exclut `exclu_relances_jusquau__gte=today` — une date au
#: 31/12/2030 sortait donc la facture du recouvrement pour toujours, sans trace
#: de décision ni validation hiérarchique. Plafond société par défaut : 90 jours.
PROMESSE_HORIZON_JOURS_MAX = 90


class PromessePaiementViewSet(viewsets.ModelViewSet):
    """Promesses de paiement client — suspendent la relance auto jusqu'à
    ``date_promise``. Écriture réservée aux rôles responsable/admin.

    AUD133 — ce docstring était FAUX : ``get_permissions`` renvoyait
    ``[IsAnyRole()]`` dans les DEUX branches, donc `create` — la seule action
    d'écriture exposée (``http_method_names``) — était ouverte à tout compte
    authentifié. La branche d'écriture applique désormais réellement
    ``IsResponsableOrAdmin`` ; la LECTURE reste ouverte à tout rôle.
    """
    parser_classes = [JSONParser]  # ENF11/D2 : aucun envoi de fichier
    queryset = PromessePaiement.objects.all()  # type de ``id`` (schéma)
    serializer_class = PromessePaiementSerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        return _scope(
            PromessePaiement.objects.select_related('facture').all(),
            self.request.user,
        )

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):  # AARG12 — module Ventes
            return [LectureFactures()]
        # AARG7 (D-ASEC-VER-1) — une promesse suspend la relance : geste
        # d'argent, la garde ``encaisser`` (ASEC29) s'ajoute au palier.
        from authentication.permissions import HasPermissionOrLegacy
        PeutEncaisser = HasPermissionOrLegacy('encaisser')
        return [IsResponsableOrAdmin(), PeutEncaisser()]

    def perform_create(self, serializer):
        from rest_framework.exceptions import ValidationError
        company = (self.request.user.company
                   if self.request.user.company_id else None)
        facture = serializer.validated_data.get('facture')
        from authentication.scoping import scope_queryset  # AARG13 — portée
        if facture is not None and company is not None and (
                facture.company_id != company.id
                or not scope_queryset(Facture.objects.filter(pk=facture.pk),
                                      self.request.user, ['created_by']).exists()):
            raise ValidationError({'facture': 'Facture inconnue.'})
        promesse = serializer.save(
            company=company, created_by=self.request.user,
            statut=PromessePaiement.Statut.EN_COURS,
        )
        # Une promesse active SUSPEND les relances automatiques jusqu'à sa
        # date : on pose l'exclusion EXPIRANTE (XFAC5), jamais l'exclusion
        # éternelle. AUD131 — ce commentaire annonçait aussi qu'on « pousse
        # ``prochaine_relance`` après la promesse » : c'était FAUX, seul
        # ``exclu_relances_jusquau`` est écrit (et il suffit : le beat exclut
        # `exclu_relances_jusquau__gte=today`, la cadence reprend d'elle-même
        # à expiration sans que la date de relance soit déplacée).
        facture = promesse.facture
        facture.exclu_relances_jusquau = promesse.date_promise
        facture.save(update_fields=['exclu_relances_jusquau'])
