"""Écritures/orchestration du module « Visites terrain » (``apps.visites``).

VT3 — LE FEU VERT DU BUREAU D'ÉTUDES
------------------------------------
Deux transitions, deux notifications au COMMERCIAL de la visite (primitive
``apps.notifications`` existante — jamais un second système de messages) :
« validée » (feu vert, il peut passer au calepinage) et « à refaire » (une
action lui est demandée, avec le motif). Ces deux transitions ne portent
AUCUN jugement automatisé : c'est un humain qui décide, le code se contente
d'enregistrer sa décision et de la faire savoir.

FRONTIÈRE M3 — cette app n'importe JAMAIS ``apps.crm.models`` et n'écrit
JAMAIS sur ``crm.Lead`` :

* le FEU VERT est publié comme ÉVÉNEMENT ``visite_validee`` (bus
  ``core.events``, M6) ; c'est ``apps.crm.receivers`` qui décide ce qu'il
  inscrit sur la fiche lead. Le ``lead_id`` voyage en entier, le récap est
  pré-calculé par le selector de cette app ;
* le chatter des AUTRES moments (création / terminée / à refaire) passe par
  ``journaliser_visite`` ci-dessous, qui délègue au ``services.py`` du CRM en
  import paresseux — le journal d'un lead appartient au lead.
"""
import re
import unicodedata

import logging

from core import texte_libre
from core.conflit_etat import ConflitEtat

logger = logging.getLogger(__name__)

# ERR-QAH-VISITES-COUVERTURE-ENUM-SANS-AFFORDANCE — mots vides qu'on retire
# d'une saisie libre AVANT de retenter la correspondance (« Bon état » →
# « bon », « État moyen » → « moyen »). Volontairement COURT : ce n'est pas un
# vocabulaire, juste le bruit que « libellé + état » ajoute autour du code.
_MOTS_VIDES_CHOIX = frozenset({'etat', 'de', 'du', 'la', 'le', 'les'})


def _jetons_normalises(texte):
    """Découpe ``texte`` en jetons minuscules SANS accents ni ponctuation.

    Règle fondateur « normaliser plutôt que refuser quand l'intention est
    claire » (08/09/2026) : un technicien qui tape « Tuile », « Bon état » ou
    « Tôle » exprime une intention limpide — le refuser sans lui dire quoi
    taper (avant cette correction, les deux champs étaient des champs texte
    libres SANS liste ni placeholder) est le bug lui-même.
    """
    sans_accents = unicodedata.normalize('NFKD', str(texte))
    sans_accents = ''.join(c for c in sans_accents if not unicodedata.combining(c))
    return [t for t in re.split(r'[^a-z0-9]+', sans_accents.lower()) if t]


def normaliser_choix(brute, choix):
    """Fait correspondre une saisie libre à UN code de ``choix``, ou ``None``.

    Toujours un MATCH EXPLICITE (jamais un « au plus proche ») : jetons
    normalisés strictement égaux à un code connu (« bac acier » ↔
    « bac_acier »), puis la même comparaison après avoir retiré les mots
    vides ``_MOTS_VIDES_CHOIX`` (« bon état » → « bon »). Une valeur qui ne
    matche toujours pas reste refusée — avec le message qui NOMME le champ
    (règle fondateur), jamais une normalisation silencieuse qui devinerait.
    """
    jetons = _jetons_normalises(brute)
    if not jetons:
        return None
    jetons_par_code = {code: _jetons_normalises(code) for code in choix}
    if jetons in jetons_par_code.values():
        for code, cle in jetons_par_code.items():
            if cle == jetons:
                return code
    filtres = [t for t in jetons if t not in _MOTS_VIDES_CHOIX]
    if filtres and filtres != jetons:
        for code, cle in jetons_par_code.items():
            if cle == filtres:
                return code
    return None


def _notifier_commercial_visite(visite, event_type, titre, corps):
    """Notifie le commercial de la visite. Best-effort, jamais bloquant."""
    destinataire = visite.commercial
    if destinataire is None:
        return None
    try:
        from apps.notifications.services import notify

        return notify(
            destinataire, event_type, titre,
            body=texte_libre.sans_montant(corps, destinataire),
            link=f'/visites/{visite.pk}', company=visite.company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("notifier commercial visite : échec ignoré, comportement dégradé", exc_info=True)
        return None


def notifier_assignation(visite, acteur=None):
    """VTA7 — previent l'ASSIGNE qu'une visite l'attend.

    Appele a la creation ET a la reassignation : sans ce message, un commercial
    terrain ne decouvrait sa visite qu'en ouvrant l'app -- alors que sa journee
    vient justement de changer. Le lien pointe l'ecran de la visite dans l'app
    autonome (``/visites/<id>``).

    Trois prudences :

    * on ne notifie PAS l'acteur de sa propre assignation (s'assigner une
      visite ne merite pas une cloche) ;
    * pas de destinataire (visite non assignee) => rien a envoyer ;
    * best-effort -- la visite est deja creee/reassignee quand on arrive ici,
      une notification en echec ne doit pas defaire ce geste.

    La cloche elle-meme est ouverte a TOUT role (``apps.notifications`` la sert
    sous ``IsAnyRole``), donc un « Commercial terrain » -- qui n'a aucun droit
    CRM -- la recoit normalement.
    """
    destinataire = visite.commercial
    if destinataire is None:
        return None
    if acteur is not None and getattr(acteur, 'id', None) == destinataire.id:
        return None
    quand = ('' if visite.date_prevue is None
             else f" du {visite.date_prevue.strftime('%d/%m/%Y')}")
    return _notifier_commercial_visite(
        visite, 'visite_terrain_assignee',
        'Visite technique assignee',
        f'La visite{quand} chez « {visite.lead} » vous est assignee.')


def notifier_valideurs_visite(visite, acteur=None):
    """VISITE-CADENCE — prévient ceux qui peuvent VALIDER qu'une visite attend.

    Jusqu'ici, ``terminer`` ne prévenait personne : le bureau d'études
    découvrait une visite finie en ouvrant sa liste, et une visite pouvait
    dormir des jours entre le retour du technicien et le feu vert — alors que
    le client, lui, attend une réponse.

    Destinataires : les porteurs du code ``visites_valider`` de la SOCIÉTÉ de
    la visite. Ils sont énumérés comme ailleurs dans le dépôt
    (``crm.services.pick_round_robin_owner``) : rôle fin portant le code, OU
    compte SANS rôle fin au palier responsable/admin (le repli historique de
    ``_user_has_or_legacy``). Le fan-out est donc borné au palier responsable —
    jamais « tous les utilisateurs actifs ».

    Ni l'ACTEUR (il vient de terminer la visite, il sait), ni un doublon :
    best-effort intégral — la visite est DÉJÀ terminée quand on arrive ici.
    """
    try:
        from django.contrib.auth import get_user_model
        from django.db.models import Q

        from apps.notifications.services import notify_many

        User = get_user_model()
        destinataires = (
            User.objects
            .filter(company=visite.company, is_active=True)
            .filter(Q(role__permissions__contains=['visites_valider'])
                    | Q(role__isnull=True,
                        role_legacy__in=['admin', 'responsable']))
            .distinct())
        if acteur is not None and getattr(acteur, 'id', None):
            destinataires = destinataires.exclude(pk=acteur.id)
        return notify_many(
            list(destinataires), 'visite_terrain_a_valider',
            'Visite technique à valider',
            body=(f'La visite chez « {visite.lead} » est terminée : elle '
                  "attend le feu vert du bureau d'études."),
            link=f'/visites/{visite.pk}', company=visite.company)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("notifier valideurs visite : échec ignoré, comportement dégradé", exc_info=True)
        return []


def _commercial_nom(visite):
    """Le nom AFFICHABLE de l'assigné, composé ICI (jamais chez l'abonné).

    Le CRM reçoit une CHAÎNE : il n'a aucun utilisateur à aller relire, et la
    règle « aucun prénom codé en dur » reste tenue d'un seul côté. Visite non
    assignée → chaîne vide, et la phrase qui en dépend s'adapte."""
    commercial = visite.commercial
    if commercial is None:
        return ''
    return (commercial.get_full_name() or commercial.username or '')


def rattacher_visites_au_lead(absorbe, survivant):
    """ACVI22 — fusion de leads : les visites suivent le dossier (le gel ALEA11 du
    sérialiseur ne cède qu'ici). Renvoie le nombre de visites rattachées."""
    from .models import VisiteTerrain

    return VisiteTerrain.objects.filter(lead=absorbe).update(lead=survivant)


def emettre_visite_planifiee(visite, user):
    """Publie ``visite_planifiee`` — la date prévue vient d'être posée/changée.

    Best-effort : la visite est DÉJÀ enregistrée quand on arrive ici ; un
    abonné CRM en échec ne doit pas défaire la planification. Sans date prévue,
    rien n'est émis — « planifiée » sans date ne veut rien dire.
    """
    from core.events import visite_planifiee

    from .models import VisiteTerrain

    if visite.date_prevue is None:
        return None
    try:
        visite_planifiee.send(
            sender=VisiteTerrain, visite=visite, lead_id=visite.lead_id,
            user=user, date_prevue=visite.date_prevue,
            commercial_nom=_commercial_nom(visite))
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("emettre visite planifiee : échec ignoré, comportement dégradé", exc_info=True)
        return None
    return visite


def emettre_visite_terminee(visite, user, reprise=False, constat=False):
    """Publie ``visite_terminee`` avec le RETOUR TERRAIN pré-composé.

    ``reprise`` (ACVI61) : « terminer » qui suit un renvoi (``a_refaire``) — le
    lead a déjà reçu son retour, le CRM n'écrit qu'une note.
    ``constat`` (CADV133, R2-14) : « Visite faite » sans relevé — le CRM écrit
    alors LA note du geste (une seule) et prévient le responsable du devis final.

    Le récap de ``visite_validee`` ne porte que des MESURES : les remarques
    libres du technicien (« le tableau est saturé », « accès par le garage »)
    n'atteignaient donc jamais l'historique du lead. Elles voyagent ici, dans
    ``retour``, composées par le selector de cette app — source unique.

    ``qualification`` voyage À CÔTÉ du retour, pas dedans : ce n'est pas du
    texte de terrain mais une LECTURE COMMERCIALE à vocabulaire fermé, que le
    CRM rend en une phrase. ``None`` quand le terrain n'a rien saisi — jamais
    un dict de défauts qui ferait croire à une qualification faite.

    Best-effort : la visite est DÉJÀ terminée ; un abonné en échec ne doit
    jamais faire échouer le geste du terrain.
    """
    from core.events import visite_terminee

    from . import selectors
    from .models import VisiteTerrain

    try:
        visite_terminee.send(
            sender=VisiteTerrain, visite=visite, lead_id=visite.lead_id,
            user=user, retour=selectors.retour_visite(visite),
            qualification=visite.qualification, reprise=reprise,
            constat=constat)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("emettre visite terminee : échec ignoré, comportement dégradé", exc_info=True)
        return None
    return visite


def enregistrer_qualification(visite, valeurs, user=None, ignores=None):
    """VISITE-CADENCE — POSE la qualification de fin de visite.

    Renvoie ``(visite, erreurs)`` — même forme que ``enregistrer_mesures`` :
    ``erreurs`` est le dict ``{champ: [message FR]}`` servi tel quel en 400, et
    chaque message NOMME son champ. Le vocabulaire et la validation vivent dans
    ``visites.qualification`` (source unique) : cette fonction ne fait
    qu'ÉCRIRE le résultat.

    Last-write-wins, comme la saisie de mesures : la qualification POSE des
    valeurs, jamais un incrément — rejouer deux fois la même saisie donne
    exactement le même état. Un texte réservé pour ``user`` reste
    (``textes_reserves``) ; ``ignores`` recueille ce qui n'est pas écrit.
    """
    from . import qualification as vocabulaire, textes_reserves

    propre, erreurs = vocabulaire.valider(textes_reserves.proteger_qualification(
        visite, valeurs, user, ignores))
    if erreurs:
        return None, erreurs
    visite.qualification = propre
    visite.save(update_fields=['qualification'])
    marquer_en_cours(visite)
    return visite, {}


# ── AVIS32 (K12) — gestes de fin de visite : UNE copie, en ligne et hors ligne ─
#
# Les actions de la route (``demarrer-route``, ``arriver``, ``terminer``, le
# PATCH du retour terrain) et le rejeu de la file hors ligne
# (``apps.offlinesync`` : ``visite.jalon`` / ``qualification`` /
# ``retour_terrain`` / ``terminer``) appellent les MÊMES fonctions : un
# horodatage, une garde de complétude, un seul jeu d'effets.

#: Bornes publiées des coordonnées GPS (degrés).
LIMITE_LAT, LIMITE_LNG = 90, 180


def coordonnee_gps(brute, limite):
    """(Decimal|None, message|None) — une coordonnée GPS optionnelle, dans
    ±``limite`` (le schéma publie ces bornes) et arrondie à la colonne."""
    from decimal import Decimal, InvalidOperation

    if brute in (None, ''):
        return None, None
    try:
        valeur = Decimal(str(brute))
    except (InvalidOperation, ValueError, TypeError):
        return None, 'Coordonnée GPS invalide.'
    if not valeur.is_finite() or abs(valeur) > limite:
        return None, 'Coordonnée GPS hors amplitude.'
    return valeur.quantize(Decimal('0.000001')), None


def precision_gps(brute):
    """AVIS7 — (int|None, message|None) : précision GPS facultative, en mètres
    entiers positifs (arrondie)."""
    from decimal import Decimal, InvalidOperation

    if brute in (None, ''):
        return None, None
    if isinstance(brute, bool):
        return None, 'Précision GPS invalide (mètres attendus).'
    try:
        valeur = Decimal(str(brute))
    except (InvalidOperation, ValueError, TypeError):
        return None, 'Précision GPS invalide (mètres attendus).'
    if not valeur.is_finite() or valeur < 0 or valeur > 100000:
        return None, 'Précision GPS hors amplitude (0 à 100 000 m).'
    return int(valeur.to_integral_value()), None


def pointer_depart(visite):
    """Pointe le DÉPART vers le site : horodatage SERVEUR, idempotent (un
    second pointage ne repousse jamais le jalon)."""
    from django.utils import timezone

    if visite.en_route_le is None:
        visite.en_route_le = timezone.now()
        visite.save(update_fields=['en_route_le'])
    return visite


def pointer_arrivee(visite, lat=None, lng=None, precision=None):
    """Pointe l'ARRIVÉE (horodatage serveur, idempotent) ; la position
    (déjà validée par ``coordonnee_gps``/``precision_gps``) n'est posée
    qu'une fois (AVIS7). La visite passe « en cours »."""
    from django.utils import timezone

    champs = []
    if visite.arrivee_le is None:
        visite.arrivee_le = timezone.now()
        champs.append('arrivee_le')
    if lat is not None and lng is not None and visite.arrivee_lat is None:
        visite.arrivee_lat, visite.arrivee_lng = lat, lng
        visite.arrivee_precision_m = precision
        champs += ['arrivee_lat', 'arrivee_lng', 'arrivee_precision_m']
    if champs:
        visite.save(update_fields=champs)
    marquer_en_cours(visite)
    return visite


def poser_retour_terrain(visite, texte):
    """POSE le texte « Retour terrain » (last-write-wins).

    AVIS39 — ``updated_at`` n'est PAS rafraîchi : c'est la version des
    MESURES (garde de conflit AANA40/42). Un retour terrain mis en file hors
    ligne avant la première op ``visite.mesures`` (qui porte
    ``base_updated_at``) la faisait partir en faux conflit."""
    visite.retour_terrain = texte
    visite.save(update_fields=['retour_terrain'])
    return visite


def message_terminer_incomplet(manquants):
    return ('La visite ne peut pas être terminée : '
            f'{len(manquants)} élément(s) manquent encore.')


def terminer_visite(visite, user):
    """« Terminer » (garde de complétude SERVEUR). Renvoie
    ``(visite, manquants)`` : ``manquants`` non vide = rien n'est écrit.

    IDEMPOTENT (revue Fable 15/09) : une visite DÉJÀ terminée est rendue telle
    quelle, sans rien ré-émettre (note chatter, notifications, débrief).

    AVIS42 (YDATA16) — le statut est RELU sous verrou (``select_for_update``
    dans ``transaction.atomic()``) : deux « Terminer » concurrents (double
    clic, rejeu hors ligne + route en ligne) n'émettent qu'une fois, et une
    visite validée ou annulée entre-temps n'est jamais ramenée à « terminée ».
    La visite RENDUE est la relecture : les appelants la lisent."""
    from django.db import transaction
    from django.utils import timezone

    from . import selectors
    from .models import VisiteTerrain

    deja_faits = (VisiteTerrain.Statut.TERMINEE, VisiteTerrain.Statut.VALIDEE,
                  VisiteTerrain.Statut.ANNULEE)
    with transaction.atomic():
        visite = (VisiteTerrain.objects.select_for_update()
                  .get(pk=visite.pk))
        if visite.statut in deja_faits:
            return visite, []
        manquants = selectors.visite_terrain_manquants(visite)
        if manquants:
            return None, manquants
        # ACVI61 — après un renvoi le lead a déjà eu son retour : le bureau
        # d'études est re-prévenu, le lead reçoit UNE note et rien d'autre.
        reprise = visite.statut == VisiteTerrain.Statut.A_REFAIRE
        visite.statut = VisiteTerrain.Statut.TERMINEE
        visite.date_realisee = timezone.now()
        visite.save(update_fields=['statut', 'date_realisee'])
        # AVIS5 (D-VIS-2) — rendez-vous d'agenda EFFECTUÉ, lead « visite
        # effectuée ».
        synchroniser_rdv(visite, user)
    # VISITE-CADENCE — la note fixe horodate le geste ; l'ÉVÉNEMENT emporte le
    # RETOUR TERRAIN (et déclenche le rappel « sous 24-48 h » au responsable).
    if not reprise:
        journaliser_visite(visite, user, 'terminee')
    emettre_visite_terminee(visite, user, reprise=reprise)
    # …et le bureau d'études apprend qu'une visite attend son feu vert.
    notifier_valideurs_visite(visite, acteur=user)
    return visite, []


#: CADV133 — au-delà, la visite est un RATTRAPAGE : une note, aucun débrief.
JOURS_CONSTAT_AVEC_DEBRIEF = 3


def terminer_a_blanc(visite, user):
    """A3-08 — termine la visite d'une fiche d'EXEMPLE : le geste est fait,
    rien ne part (ni historique, ni agenda, ni bureau d'études, ni relance).

    Le relevé complet n'est pas exigé — aucune photo n'entre sur une fiche
    d'exemple. Idempotent, sous le même verrou que :func:`terminer_visite`."""
    from django.db import transaction
    from django.utils import timezone

    from apps.crm.services import noter_visite_exemple_faite
    from core.events import visite_exemple_terminee

    from .models import VisiteTerrain

    S = VisiteTerrain.Statut
    if not visite.lead.exemple:
        raise ValueError("terminer_a_blanc : réservé à la fiche d'exemple.")
    with transaction.atomic():
        visite = VisiteTerrain.objects.select_for_update().get(pk=visite.pk)
        if visite.statut in (S.TERMINEE, S.VALIDEE, S.ANNULEE):
            return visite
        visite.statut = S.TERMINEE
        visite.date_realisee = timezone.now()
        visite.save(update_fields=['statut', 'date_realisee'])
        noter_visite_exemple_faite(visite.lead)
    visite_exemple_terminee.send(
        sender=VisiteTerrain, visite=visite, user=user)
    return visite


def constater_visite_faite(visite, user):
    """CADV133 — « Visite faite » en un geste, SANS relevé. ``(visite, refus)``.

    Contourne la garde de complétude de :func:`terminer_visite` (``valider``
    refuse toujours une visite incomplète : le feu vert n'est pas faussé).
    Brouillon / en cours daté d'aujourd'hui ou avant seulement ; même verrou et
    même idempotence que ``terminer_visite``. Datée de moins de trois jours :
    retour publié normalement (débrief pour demain) ; plus ancienne :
    ``reprise=True`` (une note, aucun débrief). Les valideurs ne sont PAS
    prévenus : il n'y a rien à valider."""
    from django.db import transaction
    from django.utils import timezone

    from .models import VisiteTerrain

    S = VisiteTerrain.Statut
    with transaction.atomic():
        visite = VisiteTerrain.objects.select_for_update().get(pk=visite.pk)
        if visite.statut in (S.TERMINEE, S.VALIDEE, S.ANNULEE):
            return visite, None
        if visite.statut not in (S.BROUILLON, S.EN_COURS):
            return None, ("Cette visite a été renvoyée par le bureau d'études : "
                          'complétez le relevé demandé, puis terminez-la.')
        jour = timezone.localdate()
        if visite.date_prevue is None:
            return None, ("Cette visite n'a pas de date prévue : planifiez-la "
                          'avant de la dire faite.')
        if visite.date_prevue > jour:
            return None, (f'Cette visite est prévue le {visite.date_prevue:%d/%m/%Y} : '
                          'elle ne peut pas être dite faite avant cette date.')
        reprise = (jour - visite.date_prevue).days >= JOURS_CONSTAT_AVEC_DEBRIEF
        visite.statut = S.TERMINEE
        visite.date_realisee = timezone.now()
        visite.save(update_fields=['statut', 'date_realisee'])
        synchroniser_rdv(visite, user)
    # R2-14 — UNE note au journal du lead : celle que le CRM écrit à la
    # réception de l'événement (``constat``), jamais une seconde ici.
    emettre_visite_terminee(visite, user, reprise='constat' if reprise else False,
                            constat=True)
    return visite, None


#: Gestes réservés à l'ASSIGNÉ (comme en ligne : ``_refus_si_pas_l_assigne``).
GESTES_ASSIGNE_SEUL = ('demarrer_route', 'arriver', 'qualification')
GESTES_HORS_LIGNE = GESTES_ASSIGNE_SEUL + ('retour_terrain', 'terminer')


def appliquer_geste_hors_ligne(company, user, visite_id, geste, donnees=None):
    """Rejeu HORS LIGNE d'un geste de fin de visite — ``(resultat, motif)``.

    La porte que ``apps.offlinesync`` appelle (jamais les modèles de cette
    app). Refait, dans l'ordre, les gardes de la route en ligne — une file
    hors ligne n'est jamais un raccourci de permission :

    1. la SOCIÉTÉ et la PORTÉE (``selectors.visites_visibles``, celle du
       viewset) : hors portée = indiscernable d'un id inconnu ;
    2. ``visites_modifier`` (le code des quatre actions en ligne) ;
    3. le gel VT3 (validée / annulée) ;
    4. l'ASSIGNÉ seul pour les jalons et la qualification ;
    5. ALEA7 : qualification et retour terrain d'une visite terminée refusés.

    ``motif`` : message FR prêt à afficher, ``None`` en cas de succès. Les
    gestes sont idempotents (jalons non repoussés, Terminer déjà fait rendu
    tel quel, qualification et texte POSÉS)."""
    from core.permissions import _user_has_or_legacy

    from . import selectors
    from .models import VisiteTerrain

    donnees, ignores = donnees if isinstance(donnees, dict) else {}, []
    if geste not in GESTES_HORS_LIGNE:
        return None, f'Geste de visite inconnu : {geste}.'
    if isinstance(visite_id, bool) or not str(visite_id or '').isdigit():
        return None, 'Visite inconnue.'
    visite = selectors.visites_visibles(
        user, base=VisiteTerrain.objects.filter(company=company)).filter(
        pk=int(visite_id)).first()
    if visite is None:
        return None, 'Visite inconnue.'
    if not _user_has_or_legacy(user, 'visites_modifier'):
        return None, 'Droit manquant (visites_modifier) : geste non enregistré.'
    if not visite.modifiable:
        return None, visite.raison_lecture_seule
    if (geste in GESTES_ASSIGNE_SEUL
            and visite.commercial_id != getattr(user, 'id', None)):
        return None, ('Seul le commercial assigné à cette visite peut '
                      'pointer sa progression sur le terrain.')

    if geste == 'demarrer_route':
        pointer_depart(visite)
    elif geste == 'arriver':
        gps = donnees.get('gps') if isinstance(donnees.get('gps'), dict) else {}
        lat, message = coordonnee_gps(gps.get('lat'), LIMITE_LAT)
        lng, message_lng = coordonnee_gps(gps.get('lng'), LIMITE_LNG)
        precision, message_precision = precision_gps(gps.get('precision_m'))
        message = message or message_lng or message_precision
        if message:
            return None, message
        pointer_arrivee(visite, lat, lng, precision)
    elif geste == 'qualification':
        if refus_transition(visite, 'qualification') is not None:
            return None, _MESSAGE_TERMINEE
        visite, erreurs = enregistrer_qualification(
            visite, donnees.get('qualification'), user, ignores)
        if erreurs:
            return None, ' '.join(
                ' '.join(m) if isinstance(m, (list, tuple)) else str(m)
                for m in erreurs.values())
    elif geste == 'retour_terrain':
        texte = donnees.get('retour_terrain')
        texte = '' if texte is None else texte
        if not isinstance(texte, str):
            return None, 'Le retour terrain doit être un texte.'
        from .textes_reserves import retour_a_ecrire
        texte = retour_a_ecrire(visite, texte, user)
        if texte is None:
            ignores.append({'champ': 'retour_terrain',
                            'motif': texte_libre.MOTIF_RESERVE})
        elif (texte != (visite.retour_terrain or '')
                and refus_transition(visite, 'notes') is not None):
            return None, _MESSAGE_TERMINEE
        else:
            poser_retour_terrain(visite, texte)
    else:  # terminer
        visite, manquants = terminer_visite(visite, user)
        if manquants:
            return None, message_terminer_incomplet(manquants)
    resultat = {'visite': visite.id, 'geste': geste, 'statut': visite.statut}
    return dict(resultat, champs_ignores=ignores) if ignores else resultat, None


def visite_en_attente(lead):
    """SUIVI E5 — LE rendez-vous encore EN ATTENTE du lead : une visite au
    statut BROUILLON, jamais commencée (ni départ ni arrivée pointés), avec
    une date prévue — la plus récente. ``None`` s'il n'y en a aucune.

    La société est celle du LEAD (jamais d'un corps de requête)."""
    from .models import VisiteTerrain

    return (VisiteTerrain.objects
            .filter(company_id=lead.company_id, lead=lead,
                    statut=VisiteTerrain.Statut.BROUILLON,
                    en_route_le__isnull=True, arrivee_le__isnull=True,
                    date_prevue__isnull=False)
            .order_by('-date_prevue', '-id').first())


def est_rendez_vous_en_attente(visite):
    """Jumeau PYTHON de ``visite_en_attente`` pour une visite déjà chargée : un
    rendez-vous EN ATTENTE est un BROUILLON avec une date prévue, jamais
    commencé (ni départ ni arrivée pointés) — les mêmes critères que
    ``annuler_rendez_vous``. Seul celui-là s'annule par le geste de
    l'assistant (une visite commencée, terminée ou validée a eu lieu)."""
    from .models import VisiteTerrain

    return (visite.statut == VisiteTerrain.Statut.BROUILLON
            and visite.en_route_le is None and visite.arrivee_le is None
            and visite.date_prevue is not None)


def gabarit_pour_lead(lead):
    """AGR412 (D-AGR-4) — le gabarit d'une visite d'après le TYPE du lead que
    le CRM passe (l'objet lead lui-même : aucun import de ``apps.crm``) :
    ``point_eau`` pour un lead agricole, ``ci`` (CIQ600, D-CIQ-5) pour un lead
    commercial ou industriel, ``toiture`` sinon."""
    from .models import VisiteTerrain

    type_lead = getattr(lead, 'type_installation', None) or ''
    if type_lead == 'agricole':
        return VisiteTerrain.Gabarit.POINT_EAU
    if type_lead in ('commercial', 'industriel'):
        return VisiteTerrain.Gabarit.CI
    return VisiteTerrain.Gabarit.TOITURE


def recaler_gabarit(visite):
    """AGR412 — recale le gabarit sur le type ACTUEL du lead tant que la
    visite est BROUILLON (rien n'a encore été saisi sur le terrain) ; jamais
    après. Mute ``visite`` sans l'enregistrer ; renvoie True si changé."""
    from .models import VisiteTerrain

    if visite.statut != VisiteTerrain.Statut.BROUILLON:
        return False
    cible = gabarit_pour_lead(visite.lead)
    if visite.gabarit == cible:
        return False
    visite.gabarit = cible
    return True


def _deplacer_visite(visite, user, date_prevue, commercial, notes,
                     heure_debut=None, duree_minutes=None, *, noter_jour=True):
    """SUIVI E5 — DÉPLACE le rendez-vous existant (jamais une seconde
    visite) : nouvelle date, nouvel assigné s'il est fourni, notes
    complétées (une ligne dit d'où la visite a été déplacée). L'assigné est
    prévenu quand l'assigné OU la date change (primitive VTA7 existante), et
    ``visite_planifiee`` est publié : le CRM recale confirmation et débrief."""
    ancienne_date = visite.date_prevue
    champs = []
    if recaler_gabarit(visite):
        champs.append('gabarit')
    if ancienne_date != date_prevue:
        visite.date_prevue = date_prevue
        champs.append('date_prevue')
    if commercial is not None and visite.commercial_id != commercial.pk:
        visite.commercial = commercial
        champs.append('commercial')
    # AVIS1 — le déplacement CONSERVE heure et durée ; un créneau fourni les remplace.
    if heure_debut is not None and visite.heure_debut != heure_debut:
        visite.heure_debut = heure_debut
        champs.append('heure_debut')
    if duree_minutes is not None and visite.duree_minutes != duree_minutes:
        visite.duree_minutes = duree_minutes
        champs.append('duree_minutes')
    lignes = []
    if 'date_prevue' in champs and ancienne_date is not None:
        lignes.append(f'Rendez-vous du {ancienne_date:%d/%m/%Y} déplacé au '
                      f'{date_prevue:%d/%m/%Y}.')
    if (notes or '').strip():
        lignes.append(notes.strip())
    if lignes:
        existantes = (visite.notes or '').strip()
        visite.notes = '\n'.join(([existantes] if existantes else []) + lignes)
        champs.append('notes')
    if champs:
        visite.save(update_fields=champs)
    if 'commercial' in champs or 'date_prevue' in champs:
        notifier_assignation(visite, acteur=user)
    synchroniser_rdv(visite, user, ancienne_date=ancienne_date,  # AVIS5
                     noter_jour=noter_jour)
    emettre_visite_planifiee(visite, user)
    return visite


def synchroniser_rdv(visite, user, *, ancienne_date=None, noter_jour=True):
    """AVIS5 (D-VIS-2) — LA porte par laquelle la visite, seule source du
    rendez-vous, fait écrire ce qui en découle côté CRM (``Appointment`` lié,
    ``Lead.visite_prevue_le`` / ``visite_effectuee``) : la fonction fine
    ``apps.crm.services.deriver_rdv_de_visite`` (frontière M3, import
    paresseux). Appelée après planifier, déplacer, annuler, terminer, et après
    un PATCH du créneau. ``ancienne_date`` : le jour d'avant un déplacement ou
    une annulation (le rendez-vous à retrouver). Best-effort, comme tout retour
    vers le CRM : le geste sur la visite est déjà acté.

    AVIS40 — l'échec est rendu à un POINT DE SAUVEGARDE : les appelants sont
    en transaction (PATCH du lead, rejeu hors ligne) ; une erreur SQL avalée
    sans lui laissait la transaction cassée (500 plus loin). Un appelant qui
    ne peut pas se contenter du best-effort le vérifie lui-même
    (``apps.crm.visites_rdv.rediriger_date_visite``)."""
    from django.db import transaction

    try:
        from apps.crm.services import deriver_rdv_de_visite

        with transaction.atomic():
            resultat = deriver_rdv_de_visite(
                visite, user, ancienne_date=ancienne_date,
                noter_jour=noter_jour)
        visite._rdv_non_derive = False
        return resultat
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning('AVIS5 : rendez-vous non dérivé (visite #%s)',
                       visite.pk, exc_info=True)
        # AVIS40 — l'échec reste lisible par l'appelant qui ne se contente
        # pas du best-effort (``rediriger_date_visite``) : la date du lead
        # peut arriver par un autre chemin (événement ``visite_planifiee``).
        visite._rdv_non_derive = True
        return None


def annuler_rendez_vous(lead, user, motif=''):
    """SUIVI E4 (30/09/2026) — le client ne veut plus de la visite (ou le
    dossier s'arrête) : ses rendez-vous EN ATTENTE sont ANNULÉS.

    C'est la porte que le CRM appelle (frontière M3 : il n'importe jamais
    ``apps.visites.models``). Sont visées les visites du lead au statut
    BROUILLON, jamais commencées (ni départ ni arrivée pointés), à date prévue
    non passée. Pour chacune : statut ANNULÉE (ACVI66, gelé : plus terminable),
    ``date_prevue`` vidée, UNE ligne ajoutée aux
    notes (« Rendez-vous du JJ/MM/AAAA annulé à la demande du client. » — ou,
    avec un ``motif``, « Rendez-vous du JJ/MM/AAAA annulé — <motif>. »), et
    l'assigné prévenu par la primitive de notification EXISTANTE (clé
    ``visite_terrain_assignee`` : c'est le canal de SA journée ; aucun nouveau
    type d'événement — le registre est fermé). AUCUNE suppression de ligne —
    la visite reste consultable.

    Renvoie le nombre de rendez-vous annulés."""
    from core.dates import aujourd_hui_local

    from .models import VisiteTerrain

    visites = list(VisiteTerrain.objects.filter(
        company_id=lead.company_id, lead=lead,
        statut=VisiteTerrain.Statut.BROUILLON,
        en_route_le__isnull=True, arrivee_le__isnull=True,
        date_prevue__gte=aujourd_hui_local()))
    for visite in visites:
        _poser_annulation(visite, user, visite.date_prevue, motif)
    return len(visites)


def _poser_annulation(visite, user, date_prevue, motif=''):
    """L'annulation d'UNE visite : statut, date vidée, ligne de notes,
    assigné prévenu — partagée par ``annuler_rendez_vous`` et ``annuler_visite``.
    """
    from .models import VisiteTerrain

    jour = f'{date_prevue:%d/%m/%Y}'
    precision = (motif or '').strip().rstrip('.')
    raison = (f'— {precision}.' if precision
              else 'à la demande du client.')
    ligne = f'Rendez-vous du {jour} annulé {raison}'
    existantes = (visite.notes or '').strip()
    visite.notes = f'{existantes}\n{ligne}' if existantes else ligne
    visite.date_prevue = None
    visite.statut = VisiteTerrain.Statut.ANNULEE
    visite.save(update_fields=['date_prevue', 'notes', 'statut'])
    # AMSG16 — le rendez-vous d'agenda de cette visite est annulé avec elle
    # (AVIS5 : par LA porte de dérivation).
    synchroniser_rdv(visite, user, ancienne_date=date_prevue)
    if visite.commercial_id is not None and (
            user is None
            or visite.commercial_id != getattr(user, 'id', None)):
        _notifier_commercial_visite(
            visite, 'visite_terrain_assignee',
            'Visite technique annulée',
            f'Le rendez-vous du {jour} chez « {visite.lead} » est '
            f'annulé {raison}')


def annuler_visite(visite, user, *, jour=None, motif=''):
    """ACVI60 — LA porte d'annulation d'UNE visite (``PATCH date_prevue: null``,
    ``DELETE``) : la visite passe ANNULÉE et le LEAD est compensé (date sur la
    fiche, touches de visite). ``jour`` : la date d'avant quand le PATCH l'a
    déjà vidée. Compensation best-effort, comme tout retour vers le CRM : le
    geste sur la visite est acté."""
    jour = jour or visite.date_prevue
    _poser_annulation(visite, user, jour, motif)
    try:
        from apps.crm.cadence_visite import compenser_visite_retiree

        compenser_visite_retiree(visite.lead, user, jour)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning('ACVI60 : lead non compensé (visite #%s)', visite.pk,
                       exc_info=True)
    return visite


def erreur_commercial(commercial, company_id):
    """ACVI71 — LA garde du commercial d'une visite, lue par la création
    (``planifier_visite``) et l'édition (sérialiseur) : message FR s'il n'est
    pas de la société ou si son compte est désactivé, ``None`` sinon."""
    if (getattr(commercial, 'company_id', None) != company_id
            or not getattr(commercial, 'is_active', False)):
        return ('Ce commercial n’appartient pas à votre société (ou son '
                'compte est désactivé).')
    return None


MESSAGE_DATE_PASSEE = (
    'La visite ne peut pas être planifiée dans le passé : choisir '
    "aujourd'hui ou une date à venir.")
MESSAGE_DATE_VISITE_REALISEE = (
    'Visite déjà réalisée : sa date prévue ne se modifie plus (seule une '
    'visite en brouillon se replanifie).')


def erreur_date_passee(date_prevue):
    """ALEA10 — LE validateur de date prévue, partagé par
    ``planifier_visite`` et par le sérialiseur (édition) : message FR si la
    date est dans le PASSÉ (la date du jour reste acceptée — on planifie
    souvent pour l'après-midi), ``None`` sinon. Horloge serveur, fuseau du
    projet."""
    from django.utils import timezone

    if date_prevue is not None and date_prevue < timezone.localdate():
        return MESSAGE_DATE_PASSEE
    return None


def erreur_modification_date_prevue(visite, date_prevue):
    """ALEA10 — message FR si ``date_prevue`` ne peut pas REMPLACER la date
    de ``visite`` : seule une visite BROUILLON se replanifie (une visite
    commencée, terminée ou renvoyée a eu lieu — rouvrir sa date réémettrait
    ``visite_planifiee`` et annulerait « Préparer et envoyer le devis »), et
    jamais vers une date passée. ``None`` si permis (ou date inchangée)."""
    from .models import VisiteTerrain

    if date_prevue == visite.date_prevue:
        return None
    if visite.statut != VisiteTerrain.Statut.BROUILLON:
        return MESSAGE_DATE_VISITE_REALISEE
    return erreur_date_passee(date_prevue)


#: AVIS1 (D-VIS-1) — durée par défaut d'une visite, en minutes, par gabarit :
#: l'UNIQUE copie (l'agrégat, le calendrier et l'écran la lisent d'ici).
DUREE_PAR_DEFAUT_MIN = {'toiture': 60, 'point_eau': 90, 'ci': 120}
#: Bornes de la durée saisie (minutes) : au moins 1, au plus une journée de 10 h.
DUREE_MIN, DUREE_MAX = 1, 600


def erreur_duree(duree_minutes):
    """AVIS1 — message FR si la durée saisie est hors bornes, sinon ``None``."""
    if duree_minutes is not None and not DUREE_MIN <= duree_minutes <= DUREE_MAX:
        return (f'Durée de visite : entre {DUREE_MIN} et {DUREE_MAX} '
                'minutes.')
    return None


def bornes_creneau(visite):
    """AVIS6 — ``(debut, fin)`` du créneau de ``visite`` (datetimes à l'heure
    de Casablanca), ou ``None`` pour une visite sans date ou sans heure. Une
    durée absente vaut celle du gabarit (``DUREE_PAR_DEFAUT_MIN``)."""
    import datetime
    import zoneinfo

    if visite.date_prevue is None or visite.heure_debut is None:
        return None
    debut = datetime.datetime.combine(
        visite.date_prevue, visite.heure_debut,
        tzinfo=zoneinfo.ZoneInfo('Africa/Casablanca'))
    duree = (visite.duree_minutes
             or DUREE_PAR_DEFAUT_MIN.get(visite.gabarit) or 60)
    return debut, debut + datetime.timedelta(minutes=duree)


def conflits_creneau(visite):
    """AVIS6 — les visites du MÊME technicien (même société, même jour, non
    annulées, avec une heure) dont le créneau chevauche celui de ``visite`` :
    ``[{id, debut, fin, lead_nom}]`` (ISO, Casablanca), bornes exclusives (une
    visite qui commence à la fin d'une autre ne la chevauche pas). Un
    AVERTISSEMENT servi à la planification, jamais un refus. Vide pour une
    visite sans heure ou sans technicien."""
    from .models import VisiteTerrain

    bornes = bornes_creneau(visite)
    if bornes is None or visite.commercial_id is None:
        return []
    debut, fin = bornes
    autres = (VisiteTerrain.objects
              .filter(company_id=visite.company_id,
                      commercial_id=visite.commercial_id,
                      date_prevue=visite.date_prevue,
                      heure_debut__isnull=False)
              .exclude(pk=visite.pk)
              .exclude(statut=VisiteTerrain.Statut.ANNULEE)
              .select_related('lead').order_by('heure_debut', 'id'))
    conflits = []
    for autre in autres:
        a_debut, a_fin = bornes_creneau(autre)
        if a_debut < fin and debut < a_fin:
            lead = autre.lead
            conflits.append({
                'id': autre.pk,
                'debut': a_debut.isoformat(),
                'fin': a_fin.isoformat(),
                'lead_nom': ' '.join(filter(None, [
                    (getattr(lead, 'prenom', '') or '').strip(),
                    (getattr(lead, 'nom', '') or '').strip()])),
            })
    return conflits


class VisiteExistante(ConflitEtat):
    """D-CHL5-74 — 409 : une visite à venir est déjà posée sur ce lead, elle
    n'est remplacée qu'après une confirmation explicite. Le corps est posé TEL
    QUEL : DRF changerait l'identifiant et les valeurs absentes en texte."""

    def __init__(self, visite):
        heure, qui = visite.heure_debut, _commercial_nom(visite)
        message = f'Une visite existe le {visite.date_prevue:%d/%m/%Y}'
        if heure:
            message += f' à {_heure_parlee(heure)}'
        if qui:
            message += f', avec {qui}'
        super().__init__(f'{message}.')
        self.detail = {
            'detail': f'{message}.',
            'code': 'visite_existante',
            'visite_existante': {
                'id': visite.pk,
                'date_prevue': visite.date_prevue.isoformat(),
                'heure_debut': f'{heure:%H:%M}' if heure else None,
                'technicien': qui or None,
            },
        }


def refuser_si_visite_a_venir(lead):
    """D-CHL5-74 — lève ``VisiteExistante`` si le rendez-vous en attente du lead
    est encore À VENIR (aujourd'hui compris). N'écrit rien."""
    existante = visite_en_attente(lead)
    if existante is not None and not erreur_date_passee(existante.date_prevue):
        raise VisiteExistante(existante)


def _planifier_a_blanc(lead, user, date_prevue, commercial, notes):
    """K7 — la visite de la fiche d'exemple se « planifie » à blanc : elle est
    datée (la même se déplace), et c'est tout. Ni agenda, ni avis, ni
    ``visite_planifiee`` (donc aucun recalage du suivi) : la prise en main est
    seule abonnée à ``visite_exemple_planifiee``."""
    from apps.crm.services import dater_visite_exemple
    from core.events import visite_exemple_planifiee

    from .models import VisiteTerrain

    visite = visite_en_attente(lead) or VisiteTerrain(
        company=lead.company, lead=lead,
        statut=VisiteTerrain.Statut.BROUILLON,
        gabarit=gabarit_pour_lead(lead))
    visite.date_prevue = date_prevue
    visite.commercial = commercial or visite.commercial or user
    visite.notes = (notes or '').strip() or visite.notes
    visite.save()
    dater_visite_exemple(lead, date_prevue)
    visite_exemple_planifiee.send(
        sender=VisiteTerrain, visite=visite, user=user)
    return visite


def planifier_visite(lead, user, date_prevue, commercial=None, notes='',
                     replanifier=False, date_requise=True,
                     assigne_par_defaut=None, heure_debut=None,
                     duree_minutes=None, avertir_existante=False):
    """VISITE-CADENCE — POSE un rendez-vous de visite technique sur un lead.

    C'est la porte que le CRM appelle depuis la fiche lead (frontière M3 : il
    n'importe jamais ``apps.visites.models``). Doctrine fondateur : la visite
    se place, selon le segment du lead (D-CIQ-5) : résidentiel, APRÈS l'envoi
    du devis, comme outil de closing ; site professionnel (commercial ou
    industriel), AVANT le devis final si le site est MT ou si tension,
    puissance souscrite ou toit restent inconnus après l'appel. Planifier est
    un GESTE COMMERCIAL, pas une opération d'administration du planning
    terrain. Le gabarit de la visite (``toiture`` / ``point_eau`` / ``ci``)
    suit le type du lead, recalculé tant que la visite est brouillon.

    Renvoie ``(visite, erreurs)`` — même forme que ``enregistrer_mesures`` :
    ``erreurs`` est le dict ``{champ: [messages FR]}`` servi tel quel en 400,
    et chaque message NOMME son champ (règle fondateur 08/09/2026).

    Deux gardes, et elles refusent AVANT d'écrire quoi que ce soit :

    * ``date_prevue`` est obligatoire et ne peut pas être dans le PASSÉ —
      « planifier » hier n'est pas un rendez-vous, c'est une saisie fautive
      (la date du jour reste acceptée : on planifie souvent pour l'après-midi) ;
    * ``commercial``, s'il est fourni, doit être un compte ACTIF de la MÊME
      société — sinon assigner une visite serait un moyen détourné de désigner
      l'utilisateur d'un autre locataire.

    La société vient du LEAD, jamais d'un corps de requête ; ``statut`` naît
    BROUILLON (le terrain le fera passer « en cours » à sa première
    contribution). L'assigné est prévenu par la primitive existante (VTA7) et
    l'événement ``visite_planifiee`` laisse le CRM recaler son suivi.

    SUIVI E5 (30/09/2026) — ``replanifier=True`` : « la visite est reportée
    à une autre date » DÉPLACE le rendez-vous en attente du lead
    (``visite_en_attente``) au lieu d'en créer un second ; mêmes gardes. S'il
    n'y en a aucun, la visite est créée comme d'habitude.

    ALEA9 — c'est AUSSI la porte de ``POST /api/django/visites/visites/``
    (écran « Planifier une visite », onglet Visite de la fiche) : une seule
    fonction, donc les mêmes gardes et UNE seule note de chatter.
    ``date_requise=False`` (création sans date depuis l'onglet de la fiche)
    accepte une visite SANS date : ce n'est pas un rendez-vous, aucun
    ``visite_planifiee`` n'est publié — le chatter garde alors la note
    « Visite technique créée. » (seule trace de ce geste).
    ``assigne_par_defaut`` n'assigne qu'une visite NOUVELLE quand
    ``commercial`` est absent (le créateur, côté API) — jamais un rendez-vous
    déplacé.

    D-CHL5-74 — ``avertir_existante=True`` (les écrans, tant que la personne n'a
    pas confirmé) : une visite à venir lève ``VisiteExistante`` (409) et rien
    n'est écrit. Les appels internes (réservation du client) gardent le défaut.
    """
    from .models import VisiteTerrain

    erreurs = {}
    if date_prevue is None:
        if date_requise:
            erreurs['date_prevue'] = [
                'Date de visite obligatoire (AAAA-MM-JJ).']
    else:
        message = erreur_date_passee(date_prevue)
        if message:
            erreurs['date_prevue'] = [message]
    if commercial is not None:
        message = erreur_commercial(commercial, lead.company_id)
        if message:
            erreurs['commercial'] = [message]
    message = erreur_duree(duree_minutes)
    if message:
        erreurs['duree_minutes'] = [message]
    if erreurs:
        return None, erreurs

    if getattr(lead, 'exemple', False) and date_prevue is not None:
        return _planifier_a_blanc(
            lead, user, date_prevue, commercial or assigne_par_defaut,
            notes), {}

    if avertir_existante and date_prevue is not None:
        refuser_si_visite_a_venir(lead)
    if replanifier and date_prevue is not None:
        en_attente = visite_en_attente(lead)
        if en_attente is not None:
            return (_deplacer_visite(en_attente, user, date_prevue,
                                     commercial, notes, heure_debut,
                                     duree_minutes, noter_jour=False), {})

    gabarit = gabarit_pour_lead(lead)
    visite = VisiteTerrain.objects.create(
        company=lead.company, lead=lead,
        commercial=commercial if commercial is not None else assigne_par_defaut,
        statut=VisiteTerrain.Statut.BROUILLON, date_prevue=date_prevue,
        heure_debut=heure_debut,
        # AVIS1 — durée absente : celle du gabarit (une seule table).
        duree_minutes=(duree_minutes if duree_minutes is not None
                       else DUREE_PAR_DEFAUT_MIN.get(gabarit)),
        notes=(notes or '').strip(), gabarit=gabarit)
    if date_prevue is None:
        # ALEA9 — sans date, aucun ``visite_planifiee`` ne dira rien au
        # chatter : la note de création est la seule trace du geste.
        journaliser_visite(visite, user, 'creation')
    # PAS de ``journaliser_visite(..., 'creation')`` ici : l'abonné CRM de
    # ``visite_planifiee`` pose une note qui dit TOUT (la date ET l'assigné).
    # Les deux ensemble empileraient « Visite technique créée. » juste
    # au-dessus de « Visite technique planifiée le … » — deux lignes pour un
    # seul geste dans un historique qu'un humain doit pouvoir lire.
    notifier_assignation(visite, acteur=user)
    if date_prevue is not None:
        synchroniser_rdv(visite, user)  # AVIS5 — avant l'événement
    emettre_visite_planifiee(visite, user)
    return visite, {}


def journaliser_visite(visite, user, moment, detail=''):
    """Pose la note de chatter du ``moment`` sur le LEAD de la visite.

    Le chatter d'un lead (``crm.LeadActivity``) est le journal COMMUN de tout
    ce qui lui arrive : la visite y écrit ses moments plutôt que d'ouvrir un
    second historique (la dette des 13 chatters hand-rollés). L'écriture
    appartient donc au CRM et passe par SON ``services.py`` (frontière M3,
    import paresseux) ; cette app n'importe jamais ``apps.crm.models``.

    Best-effort côté CRM : un chatter indisponible ne fait jamais échouer la
    transition métier qui vient d'aboutir.
    """
    from apps.crm import visites_retour_lead

    return visites_retour_lead.journaliser_visite(visite, user, moment, detail=detail)


# ── AVIS9 (D-VIS-3) — les quatre messages client d'une visite ──────────────
#
# Prêts à copier ou à ouvrir dans WhatsApp, en français et en darija ; le
# serveur REND, il n'ENVOIE jamais (aucune clé WhatsApp Cloud, D-ADEP-3). La
# confirmation est le gabarit SOCIÉTÉ ``visite_confirmation`` (même rendu que
# ``message-visite`` du lead, à la date de LA visite) ; les trois autres
# viennent de la table ci-dessous, rendue par la MÊME machinerie du CRM
# (``apps.crm.services.rendre_message_visite_texte`` : civilité, prénom,
# phrase omise quand une valeur manque, liens wa.me du serveur). Aucun prix,
# aucun montant. Darija : traduction phrase par phrase du français, à faire
# relire par un locuteur natif avant tout envoi réel (comme CADM1).

#: L'ordre de service des messages, avec leur libellé d'écran.
MESSAGES_CLIENT_VISITE = (
    ('confirmation', 'Confirmation de la visite'),
    ('rappel_veille', 'Rappel la veille'),
    ('en_route', 'Technicien en route'),
    ('compte_rendu', 'Compte rendu de visite'),
)

#: Type de message → clé de journalisation du chatter (``crm``).
_CLE_JOURNAL_MESSAGE = {'confirmation': 'visite_confirmation'}

TEXTES_MESSAGES_CLIENT = {
    'rappel_veille': {
        'fr': ("Bonjour {civilite} {prenom}, petit rappel : la visite technique est prévue [[quand]]"
               "{date_visite}, à {heure}. Le technicien vérifie le toit, la charpente et le tableau "
               "électrique — prévoyez l'accès au compteur. En cas d'empêchement, répondez-moi ici. "
               "— {conseiller}"),
        'darija': ("السلام عليكم {civilite} {prenom}، تذكير صغير: الزيارة التقنية مبرمجة [[quand]]"
                   "{date_visite}، مع {heure}. التقني غادي يشوف السطح، الهيكل والطابلو ديال الضو "
                   "— وجدو ليه الوصول للكونتور. إلا طرا ليكم شي مانع، جاوبوني هنا. — {conseiller}"),
    },
    'en_route': {
        'fr': ("Bonjour {civilite} {prenom}, c'est {technicien}, le technicien de {marque}. "
               "Je suis en route pour votre visite technique. J'arrive vers {heure}. "
               "À tout de suite."),
        'darija': ("السلام عليكم {civilite} {prenom}، أنا {technicien}، التقني ديال {marque}. "
                   "أنا فالطريق للزيارة التقنية ديالكم. غادي نوصل تقريبا مع {heure}. "
                   "نتلاقاو دابا."),
    },
    'compte_rendu': {
        'fr': ("Bonjour {civilite} {prenom}, merci pour votre accueil lors de la visite technique "
               "du {date_visite}. Nous avons relevé tout ce qu'il faut pour préparer votre "
               "proposition. {conseiller} revient vers vous avec la suite. Pour toute question, "
               "répondez-moi ici."),
        'darija': ("السلام عليكم {civilite} {prenom}، شكرا على الاستقبال ديالكم فالزيارة التقنية "
                   "ديال {date_visite}. خدينا كاع المعلومات اللي خاصين باش نوجدو العرض ديالكم. "
                   "{conseiller} غادي يرجع ليكم بالخطوة الجاية. إلا عندكم شي سؤال، جاوبوني هنا."),
    },
}

LANGUES_MESSAGE_CLIENT = ('fr', 'darija')

#: Finale L5 (D1) — le rappel dit « demain » SEULEMENT la veille, « aujourd'hui »
#: le jour même, et rien d'autre un autre jour : jamais un « demain » faux.
_QUAND_RAPPEL = {
    1: {'fr': 'demain, ', 'darija': 'غدا، '},
    0: {'fr': "aujourd'hui, ", 'darija': 'اليوم، '},
}

#: Les messages qui annoncent une visite À VENIR : périmés une fois sa date passée.
_MESSAGES_AVANT_VISITE = ('confirmation', 'rappel_veille')


def _textes_rappel(jours_avant):
    mots = _QUAND_RAPPEL.get(jours_avant, {})
    return {langue: texte.replace('[[quand]]', mots.get(langue, ''))
            for langue, texte in TEXTES_MESSAGES_CLIENT['rappel_veille'].items()}


def _heure_parlee(heure):
    """``9h30`` (la forme qu'on écrit à un client), ``''`` sans heure : la
    phrase qui la porte est alors OMISE, jamais une heure inventée."""
    return f'{heure.hour}h{heure.minute:02d}' if heure else ''


def types_message_client():
    """Les types de message que la visite sert, dans l'ordre."""
    return [type_message for type_message, _ in MESSAGES_CLIENT_VISITE]


def messages_client(visite, user, *, masquer_numero=False):
    """AVIS9 — les quatre messages client de ``visite`` :
    ``[{type, libelle, corps_fr, corps_darija, wa_url_fr, wa_url_darija,
    perime}]``. ``masquer_numero`` (rôle sans ``client_pii_voir``) : liens
    ``None``. ``perime`` (finale L5, D1) : la date de la visite est passée et
    le message annonce une visite à venir — l'écran ne le propose plus."""
    from django.utils import timezone
    from apps.crm.services import (
        message_visite_pour_lead, rendre_message_visite_texte)

    lead = visite.lead
    valeurs = {'heure': _heure_parlee(visite.heure_debut),
               'technicien': _commercial_nom(visite)}
    jours_avant = ((visite.date_prevue - timezone.localdate()).days
                   if visite.date_prevue else None)
    messages = []
    for type_message, libelle in MESSAGES_CLIENT_VISITE:
        if type_message == 'confirmation':
            rendu = message_visite_pour_lead(
                lead, 'visite_confirmation', user=user,
                masquer_numero=masquer_numero, date_visite=visite.date_prevue)
        else:
            rendu = rendre_message_visite_texte(
                lead,
                (_textes_rappel(jours_avant) if type_message == 'rappel_veille'
                 else TEXTES_MESSAGES_CLIENT[type_message]),
                user=user,
                masquer_numero=masquer_numero, date_visite=visite.date_prevue,
                valeurs=valeurs)
        messages.append({
            'type': type_message, 'libelle': libelle,
            'corps_fr': rendu['corps_fr'], 'corps_darija': rendu['corps_darija'],
            'wa_url_fr': rendu['wa_url_fr'],
            'wa_url_darija': rendu['wa_url_darija'],
            'perime': bool(type_message in _MESSAGES_AVANT_VISITE
                           and jours_avant is not None and jours_avant < 0),
        })
    return messages


def journaliser_message_client(visite, user, type_message, langue):
    """AVIS9 — le message ``type_message`` a été OUVERT dans WhatsApp (clic
    humain) : UNE ligne au chatter du lead, par le CRM
    (``journaliser_message_visite_ouvert``). Rien d'autre n'est écrit sur la
    visite. Le type et la langue sont validés par la vue."""
    from apps.crm.services import journaliser_message_visite_ouvert

    return journaliser_message_visite_ouvert(
        visite.lead, user,
        cle=_CLE_JOURNAL_MESSAGE.get(type_message, type_message),
        langue=langue)


def codes_slots_toiture():
    """Les slots photo qui NOURRISSENT l'assemblage du toit (catégorie
    ``toiture`` de la checklist — ceux que lit ``tasks._photos_toiture``)."""
    from . import visite_checklist as checklist

    return {slot['code'] for slot in checklist.slots()
            if slot['categorie'] == 'toiture'}


#: ACEL77 — au-delà de ce délai (limite dure d'une tâche : 180 s), un assemblage
#: resté « en cours » est une tâche tuée.
ASSEMBLAGE_DELAI_MAX_MIN = 10


def expirer_assemblage_perime(visite):
    """ACEL77 — passe « en cours » depuis plus de 10 min à « échec ». True si
    l'état a changé."""
    from datetime import timedelta

    from django.utils import timezone

    from .models import VisiteTerrain

    if (visite.assemblage_etat != VisiteTerrain.Assemblage.EN_COURS
            or visite.assemblage_demande_le is None
            or timezone.now() - visite.assemblage_demande_le
            < timedelta(minutes=ASSEMBLAGE_DELAI_MAX_MIN)):
        return False
    visite.assemblage_etat = VisiteTerrain.Assemblage.ECHEC
    visite.assemblage_erreur = 'assemblage interrompu — relancez'
    visite.save(update_fields=['assemblage_etat', 'assemblage_erreur'])
    return True


def invalider_assemblage_toiture(visite):
    """ALEA14 — dès qu'une photo d'un slot toiture est ajoutée, supprimée ou
    renvoyée, l'image ASSEMBLÉE ne correspond plus aux photos : elle est
    oubliée (``photo_toit_key`` vidée, ``assemblage_etat=aucun``,
    ``texture_calage`` remis à zéro) jusqu'à un nouvel « Assembler ». Sans
    cela, une revalidation sans réassemblage peignait l'ANCIEN panorama dans
    l'atelier 3D / le calepinage. Rend True si quelque chose a été remis à
    zéro."""
    from .models import VisiteTerrain

    champs = []
    if visite.photo_toit_key:
        visite.photo_toit_key = ''
        champs.append('photo_toit_key')
    if visite.assemblage_etat != VisiteTerrain.Assemblage.AUCUN:
        visite.assemblage_etat = VisiteTerrain.Assemblage.AUCUN
        champs.append('assemblage_etat')
    if visite.assemblage_erreur:
        visite.assemblage_erreur = ''
        champs.append('assemblage_erreur')
    if visite.texture_calage is not None:
        visite.texture_calage = None
        champs.append('texture_calage')
    if champs:
        visite.save(update_fields=champs)
    return bool(champs)


def invalider_assemblage_si_toiture(visite, slot_code):
    """ALEA14 — invalide l'assemblage si ``slot_code`` est un slot toiture."""
    if slot_code in codes_slots_toiture():
        return invalider_assemblage_toiture(visite)
    return False


def supprimer_media(media):
    """Retire UNE photo de visite (``VisiteMedia``).

    Point unique de suppression d'un média : la route ``supprimer_photo`` et
    le remplacement d'une photo « à refaire » (ALEA12) y passent tous deux.

    ALEA13 — le média EST le fichier : sa pièce jointe (``records.Attachment``
    rattachée au LEAD) est supprimée avec lui, et l'objet de stockage est
    effacé par le service de ``records`` (``storage.delete_attachment``) une
    fois la transaction validée — plus de photo fantôme dans le panneau
    pièces jointes du lead. DÉCISION (ALEA13) : une photo REMPLACÉE (ALEA12)
    ne garde PAS sa pièce jointe — elle a été rejetée par le bureau d'études,
    la laisser sur le lead serait exactement le fantôme corrigé ici ; la trace
    du renvoi (motif) reste au chatter du lead.
    """
    from django.db import transaction

    attachment = media.attachment
    cle = getattr(attachment, 'file_key', '') or ''
    visite = media.visite
    slot_code = media.slot_code
    media.delete()
    # ALEA14 — une photo toiture en moins : l'assemblage n'est plus juste.
    invalider_assemblage_si_toiture(visite, slot_code)
    if attachment is not None:
        attachment.delete()
    if cle:
        transaction.on_commit(lambda: _effacer_objet_si_orphelin(cle))


def _effacer_objet_si_orphelin(cle):
    """ALEA13-revue — efface l'objet de stockage d'une photo retirée SAUF si
    une version GED pointe encore sur la même clé (photo classée en GED) :
    le document GED garderait sinon une version sans contenu. Vérifié au
    moment de l'effacement (après validation de la transaction)."""
    from apps.ged.selectors import cle_stockage_referencee
    from apps.records.storage import delete_attachment

    if cle_stockage_referencee(cle):
        return
    delete_attachment(cle)


def remplacer_photo_a_refaire(visite, slot_code, *, nouvelle):
    """ALEA12 — une NOUVELLE photo déposée dans un slot qui porte une photo
    « à refaire » la REMPLACE : la plus ancienne photo à refaire du slot est
    retirée (``supprimer_media``), donc elle n'est plus comptée, le slot
    quitte l'état ``a_refaire`` et « Terminer » passe sans suppression
    manuelle. Une photo saine du slot n'est jamais touchée. Rend la photo
    remplacée (déjà retirée) ou ``None``."""
    ancienne = (visite.medias
                .filter(slot_code=slot_code, a_refaire=True)
                .exclude(pk=nouvelle.pk)
                .order_by('id').first())
    if ancienne is None:
        return None
    supprimer_media(ancienne)
    return ancienne


# ── ALEA6 — LA TABLE DES TRANSITIONS DE STATUT (appliquée par le SERVEUR) ────
#
# Avant ALEA6, seul le bouton de l'écran bureau d'études empêchait de valider
# un brouillon vide : un POST direct sur ``valider`` posait le feu vert sur 20
# éléments manquants. UNE table dit, pour chaque geste de transition, depuis
# quels statuts il est permis ; toute autre paire est refusée en NOMMANT
# ``statut``. ``terminer`` garde sa propre porte (complétude + idempotence).

#: Statuts de DÉPART autorisés, par action de transition.
TRANSITIONS = {
    'valider': frozenset({'terminee'}),
    'renvoyer': frozenset({'validee', 'terminee'}),
    # ALEA7 — ce qui part au CRM à « Terminer » (qualification, notes du
    # retour terrain) ne change plus en silence : on corrige par un RENVOI du
    # bureau d'études (``a_refaire``), jamais en réécrivant une visite
    # terminée. (Une visite VALIDÉE est déjà gelée par VT3.)
    'qualification': frozenset({'brouillon', 'en_cours', 'a_refaire'}),
    'notes': frozenset({'brouillon', 'en_cours', 'a_refaire'}),
    # ACVI58 — le bureau d'études ne valide pas un écran périmé.
    'mesures': frozenset({'brouillon', 'en_cours', 'a_refaire'}),
    'photos': frozenset({'brouillon', 'en_cours', 'a_refaire'}),
}

_MESSAGE_TERMINEE = ("Visite terminée : demandez un renvoi au bureau "
                     "d'études pour corriger.")

#: Le message (FR) qui explique un refus de statut, par action.
MESSAGES_TRANSITION = {
    'valider': 'La visite doit être terminée avant validation.',
    'renvoyer': ('Seule une visite terminée ou validée peut être renvoyée '
                 'au commercial.'),
    'qualification': _MESSAGE_TERMINEE,
    'notes': _MESSAGE_TERMINEE,
    'mesures': _MESSAGE_TERMINEE,
    'photos': _MESSAGE_TERMINEE,
}


def _corps_refus_statut(message):
    """Le corps 400 qui NOMME ``statut`` — liste DRF + forme maison."""
    return {'statut': [message], 'erreurs': {'statut': message}}


def refus_transition(visite, action):
    """ALEA6 — ``None`` si ``action`` est permise sur ``visite``, sinon le
    CORPS de la réponse 400 :

    * statut de départ hors ``TRANSITIONS`` → ``{'statut': [message]}``
      (doublé de la forme maison ``{'erreurs': {'statut': message}}``) ;
    * ``valider`` d'une visite terminée mais redevenue incomplète (photo
      retirée après « terminer ») → ``{'manquants': [...]}``, la liste exacte
      de ``visite_terrain_manquants`` — le feu vert ne se donne jamais sur un
      dossier incomplet.

    Une action absente de la table n'est pas une transition gérée ici
    (``None``) : la table ne s'applique qu'aux gestes qu'elle déclare.
    """
    permis = TRANSITIONS.get(action)
    if permis is None:
        return None
    if visite.statut not in permis:
        message = MESSAGES_TRANSITION[action]
        if action == 'valider' and visite.statut == 'validee':
            message = 'Cette visite est déjà validée.'
        return _corps_refus_statut(message)
    if action == 'valider':
        from . import selectors

        manquants = selectors.visite_terrain_manquants(visite)
        if manquants:
            message = ('La visite ne peut pas être validée : '
                       f'{len(manquants)} élément(s) manquent encore.')
            # ACVI93 — ``detail`` : ce que lit ``lib/apiError.js``.
            return {'manquants': manquants, 'message': message,
                    'detail': message}
    return None


def valider_visite(visite, user):
    """Feu vert calepinage : la visite passe VALIDÉE et devient lecture seule.

    VTA5 — le retour vers le lead se fait par ÉVÉNEMENT (``visite_validee``,
    bus ``core.events``), plus par un appel direct : c'est ``apps.crm`` qui
    décide, dans SON ``receivers.py``, ce qu'il inscrit sur la fiche. Le récap
    est PRÉ-CALCULÉ ici (le selector de cette app en est la source de vérité)
    et le ``lead_id`` voyage en ENTIER — l'app visites ne fait plus aucun écrit
    sur ``crm.Lead``.
    """
    from core.events import visite_validee

    from . import selectors
    from .models import VisiteTerrain

    from django.utils import timezone

    # CIQ604 — date et auteur du feu vert, posés SERVEUR (jamais lus d'un
    # corps de requête) : « vérifié par visite le … » a une date honnête.
    visite.statut = VisiteTerrain.Statut.VALIDEE
    visite.validee_le = timezone.now()
    visite.validee_par = (user if getattr(user, 'pk', None) is not None
                          else None)
    visite.save(update_fields=['statut', 'validee_le', 'validee_par'])
    # AGR413 — les mesures du point d'eau voyagent avec l'événement (vides
    # pour une visite toiture) : c'est le CRM qui décide de les recopier.
    # CIQ607 — le relevé C&I voyage aussi (vide hors gabarit ``ci``) : le
    # CRM décide de recopier la mesure sur les colonnes du lead.
    releve_ci = (selectors.releve_ci_de_visite(visite)
                 if visite.gabarit == VisiteTerrain.Gabarit.CI else {})
    visite_validee.send(
        sender=VisiteTerrain, visite=visite, lead_id=visite.lead_id,
        user=user, recap=selectors.recap_visite_terrain(visite),
        mesures_point_eau=selectors.mesures_point_eau_pour_lead(visite),
        releve_ci=releve_ci)
    _notifier_commercial_visite(
        visite, 'visite_terrain_validee',
        'Visite technique validée',
        f'La visite du lead « {visite.lead} » a reçu le feu vert du bureau '
        "d'études.")
    return visite


def renvoyer_visite(visite, user, *, photos=None, mesures=None, motif=''):
    """Renvoie la visite au commercial avec le détail EXACT de ce qu'il refaire.

    ``photos`` — ids de ``VisiteMedia`` à reprendre ; ``mesures`` — liste de
    ``{'categorie': ..., 'code': ...}`` à re-relever. Le ``motif`` est
    obligatoire (validé côté sérialiseur) et il est recopié sur CHAQUE élément
    marqué, pour que la tuile porte elle-même son explication.

    Renvoie un message d'erreur FR si un id de photo ne correspond à rien sur
    cette visite (l'erreur NOMME ce qui cloche), sinon ``''``.
    """
    from . import textes_reserves, visite_checklist as checklist
    from .models import VisiteTerrain

    ids = [int(pk) for pk in (photos or [])]
    medias = list(visite.medias.filter(pk__in=ids)) if ids else []
    if len(medias) != len(set(ids)):
        connus = sorted(str(media.pk) for media in medias)
        return ('Une ou plusieurs photos demandées n’appartiennent pas à cette '
                'visite. Photos reconnues : '
                + (', '.join(connus) if connus else 'aucune') + '.')

    for media in medias:
        media.a_refaire = True
        media.motif_refaire = texte_libre.garder(
            media, 'motif_refaire', motif, user)
        media.save(update_fields=['a_refaire', 'motif_refaire'])

    # Une mesure « à refaire » est une mesure à RE-RELEVER : on la vide, donc
    # la complétude serveur la redemande d'elle-même — aucun second registre
    # d'état à tenir synchrone.
    from . import selectors

    contexte = selectors.contexte_checklist(visite)
    stockees = dict(visite.mesures if isinstance(visite.mesures, dict) else {})
    touchee = False
    for demande in (mesures or []):
        categorie = (demande or {}).get('categorie')
        code = (demande or {}).get('code')
        if checklist.mesure(categorie, code, visite.gabarit,
                            **contexte) is None:
            continue
        bloc = dict(stockees.get(categorie) or {})
        if textes_reserves.valeur_reservee(bloc.get(code), user):
            texte_libre.noter_ignore(f'mesures.{categorie}.{code}', visite, user=user)
        elif code in bloc:
            bloc[code] = None
            stockees[categorie] = bloc
            touchee = True
    if touchee:
        visite.mesures = stockees

    # ALEA14 — une photo toiture renvoyée sera reprise : l'image assemblée
    # à partir de l'ancienne ne doit plus peindre le toit.
    toiture = codes_slots_toiture()
    if any(media.slot_code in toiture for media in medias):
        invalider_assemblage_toiture(visite)

    visite.statut = VisiteTerrain.Statut.A_REFAIRE
    champs = ['statut', 'mesures'] if touchee else ['statut']
    if visite.validee_le is not None or visite.validee_par_id is not None:
        # CIQ604 — un feu vert retiré n'a plus de date : elle ne survit pas à
        # la réouverture (le prochain feu vert en posera une nouvelle).
        visite.validee_le = None
        visite.validee_par = None
        champs += ['validee_le', 'validee_par']
    visite.save(update_fields=champs)
    journaliser_visite(visite, user, 'a_refaire', detail=f'Motif : {motif}')
    _notifier_commercial_visite(
        visite, 'visite_terrain_a_refaire',
        'Visite technique à refaire',
        f'La visite du lead « {visite.lead} » revient à refaire. '
        f'Motif : {motif}')
    return ''


# ── VTA10 — LA SAISIE DES MESURES, UNE SEULE FOIS ────────────────────────────
#
# La validation ET l'écriture des mesures vivent ICI, pas dans la vue : le même
# geste arrive par DEUX portes — le PATCH en ligne
# (``/visites/visites/<id>/mesures/``) et le REJEU hors-ligne du moteur
# ``apps.offlinesync`` (op ``visite.mesures``). Deux copies de ces règles
# seraient deux vérités : la vue et le handler appellent la même fonction.
#
# L'écriture est « last-write-wins » (elle POSE des valeurs, jamais un
# incrément) : rejouer deux fois la même opération donne exactement le même
# état — c'est ce que le moteur hors-ligne exige de tout handler.

def valeur_liste(declaration, brute):
    """CIQ600 — valide une mesure ``LISTE`` (liste d'objets dont les champs
    sont ceux de ``declaration['forme']``). Renvoie ``(elements, message)`` :
    chaque élément porte TOUS les champs de la forme (``None`` si non saisi),
    un champ inconnu est refusé en le nommant, et la valeur d'un champ passe
    par ``valeur_mesure`` (nature, positivité)."""
    if not isinstance(brute, list):
        return None, (f"« {declaration['libelle']} » attend une liste "
                      "d'éléments.")
    prefixe = declaration.get('id_prefixe')
    propres = []
    ids = set()
    for index, element in enumerate(brute, start=1):
        propre, message = _valeur_objet(
            declaration['forme'], element,
            f"« {declaration['libelle']} » (élément {index})")
        if message:
            return None, message
        if prefixe:
            ident = str(element.get('id') or '').strip() or f'{prefixe}{index}'
            if ident in ids:
                return None, (f"« {declaration['libelle']} » : identifiant "
                              f'« {ident} » en double.')
            ids.add(ident)
            propre = dict({'id': ident}, **propre)
        # Une couverture fibrociment pose TOUJOURS le drapeau amiante
        # (précaution — le technicien ne peut pas l'oublier ni l'effacer).
        if propre.get('couverture') == 'fibrociment' and 'fibrociment' in propre:
            propre['fibrociment'] = True
        propres.append(propre)
    return propres, None


def _valeur_objet(forme, brute, contexte):
    """Valide UN objet de ``forme`` (liste de déclarations) : renvoie
    ``(objet complet, message)`` ; tous les champs de la forme sortent
    (``None`` si non saisis) et un champ inconnu est refusé en le nommant."""
    if not isinstance(brute, dict):
        return None, f'{contexte} doit être un objet.'
    formes = {sous['code']: sous for sous in forme}
    propre = {}
    for code, sous in formes.items():
        valeur, message = valeur_mesure(sous, brute.get(code))
        if message:
            return None, f'{contexte} : {message}'
        propre[code] = valeur
    inconnus = [c for c in brute if c not in formes and c != 'id']
    if inconnus:
        return None, f'{contexte} : champ inconnu « {inconnus[0]} ».'
    return propre, None


def valeur_non_releves(connus, brute):
    """CIQ601 — valide ``_non_releves`` = ``{clé: motif}``. Renvoie
    ``(etats, erreurs)``. Chaque clé désigne une mesure de la catégorie
    (``calibre_a``) ou un champ d'une liste (``trajets.longueur_dc_m``,
    ``zones_toiture[z1].charge_admissible_declaree_kg_m2``) ; le motif est à
    VOCABULAIRE FERMÉ. Chaque message NOMME le champ fautif."""
    from . import visite_checklist as checklist

    cle_erreur = checklist.CLE_NON_RELEVES
    if not isinstance(brute, dict):
        return None, {cle_erreur: ('« Non relevé » attend un objet '
                                   '{mesure: motif}.')}
    etats = {}
    erreurs = {}
    for cle, motif in brute.items():
        libelle = checklist.libelle_cle_non_releve(connus, cle)
        if libelle is None:
            erreurs[f'{cle_erreur}.{cle}'] = (
                f'Champ inconnu « {cle} » : on ne peut pas le déclarer non '
                'relevé.')
            continue
        motif = (motif or '').strip() if isinstance(motif, str) else ''
        if not motif:
            erreurs[f'{cle_erreur}.{cle}'] = f'Motif requis pour {libelle}.'
        elif motif not in checklist.MOTIFS_NON_RELEVE:
            erreurs[f'{cle_erreur}.{cle}'] = (
                f'Motif « {motif} » inconnu pour {libelle}. Choix possibles : '
                + ', '.join(checklist.MOTIFS_NON_RELEVE) + '.')
        else:
            etats[cle] = motif
    return etats, erreurs


def _decimal_fini(brute):
    """ACVI59 — ``Decimal`` fini et représentable en ``float``, sinon ``None`` :
    ``NaN``, ``Infinity``, ``1e400`` sont refusés, jamais une exception (500)
    ni un ``inf`` que le JSON stocké ne saurait pas écrire."""
    import math
    from decimal import Decimal, InvalidOperation

    try:
        nombre = Decimal(str(brute))
    except (InvalidOperation, ValueError, TypeError):
        return None
    if not nombre.is_finite() or not math.isfinite(float(nombre)):
        return None
    return nombre


def valeur_mesure(declaration, brute):
    """Convertit/valide UNE valeur de mesure. Renvoie ``(valeur, message)``.

    ``message`` NOMME le champ fautif en français (règle maison) ; il vaut
    ``None`` quand la valeur est acceptée. Aucun SEUIL technique n'est jugé
    ici : on vérifie la NATURE d'une mesure, jamais si elle est « suffisante ».
    """
    from . import visite_checklist as checklist

    if brute is None or brute == '':
        return None, None
    nature = declaration['nature']
    if nature == checklist.LISTE:
        return valeur_liste(declaration, brute)
    if nature == checklist.OBJET:
        return _valeur_objet(declaration['forme'], brute,
                             f"« {declaration['libelle']} »")
    if nature == checklist.ENTIER:
        nombre = _decimal_fini(brute)
        if nombre is None or nombre != nombre.to_integral_value():
            return None, (f"« {declaration['libelle']} » attend un entier "
                          f'(reçu : {brute!r}).')
        if nombre < 0:
            return None, (f"« {declaration['libelle']} » ne peut pas être "
                          'négatif.')
        return int(nombre), None
    if nature == checklist.DATE:
        import datetime

        try:
            jour = datetime.date.fromisoformat(str(brute).strip())
        except ValueError:
            return None, (f"« {declaration['libelle']} » attend une date "
                          f'AAAA-MM-JJ (reçu : {brute!r}).')
        return jour.isoformat(), None
    if nature == checklist.PIECE:
        # Référence d'une pièce jointe (identifiant) ou texte libre.
        if isinstance(brute, bool) or not isinstance(brute, (int, str)):
            return None, (f"« {declaration['libelle']} » attend une pièce "
                          'jointe (identifiant) ou une référence.')
        return brute, None
    if nature == checklist.NOMBRE:
        nombre = _decimal_fini(brute)
        if nombre is None:
            return None, (f"« {declaration['libelle']} » attend un nombre "
                          f'(reçu : {brute!r}).')
        if nombre < 0:
            return None, (f"« {declaration['libelle']} » ne peut pas être "
                          'négatif.')
        return float(nombre), None
    if nature == checklist.BOOLEEN:
        if isinstance(brute, bool):
            return brute, None
        texte = str(brute).strip().lower()
        if texte in ('true', '1', 'oui'):
            return True, None
        if texte in ('false', '0', 'non'):
            return False, None
        return None, f"« {declaration['libelle']} » attend oui ou non."
    if nature == checklist.CHOIX:
        texte = str(brute).strip()
        # ERR-QAH-VISITES-COUVERTURE-ENUM-SANS-AFFORDANCE — un code interne
        # déjà exact passe direct ; sinon on normalise (« Tuile » → tuile,
        # « Bon état » → bon…) avant de refuser.
        if texte in declaration['choix']:
            return texte, None
        candidat = normaliser_choix(texte, declaration['choix'])
        if candidat is not None:
            return candidat, None
        options = ', '.join(declaration['choix'])
        return None, (f"« {declaration['libelle']} » : valeur inconnue "
                      f'« {texte} ». Choix possibles : {options}.')
    return str(brute), None


def marquer_en_cours(visite):
    """Un brouillon (ou une visite à refaire) devient « en cours ».

    Déclenché par la première contribution réelle du terrain — photo, mesure
    ou pointage d'arrivée.
    """
    from .models import VisiteTerrain

    if visite.statut in (VisiteTerrain.Statut.BROUILLON,
                         VisiteTerrain.Statut.A_REFAIRE):
        visite.statut = VisiteTerrain.Statut.EN_COURS
        visite.save(update_fields=['statut'])
    return visite


#: Début du refus « catégorie inconnue de CE gabarit » (la vue y reconnaît un
#: refus d'ÉTAT, 409, sans le confondre avec un champ nommé ``categorie``).
CATEGORIE_MESURES_INCONNUE = 'Catégorie de mesures inconnue'
#: ERR-ENF11-FUZZ-VISITES — début du refus d'une clé de ``valeurs`` absente de
#: la catégorie (le vocabulaire dépend du gabarit et du contexte de LA visite).
CHAMP_MESURE_INCONNU = 'Champ inconnu dans la catégorie'


def enregistrer_mesures(visite, categorie, valeurs, user=None, ignores=None):
    """POSE les mesures d'UNE catégorie. Renvoie ``(visite, erreurs)``.

    ``erreurs`` est le dict ``{champ: message FR}`` servi tel quel en 400 par
    la vue — chaque message NOMME son champ. Rien n'est écrit dès qu'une seule
    valeur est refusée : la catégorie part entière ou pas du tout. Un texte
    réservé pour ``user`` reste (``textes_reserves``), dit dans ``ignores``.
    """
    from . import visite_checklist as checklist

    from . import selectors, textes_reserves

    declaration = checklist.categorie(
        categorie, visite.gabarit, **selectors.contexte_checklist(visite))
    if declaration is None or not declaration['mesures']:
        return None, {'categorie': (f'{CATEGORIE_MESURES_INCONNUE} '
                                    f'« {categorie} ».')}
    if not isinstance(valeurs, dict):
        return None, {'valeurs': ('Les valeurs doivent être un objet '
                                  '{champ: valeur}.')}
    valeurs = textes_reserves.proteger_mesures(
        visite, categorie, valeurs, user, ignores)

    connus = {champ['code']: champ for champ in declaration['mesures']}
    erreurs = {}
    propres = {}
    non_releves = None
    for code, brute in valeurs.items():
        if code == checklist.CLE_NON_RELEVES:
            # CIQ601 — « non relevé + motif » : gabarit ``ci`` seulement.
            if visite.gabarit != checklist.GABARIT_CI:
                erreurs[code] = ('« Non relevé » n’existe que pour une '
                                 'visite de site professionnel.')
            else:
                non_releves, messages = valeur_non_releves(connus, brute)
                erreurs.update(messages)
            continue
        champ = connus.get(code)
        if champ is None:
            erreurs[code] = (f'{CHAMP_MESURE_INCONNU} '
                             f'« {declaration["libelle"]} ».')
            continue
        valeur, message = valeur_mesure(champ, brute)
        if message:
            erreurs[code] = message
        else:
            propres[code] = valeur
    stockees = visite.mesures if isinstance(visite.mesures, dict) else {}
    bloc = dict(stockees.get(categorie) or {})
    bloc.update(propres)
    # CIQ660 — une mesure ``requis_si`` (un cos φ exige sa source) est refusée
    # en NOMMANT le champ quand l'autre est saisi sans elle.
    for champ in declaration['mesures']:
        lie = champ.get('requis_si')
        if (lie and champ['code'] not in erreurs
                and bloc.get(lie) not in (None, '')
                and bloc.get(champ['code']) in (None, '')):
            erreurs[champ['code']] = (
                f"« {champ['libelle']} » est obligatoire dès que "
                f"« {connus[lie]['libelle']} » est saisi.")
    if erreurs:
        return None, erreurs

    if visite.gabarit == checklist.GABARIT_CI:
        etats = dict(bloc.get(checklist.CLE_NON_RELEVES) or {})
        # Saisir ensuite une valeur EFFACE l'état « non relevé ».
        for cle in list(etats):
            if checklist.etat_obsolete(cle, propres):
                del etats[cle]
        etats.update(non_releves or {})
        if etats:
            bloc[checklist.CLE_NON_RELEVES] = etats
        else:
            bloc.pop(checklist.CLE_NON_RELEVES, None)
    stockees = dict(stockees)
    stockees[categorie] = bloc
    visite.mesures = stockees
    # AANA42 — ``updated_at`` (auto_now) n'est rafraîchi par Django QUE s'il
    # figure dans ``update_fields`` : sans lui, une mesure corrigée au bureau
    # laissait la version de la visite figée et la file hors-ligne ne pouvait
    # jamais détecter qu'elle écrasait cette correction (C-AANA-023).
    visite.save(update_fields=['mesures', 'updated_at'])
    marquer_en_cours(visite)
    return visite, {}


def appliquer_mesures_hors_ligne(company, user, visite_id, categorie, valeurs):
    """Rejeu HORS-LIGNE de la saisie de mesures — ``(resultat, motif)``.

    C'est la porte d'entrée que ``apps.offlinesync`` appelle (jamais les
    modèles de cette app). Elle refait, dans l'ordre, TOUTES les gardes de la
    route en ligne — sinon la file hors-ligne serait un contournement de
    permission :

    1. la SOCIÉTÉ : la visite est cherchée bornée ``company`` (posée serveur),
       donc l'id d'un autre locataire est indiscernable d'un id inconnu ;
    2. la portée dure « mes visites » (VTA6) : sans ``visites_valider``, on ne
       peut écrire que sur SA visite ;
    3. le gel VT3 : une visite validée reste en lecture seule ; ACVI58 : une
       visite terminée aussi (corriger passe par un renvoi).

    ``motif`` est un message FR prêt à afficher, ``None`` en cas de succès.
    """
    from core.permissions import _user_has_or_legacy

    from . import textes_reserves
    from .models import VisiteTerrain

    visite = (VisiteTerrain.objects
              .filter(company=company, pk=visite_id).first())
    if visite is None:
        return None, 'Visite inconnue.'
    if not _user_has_or_legacy(user, 'visites_modifier'):  # ADRG7 — comme en ligne
        return None, 'Droit manquant (visites_modifier) : mesures non enregistrées.'
    if (visite.commercial_id != getattr(user, 'id', None)
            and not _user_has_or_legacy(user, 'visites_valider')):
        return None, ('Cette visite est assignée à un autre commercial : '
                      'vous ne pouvez pas saisir ses mesures.')
    if not visite.modifiable:
        return None, visite.raison_lecture_seule
    if refus_transition(visite, 'mesures') is not None:
        return None, _MESSAGE_TERMINEE

    ignores = []
    visite, erreurs = enregistrer_mesures(visite, categorie, valeurs, user, ignores)
    if erreurs:
        return None, ' '.join(str(message) for message in erreurs.values())
    resultat = {'visite': visite.id, 'categorie': categorie,
                'mesures': textes_reserves.lu_hors_ligne(
                    visite.mesures.get(categorie, {}), user)}
    return dict(resultat, champs_ignores=ignores) if ignores else resultat, None


# ── AVIS29 (D-VIS-4) — LA SIGNATURE FACULTATIVE DU CLIENT ────────────────────

#: Poids maximal d'une signature (PNG d'un tracé au doigt : quelques dizaines
#: de Ko). Au-delà, ce n'est pas une signature : 400 nommant ``fichier``.
SIGNATURE_MAX_OCTETS = 512 * 1024
SIGNATURE_NOM_MAX = 120
_PREFIXE_DATA_URL_PNG = 'data:image/png;base64,'
_OCTETS_MAGIQUES_PNG = b'\x89PNG\r\n\x1a\n'
_SIGNATURE_TROP_LOURDE = 'Signature trop lourde (512 Ko au plus).'
_SIGNATURE_PAS_PNG = 'La signature doit être une image PNG.'


def _octets_signature(fichier=None, data_url=None):
    """(octets, None) ou (None, message FR) — un PNG borné, venu d'un champ
    multipart ``fichier`` OU d'une ``data_url`` « data:image/png;base64,… »."""
    import base64
    import binascii

    if fichier is not None:
        if fichier.size > SIGNATURE_MAX_OCTETS:
            return None, _SIGNATURE_TROP_LOURDE
        octets = fichier.read()
    elif data_url:
        texte = str(data_url).strip()
        if not texte.startswith(_PREFIXE_DATA_URL_PNG):
            return None, _SIGNATURE_PAS_PNG
        charge = texte[len(_PREFIXE_DATA_URL_PNG):]
        # Base64 : 4 caractères pour 3 octets — on borne AVANT de décoder.
        if len(charge) > (SIGNATURE_MAX_OCTETS * 4) // 3 + 4:
            return None, _SIGNATURE_TROP_LOURDE
        try:
            octets = base64.b64decode(charge, validate=True)
        except (binascii.Error, ValueError):
            return None, 'Image de signature illisible.'
    else:
        return None, 'Aucune signature reçue.'
    if len(octets) > SIGNATURE_MAX_OCTETS:
        return None, _SIGNATURE_TROP_LOURDE
    if not octets.startswith(_OCTETS_MAGIQUES_PNG):
        return None, _SIGNATURE_PAS_PNG
    return octets, None


def enregistrer_signature(visite, *, nom, fichier=None, data_url=None):
    """AVIS29 — range la signature du client et la rattache à la visite.

    Rend ``None`` en cas de succès, sinon ``{champ: message}`` (400 nommant le
    champ). Le PNG passe par ``records.storage.store_attachment`` (même
    validation et même magasin que les photos de visite) ; ``signee_le`` est
    l'heure du SERVEUR. Une nouvelle signature remplace l'ancienne, dont
    l'objet est effacé une fois la transaction validée. Les gardes d'état et
    d'assignation sont celles de la vue (gel, assigné seul)."""
    from django.core.files.base import ContentFile
    from django.db import transaction
    from django.utils import timezone

    from apps.records.storage import delete_attachment, store_attachment

    nom = (nom or '').strip() if isinstance(nom, str) else ''
    if not nom:
        return {'nom': 'Le nom du signataire est obligatoire.'}
    if len(nom) > SIGNATURE_NOM_MAX or '\x00' in nom:
        return {'nom': f'Nom du signataire invalide ({SIGNATURE_NOM_MAX} '
                       'caractères au plus).'}
    octets, message = _octets_signature(fichier, data_url)
    if message:
        return {'fichier': message}
    meta, message = store_attachment(
        ContentFile(octets, name=f'signature-visite-{visite.pk}.png'),
        company=visite.company)
    if message:
        return {'fichier': message}
    ancienne = visite.signature_client_key
    visite.signature_client_key = meta['file_key']
    visite.signature_nom = nom
    visite.signee_le = timezone.now()
    visite.save(update_fields=['signature_client_key', 'signature_nom',
                               'signee_le', 'updated_at'])
    if ancienne and ancienne != meta['file_key']:
        transaction.on_commit(lambda: delete_attachment(ancienne))
    return None
