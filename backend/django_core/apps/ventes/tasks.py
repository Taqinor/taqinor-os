"""
Celery tasks for async PDF generation.
Each task retries up to 3 times with exponential backoff.
"""
import logging
from celery import shared_task

logger = logging.getLogger(__name__)


# ── WIR217 — état d'un job « PDF de devis », patron EXPORT_JOB (SCA41) ──────
# La génération d'un PDF de devis pouvait échouer DÉFINITIVEMENT (au-delà des
# 3 retries) sans laisser la moindre trace lisible : le front sondait alors
# `fichier_pdf` indéfiniment, et l'utilisateur n'apprenait jamais qu'il n'y
# aurait pas de PDF. On consigne donc l'échec TERMINAL en cache, sur le MÊME
# motif que les jobs d'export (état + société, clé opaque, TTL 24 h) — la vue
# de lecture vérifie la société AVANT de répondre (jamais d'inter-tenant).
PDF_JOB_CACHE_PREFIX = 'ventes:pdf_devis_job:'
PDF_JOB_CACHE_TTL = 24 * 3600  # 24 h


def pdf_job_cache_key(devis_id):
    return f'{PDF_JOB_CACHE_PREFIX}{devis_id}'


def _societe_du_devis(devis_id):
    """Société propriétaire du devis (ou ``None``) — sans charger l'objet."""
    from .models import Devis
    return (Devis.objects.filter(pk=devis_id)
            .values_list('company_id', flat=True).first())


def consigner_echec_pdf_devis(devis_id, erreur, demande=None):
    """WIR217 — consigne l'échec DÉFINITIF de la génération d'un PDF de devis.

    Appelée UNIQUEMENT quand les retries sont épuisés : un échec transitoire
    (le worker va réessayer) ne doit pas afficher « échec » à l'écran.

    R1-02/R1-03 — avec ``demande``, l'échec est celui de CETTE demande (son
    entrée propre) ; sans elle (tâche mise en file avant ce correctif), il
    n'écrase jamais une demande plus récente encore en cours.
    """
    from django.core.cache import cache
    from django.utils import timezone

    if demande:
        _clore_demande_pdf_devis(devis_id, demande, 'error', erreur)
        return
    if (cache.get(pdf_job_cache_key(devis_id)) or {}).get('demande'):
        return
    cache.set(pdf_job_cache_key(devis_id), {
        'company_id': _societe_du_devis(devis_id),
        'devis_id': devis_id,
        'status': 'error',
        'error': str(erreur),
        'at': timezone.now().isoformat(),
    }, PDF_JOB_CACHE_TTL)


def oublier_echec_pdf_devis(devis_id):
    """Efface un échec consigné — un rendu RÉUSSI purge l'état précédent, sinon
    un « Réessayer » qui aboutit laisserait l'écran en échec pour 24 h.
    R1-02/R1-03 — une DEMANDE consignée (``demande``) n'est jamais effacée
    ici : elle se clôt par son entrée propre."""
    from django.core.cache import cache
    if (cache.get(pdf_job_cache_key(devis_id)) or {}).get('demande'):
        return
    cache.delete(pdf_job_cache_key(devis_id))


# ── R1-02/R1-03 — chaque demande « Générer le PDF » a SON état ──────────────
# Le dialogue PDF remettait un AUTRE document que celui demandé : « prêt » se
# disait dès qu'un ANCIEN fichier existait (quel qu'en soit le format), et le
# téléchargement servait le format du DERNIER rendu persisté. Chaque demande
# reçoit donc un identifiant, ses options, et une entrée de cache propre
# (pending → done | error) ; la clé historique du job désigne la DERNIÈRE
# demande. « prêt » ne se dit que d'une demande TERMINÉE, et le fichier remis
# pour elle est rendu dans SES options (``options_demande_pdf_devis``).
#: Au-delà, une demande jamais close (worker tué par la limite dure Celery de
#: 180 s, ``CELERY_TASK_TIME_LIMIT``, sans passer par ``except``) se DIT en
#: échec au lieu de tourner sans fin. Borne supposée : 4 essais × 180 s + les
#: attentes de retry 30 + 60 + 120 s ≈ 15,5 min, arrondi à 20 min.
PDF_DEMANDE_DELAI_MAX_S = 20 * 60
MSG_DEMANDE_SANS_REPONSE = (
    "La génération du PDF n'a pas abouti en 20 minutes (tâche interrompue). "
    "Relancez-la.")


def pdf_demande_cache_key(devis_id, demande):
    return f'{PDF_JOB_CACHE_PREFIX}{devis_id}:demande:{demande}'


def ouvrir_demande_pdf_devis(devis, pdf_options):
    """Consigne une demande de rendu (``pending``) et en fait la DERNIÈRE."""
    import uuid
    from django.core.cache import cache
    from django.utils import timezone

    demande = uuid.uuid4().hex
    entree = {'company_id': devis.company_id, 'devis_id': devis.pk,
              'demande': demande, 'status': 'pending',
              'options': pdf_options, 'at': timezone.now().isoformat()}
    cache.set(pdf_demande_cache_key(devis.pk, demande), entree,
              PDF_JOB_CACHE_TTL)
    cache.set(pdf_job_cache_key(devis.pk), entree, PDF_JOB_CACHE_TTL)
    return demande


def _clore_demande_pdf_devis(devis_id, demande, statut, erreur=None):
    """Clôt UNE demande (``done``/``error``) ; ne touche jamais aux autres."""
    from django.core.cache import cache
    from django.utils import timezone

    cle = pdf_demande_cache_key(devis_id, demande)
    entree = cache.get(cle) or {'company_id': _societe_du_devis(devis_id),
                                'devis_id': devis_id, 'demande': demande}
    entree.update(status=statut, at=timezone.now().isoformat(),
                  error=None if erreur is None else str(erreur))
    cache.set(cle, entree, PDF_JOB_CACHE_TTL)


def _terminer_demande(devis_id, demande):
    """Rendu réussi (ou saut d'idempotence) : clôt la demande, purge l'échec."""
    if demande:
        _clore_demande_pdf_devis(devis_id, demande, 'done')
    oublier_echec_pdf_devis(devis_id)


def _entree_de_la_societe(entree, company_id):
    """Défense en profondeur : jamais l'état d'une AUTRE société."""
    entree = entree if isinstance(entree, dict) else {}
    return entree if entree.get('company_id') in (None, company_id) else {}


def _entree_demande(devis, demande=None):
    """L'entrée de la demande nommée, sinon celle de la DERNIÈRE demande."""
    from django.core.cache import cache

    job = _entree_de_la_societe(
        cache.get(pdf_job_cache_key(devis.pk)), devis.company_id)
    demande = demande or job.get('demande')
    if not demande:
        return job, {}
    return job, _entree_de_la_societe(
        cache.get(pdf_demande_cache_key(devis.pk, demande)), devis.company_id)


def statut_pdf_devis(job, entree, fichier_present, maintenant):
    """Fonction pure : ``(statut, erreur, date)`` servis par ``etat-pdf``.

    ``entree`` = la demande suivie (vide si aucune) ; ``job`` = la clé
    historique (échec consigné par une tâche d'avant ce correctif)."""
    from datetime import datetime
    if entree.get('demande'):
        statut = entree.get('status')
        if statut == 'done':
            return 'pret', None, None
        if statut == 'error':
            return 'echec', entree.get('error'), entree.get('at')
        try:
            age = (maintenant - datetime.fromisoformat(entree['at'])).total_seconds()
        except (KeyError, TypeError, ValueError):
            age = 0
        if age > PDF_DEMANDE_DELAI_MAX_S:
            return 'echec', MSG_DEMANDE_SANS_REPONSE, entree.get('at')
        return 'en_cours', None, None
    # Aucune demande suivie : comportement WIR217 (le fichier l'emporte sur un
    # échec plus ancien).
    if fichier_present:
        return 'pret', None, None
    if job.get('status') == 'error':
        return 'echec', job.get('error'), job.get('at')
    return 'en_cours', None, None


def etat_pdf_devis(devis, demande=None):
    """État servi par ``etat-pdf`` pour ``devis`` (scopé société)."""
    from django.utils import timezone
    job, entree = _entree_demande(devis, demande)
    return statut_pdf_devis(job, entree, bool(devis.fichier_pdf), timezone.now())


def options_demande_pdf_devis(devis, demande):
    """Options de la demande ``demande`` (``None`` si inconnue / expirée)."""
    if not demande:
        return None
    _job, entree = _entree_demande(devis, demande)
    options = entree.get('options')
    return options if isinstance(options, dict) else None


def _signaler_pdf_genere(obj_id, kind='devis', user_id=None):
    """ADEV22/ASOC8 — émet ``document_pdf_generated`` APRÈS le rendu réussi
    (devis ou facture), au nom du demandeur ``user_id`` s'il est passé ;
    best-effort (un journal raté n'invalide pas un PDF rendu)."""
    try:
        from django.contrib.auth import get_user_model
        from core.events import document_pdf_generated
        from .models import Devis, Facture
        model = Facture if kind == 'facture' else Devis
        obj = model.objects.filter(pk=obj_id).first()
        acteur = {} if user_id is None else {
            'user': get_user_model().objects.filter(pk=user_id).first()}
        if obj is not None:
            document_pdf_generated.send(
                sender=model, instance=obj, kind=kind, **acteur)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('ADEV22 : audit PDF %s ignoré (%s)', kind, obj_id)


@shared_task(
    bind=True,
    name='ventes.generate_devis_pdf',
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def task_generate_devis_pdf(self, devis_id, pdf_options=None, demande=None):
    """Generate the quote PDF for a Devis and store in MinIO. Retries on failure.

    Uses the premium quote engine when USE_PREMIUM_QUOTE_ENGINE is on (default),
    otherwise falls back to the legacy ventes WeasyPrint generator. Invoices are
    unaffected. pdf_options picks the simulator format (full premium 3 or 4 pages,
    one-page, monthly-chart / devis-final modifiers); the legacy fallback
    ignores it.

    QJR201 (31/08/2026) — CE CHEMIN N'A PAS DE CHAÎNE MONNAIE À LUI : il appelle
    ``generate_premium_devis_pdf``, donc ``build_quote_data``, donc le noyau —
    et hérite sans recâblage de la règle QF9 rapatriée par QJR200. Ce chemin
    ASYNCHRONE (et la variante « PDF joint à l'email ») n'avait jamais été
    exercé ; ``tests/test_qjr201_chaine_aval_panier`` le fait désormais.

    R1-02/R1-03 — ``demande`` (posé par ``generer-pdf``) : la tâche clôt CETTE
    demande (``done`` au rendu ou au saut d'idempotence, ``error`` à l'échec
    définitif), jamais une autre.
    """
    try:
        from django.conf import settings
        # Lot 69 — l'étude d'un brouillon est à jour (ou retirée) avant le rendu.
        from .domain.etudes_revision import assurer_etudes_a_jour
        from .models import Devis
        assurer_etudes_a_jour(Devis.objects.filter(pk=devis_id).first())
        # ERR35 — idempotence sous acks_late + retry. La même tâche (mêmes
        # pdf_options) peut être ré-exécutée si le worker crashe APRÈS l'upload
        # MinIO mais AVANT l'ack ; on consigne la signature de contenu
        # (devis + pdf_options) la première fois et, si une ré-exécution
        # identique retrouve son PDF déjà présent dans MinIO, on le réutilise
        # tel quel — pas de re-rendu, pas de ré-écriture de fichier_pdf — ce qui
        # supprime la course sur l'écriture. Un appel avec d'AUTRES pdf_options
        # (autre format) ne correspond pas à la signature et re-rend normalement.
        # N'affecte que la voie premium.
        if getattr(settings, 'USE_PREMIUM_QUOTE_ENGINE', True):
            cached = _idempotent_cached_key(devis_id, pdf_options)
            if cached is not None:
                logger.info('task_generate_devis_pdf SKIP (déjà rendu): %s',
                            cached)
                _terminer_demande(devis_id, demande)
                return cached
            from .quote_engine import generate_premium_devis_pdf
            key = generate_premium_devis_pdf(devis_id, pdf_options)
            _remember_render(devis_id, pdf_options, key)
        else:
            from .utils.pdf import generate_devis_pdf
            key = generate_devis_pdf(devis_id)
        logger.info('task_generate_devis_pdf OK: %s', key)
        # ADEV22 (C-ADEV-028) — l'entrée d'audit « PDF devis généré » est
        # écrite au RENDU réussi (plus à la demande ``generer-pdf``).
        _signaler_pdf_genere(devis_id)
        # WIR217 — un rendu réussi PURGE l'échec précédent : un « Réessayer »
        # qui aboutit ne doit pas laisser l'écran en échec pendant 24 h.
        _terminer_demande(devis_id, demande)
        return key
    except Exception as exc:
        logger.error('task_generate_devis_pdf failed devis_id=%s: %s', devis_id, exc)
        # WIR217 — n'annoncer l'échec que lorsqu'il est DÉFINITIF : tant qu'un
        # retry reste, la génération est encore « en cours » pour l'utilisateur.
        if self.request.retries >= (self.max_retries or 0):
            consigner_echec_pdf_devis(devis_id, exc, demande=demande)
            raise
        raise self.retry(exc=exc, countdown=2 ** self.request.retries * 30)


# Queue `interactive` (même worker que les rendus PDF à la demande) : déclarée
# sur la tâche, la table CELERY_TASK_ROUTES vivant dans un fichier ≥ 2 000 lignes.
@shared_task(name='ventes.rendre_pdf_signe', acks_late=True,
             queue='interactive')
def task_rendre_pdf_signe(devis_id, user_id=None, envoyer_confirmation=False,
                          jeton=''):
    """ERR-ACCEPTATION-PDF-SIGNE-SYNCHRONE — l'exemplaire SIGNÉ rendu hors de
    la requête d'acceptation (mis en file après le commit), puis la
    confirmation (exemplaire joint). Sceau re-vérifié, idempotente, aucun
    statut écrit (règle #4) : voir ``domain/pdf_signe.py``."""
    from .domain.pdf_signe import rendre_pdf_signe
    return rendre_pdf_signe(devis_id, user_id=user_id,
                            envoyer_confirmation=envoyer_confirmation,
                            jeton=jeton)


# QG2/PVFRESH — le format « une page » est le SEUL que le moteur accepte pour
# N'IMPORTE QUEL devis : la règle dure de ``quote_engine.builder`` refuse
# (``ValueError``) de bâtir le format « full » d'un devis dont aucune option ne
# porte d'onduleur — cas parfaitement banal (devis de structure, d'accessoires,
# de pompage…). Il sert donc de format de CALCUL de repli pour l'empreinte de
# contenu, JAMAIS de format de rendu : ``pdf_options`` reste intégralement dans
# ``_render_signature``, donc deux formats demandés gardent deux signatures
# distinctes même quand leur composante « contenu » est calculée pareil.
_FORMAT_EMPREINTE_DE_REPLI = 'onepage'


def _options_empreinte_de_repli(pdf_options):
    """Les mêmes options, ramenées au seul format que le moteur bâtit toujours."""
    from .quote_engine import clean_pdf_options
    options = clean_pdf_options(pdf_options)
    options['pdf_mode'] = _FORMAT_EMPREINTE_DE_REPLI
    return options


# Champs qui décrivent le RÉSULTAT d'un rendu, pas le contenu du devis : ils
# sont ÉCRITS par le moteur (clé MinIO, empreinte + options du dernier rendu).
# Les exclure du repli brut ci-dessous est sans danger — une DENYLIST de sorties
# ne peut que faire re-rendre pour rien, jamais masquer une édition ; c'est une
# ALLOWLIST de champs de contenu qui pourrait en oublier un (le défaut PVFRESH).
_CHAMPS_DE_RENDU = ('fichier_pdf', 'pdf_render_meta')


def _empreinte_brute(devis):
    """Repli TOTAL : empreinte de l'état STOCKÉ du devis et de ses lignes.

    Dernier recours quand l'empreinte de rendu partagée est indisponible (dict
    de rendu non sérialisable → ``empreinte_donnees_pdf`` rend ``None``). Elle
    sérialise TOUS les champs concrets du devis et de ses lignes
    (``django.core.serializers``), moins ``_CHAMPS_DE_RENDU`` — aucune liste de
    champs de CONTENU écrite à la main, donc rien à « oublier » : c'est
    exactement le défaut PVFRESH (``roof_layout`` absent d'une liste manuelle)
    qu'on refuse de réintroduire ici. ``roof_layout``, ``etude_params`` et
    ``updated_at`` (``auto_now``) en font partie.

    Plus GROSSIÈRE que l'empreinte de rendu : elle peut faire RATER le cache
    sans que le PDF change (on re-rend pour rien, coût pur) — jamais l'inverse
    (servir un PDF périmé). C'est le seul sens de dégradation acceptable.
    """
    import hashlib
    import json
    from django.core import serializers
    lignes = json.loads(serializers.serialize(
        'json', [devis, *devis.lignes.order_by('pk')]))
    for entree in lignes:
        for champ in _CHAMPS_DE_RENDU:
            entree.get('fields', {}).pop(champ, None)
    blob = json.dumps(lignes, sort_keys=True, default=str)
    return 'repli:' + hashlib.sha256(blob.encode('utf-8')).hexdigest()


def _content_version(devis_id, pdf_options=None):
    """QG2 — Empreinte du CONTENU d'un devis (lignes + totaux + méta + calepinage).

    Le cache d'idempotence du rendu était keyé sur (devis_id, pdf_options)
    uniquement : après une édition « Éditer », les MÊMES options renvoyaient
    l'ANCIEN PDF depuis MinIO (contenu périmé). On intègre donc une empreinte
    du contenu à la signature de rendu : au moindre changement de lignes, de
    remise/TVA globale, de version ou de statut, l'empreinte change → le cache
    « rate » → le PDF est re-rendu ; à contenu identique, l'empreinte est
    stable → le cache reste bénéfique (pas de re-rendu inutile).

    PVFRESH (résidu, fondateur 19/08/2026) — cette empreinte lisait les
    champs du devis à la main (``.values(...)``) et OUBLIAIT
    ``roof_layout`` : un calepinage rejoué SANS toucher une ligne ne
    changeait donc pas l'empreinte Celery, alors qu'il change bien le PDF
    rendu (PVUNI : le kWc/production servis suivent le calepinage en repli, et
    ``layout_stale`` dépend de son compte de panneaux). Plutôt qu'ajouter
    ``roof_layout`` à la main ici — une DEUXIÈME dérivation qui pourrait
    encore diverger de celle utilisée pour SERVIR le PDF — on réutilise
    l'EXACTE empreinte PVFRESH (``quote_engine.empreinte_donnees_pdf`` sur
    ``build_quote_data``, celle-là même persistée dans
    ``Devis.pdf_render_meta`` par ``cle_pdf_a_jour``). Tâche Celery et vues
    jugent donc désormais la fraîcheur d'un devis avec la MÊME fonction,
    jamais une seconde implémentation.

    RVCEL2 (CI rouge de PR #538) — ce partage était posé sous un
    ``except Exception: return ''`` : le moteur refuse le format « full » d'un
    devis SANS onduleur (règle dure), l'erreur était avalée, l'empreinte
    devenait la CONSTANTE ``''`` et le cache de rendu redevenait keyé sur les
    seules options — c'est-à-dire EXACTEMENT le bug du PDF périmé que QG2
    existe pour empêcher, en silence et pour toujours. Ce repli muet est
    supprimé :

    * refus déclaré du moteur (``ValueError``) → on rebâtit l'empreinte au
      format « une page », que le moteur accepte pour tout devis. MÊME
      dérivation partagée, juste le format de calcul qui dégrade ;
    * dict de rendu non sérialisable (``empreinte_donnees_pdf`` → ``None``)
      → repli ``_empreinte_brute``, qui VARIE toujours avec le contenu ;
    * toute autre erreur → elle REMONTE, bruyamment. Les appelants
      (``_idempotent_cached_key``/``_remember_render``) la traitent déjà comme
      « pas de cache » → le PDF est re-rendu. Jamais servi périmé.

    L'empreinte n'est donc JAMAIS vide pour un devis existant."""
    from .models import Devis
    from .quote_engine import build_quote_data, empreinte_donnees_pdf

    devis = Devis.objects.filter(pk=devis_id).first()
    if devis is None:
        # Devis disparu : il n'y a pas de contenu à empreindre. Ce n'est pas un
        # échec avalé — l'id du devis reste dans la signature.
        return ''

    try:
        empreinte = empreinte_donnees_pdf(build_quote_data(devis, pdf_options))
    except ValueError as refus:
        # SEUL cas toléré : le refus DÉCLARÉ du moteur (une option sans
        # onduleur ne se rend pas en « full »). On le journalise et on
        # recalcule au format que le moteur bâtit toujours ; si celui-là échoue
        # aussi, l'erreur remonte.
        logger.warning(
            '_content_version: format demandé refusé par le moteur pour le '
            'devis %s (%s) — empreinte recalculée au format « %s ».',
            devis_id, refus, _FORMAT_EMPREINTE_DE_REPLI)
        empreinte = empreinte_donnees_pdf(
            build_quote_data(devis, _options_empreinte_de_repli(pdf_options)))

    if empreinte:
        return empreinte

    logger.error(
        '_content_version: empreinte de rendu indisponible pour le devis %s '
        '(données non sérialisables) — repli sur l\'état stocké : le cache de '
        'rendu peut rater, il ne peut pas servir un PDF périmé.', devis_id)
    return _empreinte_brute(devis)


def _render_signature(devis_id, pdf_options):
    """Signature stable (devis + CONTENU + options de format) d'un rendu.

    QG2 — inclut l'empreinte du contenu (`_content_version`) pour qu'une
    édition (lignes, méta, OU calepinage — PVFRESH) invalide le cache de
    rendu tout en gardant le bénéfice du cache à contenu inchangé."""
    import hashlib
    import json
    payload = json.dumps(
        {'devis': devis_id,
         'content': _content_version(devis_id, pdf_options),
         # APDF18 — ``langue_sortie`` sort des options brutes : la langue
         # entre UNE fois, RÉSOLUE, sous ``langue`` ci-dessous. Sinon un rendu
         # auto-résolu en FR (option absente/None) et un FR explicite — le
         # même document — auraient deux clés de cache.
         'opts': {k: v for k, v in (pdf_options or {}).items()
                  if k != 'langue_sortie'},
         # APDF18 (C-APDF-003) — la langue RÉSOLUE du document : un rendu
         # FR puis AR du même devis (client passé en arabe, ou ?langue=)
         # ne ressert jamais le PDF de l'autre langue.
         'langue': _langue_resolue(devis_id, pdf_options)},
        sort_keys=True, default=str)
    return 'devis-pdf:' + hashlib.sha256(payload.encode()).hexdigest()


def _langue_resolue(devis_id, pdf_options):
    """APDF18 — la langue que le moteur rendra : ``langue_sortie``
    explicite, sinon celle du client / repli société (même résolveur que
    ``build_quote_data``, APDF7)."""
    explicite = (pdf_options or {}).get('langue_sortie')
    if explicite:
        return explicite
    from apps.parametres.i18n_resolver import resolve_langue_sortie
    from .models import Devis
    devis = (Devis.objects.select_related('client', 'company')
             .filter(pk=devis_id).first())
    if devis is None:
        return 'fr'
    return resolve_langue_sortie(client=devis.client, company=devis.company)


def _idempotent_cached_key(devis_id, pdf_options):
    """Clé MinIO déjà rendue pour cette signature SI le PDF existe encore.

    Renvoie la clé réutilisable (skip du re-rendu) ou None (rendu requis).
    Best-effort : toute erreur de cache/MinIO retombe sur un rendu normal.

    R1-02/R1-03 — la clé MinIO d'un devis est la MÊME pour tous les formats
    (``builder._pdf_key``) : un rendu « une page » ÉCRASE l'objet du rendu
    « complet ». La signature seule ne prouvait donc pas que l'objet contient
    encore CE rendu — le saut servait l'autre format. On ne saute plus que si
    le devis pointe toujours sur cette clé avec la MÊME trace de rendu
    (``pdf_render_meta`` : empreinte + options) qu'au moment du rendu mémorisé,
    c'est-à-dire si aucun autre rendu n'a réécrit l'objet depuis.
    """
    try:
        from django.core.cache import cache
        from .models import Devis
        memo = cache.get(_render_signature(devis_id, pdf_options))
        if not isinstance(memo, dict) or not memo.get('cle'):
            return None
        actuel = (Devis.objects.filter(pk=devis_id)
                  .values('fichier_pdf', 'pdf_render_meta').first()) or {}
        if (actuel.get('fichier_pdf') == memo['cle']
                and actuel.get('pdf_render_meta') == memo.get('meta')
                and _pdf_exists(memo['cle'])):
            return memo['cle']
    except Exception:
        logger.warning("tasks._idempotent_cached_key : erreur ignorée (mode dégradé)", exc_info=True)
    return None


def _remember_render(devis_id, pdf_options, key):
    """Mémorise la clé rendue ET la trace de rendu persistée (best-effort, 1 h)."""
    try:
        from django.core.cache import cache
        from .models import Devis
        meta = (Devis.objects.filter(pk=devis_id)
                .values_list('pdf_render_meta', flat=True).first())
        cache.set(_render_signature(devis_id, pdf_options),
                  {'cle': key, 'meta': meta}, 3600)
    except Exception:
        logger.warning("tasks._remember_render : erreur ignorée (mode dégradé)", exc_info=True)


def _pdf_exists(key):
    """True si l'objet PDF existe déjà dans MinIO (best-effort, sans lever)."""
    try:
        from django.conf import settings
        from .utils.minio_client import get_minio_client
        get_minio_client().head_object(
            Bucket=settings.MINIO_BUCKET_PDF, Key=key)
        return True
    except Exception:
        logger.warning("tasks._pdf_exists : erreur ignorée (mode dégradé)", exc_info=True)
        return False


@shared_task(
    bind=True,
    name='ventes.generate_facture_pdf',
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def task_generate_facture_pdf(self, facture_id, user_id=None):
    """Generate PDF for Facture and store in MinIO. Retries on failure."""
    try:
        from .utils.pdf import generate_facture_pdf
        key = generate_facture_pdf(facture_id)
        logger.info('task_generate_facture_pdf OK: %s', key)
        _signaler_pdf_genere(facture_id, 'facture', user_id)  # ASOC8
        return key
    except Exception as exc:
        logger.error('task_generate_facture_pdf failed facture_id=%s: %s', facture_id, exc)
        raise self.retry(exc=exc, countdown=2 ** self.request.retries * 30)


# ── SCA41 — export xlsx asynchrone (pilote de NTPLT29/30) ───────────────────
# Cache : durée de vie d'un job d'export (état + clé MinIO + société), sous une
# clé opaque (id de tâche). Le endpoint de statut vérifie la société stockée
# AVANT de renvoyer quoi que ce soit (jamais d'accès inter-tenant).
EXPORT_JOB_CACHE_PREFIX = 'ventes:export_job:'
EXPORT_JOB_CACHE_TTL = 24 * 3600  # 24 h


def export_job_cache_key(token):
    return f'{EXPORT_JOB_CACHE_PREFIX}{token}'


# ── PV74 — étude bankable ASYNCHRONE (simulation d'un devis) ────────────────
#
# ``run_bankable_study`` interroge PVGIS (productible + TMY) par pan de toiture :
# sur un toit à trois pans, c'est trois allers-retours réseau dans la requête du
# commercial — un slot gunicorn bloqué pendant des secondes, et un timeout au
# premier hoquet du réseau. La simulation part donc en Celery, EXACTEMENT sur le
# motif d'export asynchrone déjà en service dans cette app (SCA41,
# ``journal_view._maybe_async_export``) : un jeton opaque, l'état en cache scopé
# SOCIÉTÉ, et un endpoint de statut qui vérifie cette société avant de répondre.
#
# Ce que la tâche N'ÉCRIT PAS : le statut du devis, ses lignes, ses prix
# (règle #4). Elle ne pose QUE ``etude_params['simulation']``, chirurgicalement,
# via ``save(update_fields=['etude_params'])`` — le statut ne peut pas partir de
# là, même par accident.
SIMULATION_JOB_CACHE_PREFIX = 'ventes:simulation_job:'
SIMULATION_JOB_CACHE_TTL = 24 * 3600  # 24 h


def simulation_job_cache_key(token):
    return f'{SIMULATION_JOB_CACHE_PREFIX}{token}'


def zones_etude_du_devis(devis):
    """PV74 — les ZONES d'étude d'un devis : un pan de calepinage = une zone.

    La géométrie vient de ``roof_layout['_pans_geometry']`` (QJ21) — la seule
    source qui connaisse l'orientation RÉELLE de chaque pan ; le point GPS vient
    du LEAD (``gps_lat``/``gps_lng``), à défaut du repère posé dans l'outil 3D
    (``roof_layout['pin']``).

    ── F3 : LE REPÈRE D'AZIMUT, ET POURQUOI IL Y A UNE CONVERSION ICI ────────
    Cette fonction affirmait « l'azimut est déjà dans la convention PVGIS
    (0 = Sud) des deux côtés : aucune conversion ici ». C'ÉTAIT FAUX, et cher :
    ``_pans_geometry['azimut_deg']`` est produit par
    ``services.extract_roof_config`` à partir du ``facingAzimuthDeg`` du
    builder, c'est-à-dire l'azimut BOUSSOLE (180 = Sud). Passé tel quel à
    PVGIS, qui lit du 0 = Sud, un toit plein SUD était simulé plein NORD — et
    ce productible-là part au client (page publique et PDF de proposition).
    Le seul test qui aurait pu le voir écrivait son fixture à la main dans le
    repère PVGIS en l'appelant « Pan Sud », ce qui masquait exactement le bug.

    On convertit donc À LA LECTURE, avec la règle du builder lui-même
    (``roofPro11/prodWindow.ts`` : « jambe sud : aspect = azimut − 180 »).
    Depuis F3, ``azimut_deg`` ne publie plus qu'un seul repère — la boussole —
    quelle que soit la clé source du layout, donc cette conversion est
    inconditionnelle et sans ambiguïté. Azimut absent (devis automatique : rien
    n'a été mesuré) → ``None``, et PVGIS retombe sur le défaut déclaré par la
    société, jamais sur une orientation inventée.

    Rend ``[]`` quand le devis n'a aucun pan exploitable — l'appelant refuse
    alors la simulation plutôt que de lancer une étude vide. Ne lève jamais :
    un pan illisible est ignoré, pas fatal.
    """
    from .services import _azimut_boussole_vers_aspect

    layout = getattr(devis, 'roof_layout', None)
    if not isinstance(layout, dict):
        return []

    lat = lon = None
    lead = getattr(devis, 'lead', None)
    if lead is not None:
        lat = getattr(lead, 'gps_lat', None)
        lon = getattr(lead, 'gps_lng', None)
    if lat is None or lon is None:
        pin = layout.get('pin')
        if isinstance(pin, dict):
            lat = pin.get('lat') if lat is None else lat
            lon = pin.get('lng') if lon is None else lon

    def _f(valeur):
        try:
            return float(valeur)
        except (TypeError, ValueError):
            return None

    zones = []
    for index, pan in enumerate(layout.get('_pans_geometry') or [], start=1):
        if not isinstance(pan, dict):
            continue
        kwc = _f(pan.get('kwc'))
        if not kwc:
            continue
        zones.append({
            'label': str(pan.get('label') or 'Pan %d' % index),
            'lat': _f(lat),
            'lon': _f(lon),
            'tilt': _f(pan.get('inclinaison_deg')),
            # BOUSSOLE (stocké) → PVGIS (attendu). Voir F3 dans la docstring.
            'azimuth': _azimut_boussole_vers_aspect(pan.get('azimut_deg')),
            'kwc': kwc,
        })
    return zones


def _empreinte_simulation(simulation):
    """ADEV108 — la simulation sans son horodatage de calcul (JSON trié)."""
    import json

    from django.core.serializers.json import DjangoJSONEncoder
    return json.dumps({k: v for k, v in (simulation or {}).items() if k != 'computed_at'},
                      sort_keys=True, cls=DjangoJSONEncoder)


def ranger_simulation(devis_id, simulation, user_id=None):
    """PV74 — range la simulation dans ``etude_params['simulation']``, et RIEN
    d'autre.

    Mise à jour CHIRURGICALE : les autres clés d'étude (autoconsommation,
    payback, pompe, toiture…) sont relues et réécrites telles quelles, et
    ``update_fields`` se limite à ``etude_params`` — le STATUT ne peut donc pas
    bouger depuis ce chemin (règle #4). Rend le devis rafraîchi, ou ``None``
    s'il a disparu entre-temps.

    ADEV108 — sur un ENVOYÉ, une simulation qui CHANGE (hors ``computed_at``)
    est tracée « corrigé après envoi — étude » au nom de ``user_id`` et avance
    le jeton d'édition, comme la conception électrique ; identique : rien.
    """
    from .domain.etude_schema import MOTEUR_SIMULATION, appliquer
    from .models import Devis

    devis = Devis.objects.filter(pk=devis_id).first()
    if devis is None:
        return None
    avant = _empreinte_simulation((devis.etude_params or {}).get('simulation'))
    appliquer(devis, proprietaire=MOTEUR_SIMULATION, simulation=simulation)
    devis.save(update_fields=['etude_params'])
    if avant != _empreinte_simulation(devis.etude_params.get('simulation')):
        from django.contrib.auth import get_user_model

        from .domain.modifiabilite import _est_envoye, consigner_correction_apres_envoi
        from .domain.verrou_devis import toucher
        if _est_envoye(devis):
            user = get_user_model().objects.filter(pk=user_id).first() if user_id else None
            consigner_correction_apres_envoi(
                devis, user=user, objet='etude', resume='étude (simulation bancable)')
            toucher(devis)
    return devis


@shared_task(
    bind=True,
    name='ventes.simulate_bankable_study',
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def task_simulate_bankable_study(self, devis_id, company_id, token,
                                 force_refresh=False, user_id=None):
    """PV74 — exécute l'étude bankable d'un devis HORS requête et la range.

    Met à jour l'état du job en cache (``pending`` → ``ready``/``error``),
    scopé société comme l'export asynchrone (SCA41). Réutilise
    ``etude.run_bankable_study`` tel quel : le contenu de l'étude est
    STRICTEMENT celui du calcul synchrone (aucune seconde source de vérité).

    ``force_refresh`` traverse jusqu'aux fetchers PVGIS (PV73) : sans lui, deux
    simulations du même toit ne coûtent qu'un seul aller-retour réseau.
    """
    from django.core.cache import cache

    from .etude import run_bankable_study
    from .models import Devis

    ckey = simulation_job_cache_key(token)
    try:
        devis = Devis.objects.filter(pk=devis_id,
                                     company_id=company_id).first()
        if devis is None:
            # Devis supprimé (ou d'une autre société) : ÉCHEC net, jamais un
            # retry — réessayer ne le fera pas réapparaître.
            cache.set(ckey, {'company_id': company_id, 'devis_id': devis_id,
                             'status': 'error', 'error': 'Devis introuvable.'},
                      SIMULATION_JOB_CACHE_TTL)
            logger.error('task_simulate_bankable_study: devis %s introuvable '
                         '(société %s)', devis_id, company_id)
            return None

        simulation = run_bankable_study(
            devis, zones=zones_etude_du_devis(devis),
            force_refresh=bool(force_refresh))
        ranger_simulation(devis.pk, simulation, user_id=user_id)

        cache.set(ckey, {
            'company_id': company_id, 'devis_id': devis_id,
            'status': 'ready', 'version': simulation.get('version'),
            'computed_at': simulation.get('computed_at'),
        }, SIMULATION_JOB_CACHE_TTL)
        logger.info('task_simulate_bankable_study OK: devis %s (%d zone(s))',
                    devis_id, len(simulation.get('zones') or []))
        return token
    except Exception as exc:
        cache.set(ckey, {'company_id': company_id, 'devis_id': devis_id,
                         'status': 'error', 'error': str(exc)},
                  SIMULATION_JOB_CACHE_TTL)
        logger.error('task_simulate_bankable_study failed devis=%s: %s',
                     devis_id, exc)
        raise self.retry(exc=exc, countdown=2 ** self.request.retries * 30)


# ── PVSYNC — resynchronisation des devis après un changement de référence ────
#
# Déclenchée par ``core.events.produit_modifie`` (émis par le viewset produit du
# Stock) via ``ventes.services.on_produit_modifie``, APRÈS commit.
#
# Volontairement SANS ``bind``/``retry``, à la différence des tâches PDF
# voisines : le service qui l'appelle sait la rejouer EN LIGNE quand le courtier
# est injoignable, et un ``self.retry`` levé hors worker ferait échouer ce repli.
# La sécurité vient d'ailleurs — l'opération est IDEMPOTENTE (rejouer le même
# événement ne modifie plus rien, cf. ``resynchroniser_devis_pour_produit``),
# donc une livraison at-least-once est sans danger.
@shared_task(
    name='ventes.resync_devis_apres_produit_modifie',
    acks_late=True,
)
def task_resync_devis_apres_produit_modifie(produit_id, company_id, champs,
                                            user_id=None):
    """Recale les devis brouillon/envoyé qui portent le produit ``produit_id``.

    Ne prend que des PK (jamais des instances) : le message survit à la file et
    à un rejeu, et le produit est RELU en base — donc jamais un objet figé au
    moment de l'émission.

    No-op silencieux si le produit ou la société a disparu entre-temps (ne
    JAMAIS relancer : réessayer ne les fera pas réapparaître).
    """
    from authentication.models import Company

    from apps.stock.selectors import produits_qs  # ADEV56

    from .services import resynchroniser_devis_pour_produit

    company = Company.objects.filter(pk=company_id).first()
    produit = produits_qs().filter(pk=produit_id).first()
    if company is None or produit is None:
        logger.info('task_resync_devis_apres_produit_modifie: produit %s / '
                    'société %s introuvable — rien à faire.',
                    produit_id, company_id)
        return None

    utilisateur = None
    if user_id:
        from django.contrib.auth import get_user_model
        utilisateur = get_user_model().objects.filter(pk=user_id).first()

    resultat = resynchroniser_devis_pour_produit(
        produit=produit, company=company, champs=champs, user=utilisateur)
    logger.info('task_resync_devis_apres_produit_modifie OK: produit=%s '
                'devis=%s lignes=%s', produit_id,
                resultat['devis_touches'], resultat['lignes_modifiees'])
    return resultat


@shared_task(
    bind=True,
    name='ventes.build_async_export',
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def task_build_async_export(self, company_id, layout, debut_iso, fin_iso, token):
    """SCA41 — construit un export xlsx volumineux HORS requête et le stocke
    dans MinIO sous une clé préfixée société (motif ERR75). Met à jour l'état
    du job en cache (``pending`` → ``ready``/``error``). Réutilise le builder
    synchrone → octets STRICTEMENT identiques à l'export in-request.

    Le futur ``BackgroundJob`` générique (NTPLT29/30) remplacera cette tâche en
    conservant la même signature de sortie (clé MinIO + nom de fichier)."""
    from datetime import date
    from celery.exceptions import SoftTimeLimitExceeded
    from django.core.cache import cache
    from django.conf import settings
    from .exports import build_export_xlsx_bytes, export_object_key
    from .utils.minio_client import get_minio_client

    ckey = export_job_cache_key(token)
    try:
        debut = date.fromisoformat(debut_iso)
        fin = date.fromisoformat(fin_iso)
        content, filename = build_export_xlsx_bytes(
            company_id, layout, debut, fin)
        key = export_object_key(company_id, layout, debut, fin, token)
        client = get_minio_client()
        client.put_object(
            Bucket=settings.MINIO_BUCKET_PDF,
            Key=key,
            Body=content,
            ContentType=('application/vnd.openxmlformats-officedocument'
                         '.spreadsheetml.sheet'),
        )
        job = cache.get(ckey) or {}
        job.update({'company_id': company_id, 'layout': layout,
                    'status': 'ready', 'key': key, 'filename': filename})
        cache.set(ckey, job, EXPORT_JOB_CACHE_TTL)
        logger.info('task_build_async_export OK: %s', key)
        return key
    except SoftTimeLimitExceeded:
        # ACEL66 — limite douce : travail « error », AUCUNE relance.
        job = cache.get(ckey) or {}
        job.update({'company_id': company_id, 'layout': layout,
                    'status': 'error', 'error': 'limite de temps dépassée'})
        cache.set(ckey, job, EXPORT_JOB_CACHE_TTL)
        logger.error('task_build_async_export limite douce company=%s', company_id)
        raise
    except Exception as exc:
        job = cache.get(ckey) or {}
        job.update({'company_id': company_id, 'layout': layout,
                    'status': 'error', 'error': str(exc)})
        cache.set(ckey, job, EXPORT_JOB_CACHE_TTL)
        logger.error('task_build_async_export failed company=%s layout=%s: %s',
                     company_id, layout, exc)
        raise self.retry(exc=exc, countdown=2 ** self.request.retries * 30)


# ── AUTO-PIPELINE (ordre fondateur 26/08/2026) ──────────────────────────────
# « si le client dessine son toit dans le tunnel, une fois que le lead arrive
# dans notre ERP ça crée automatiquement le devis automatique. »
#
# POURQUOI UNE TÂCHE, ET PAS UN APPEL DIRECT DANS LE WEBHOOK : le webhook du
# site est une surface PUBLIQUE, son temps de réponse est un engagement envers
# le Worker Cloudflare qui l'appelle. Le dimensionnement + la composition +
# l'étude horaire se comptent en SECONDES : les jouer dans la requête ferait
# payer au visiteur (et au Worker) le prix d'un travail qui ne l'intéresse pas.
# Le webhook se contente donc de mettre en file et rend la main.
#
# AUCUN RETRY : le service est idempotent par construction (un lead, un devis
# — garde d'existence + dedup en base), mais un echec ici n'est pas une perte
# de donnee : le lead est enregistre, complet, et le commercial garde le
# chemin manuel. Reessayer en boucle une composition qui echoue (catalogue
# incomplet, marque epinglee absente) ne ferait que bruler des workers.

@shared_task(name='ventes.devis_automatique_depuis_lead')
def task_devis_automatique_depuis_lead(lead_id, company_id):
    """Cree le devis brouillon d'un lead du tunnel, cale sur son trace de toit.

    Toute la decision (reglage de societe, idempotence, portes de donnee) vit
    dans ``services.creer_devis_automatique_depuis_lead`` : cette enveloppe ne
    fait que la sortir de la requete HTTP.
    """
    from .services import creer_devis_automatique_depuis_lead

    devis = creer_devis_automatique_depuis_lead(
        lead_id=lead_id, company_id=company_id)
    if devis is None:
        return None
    return devis.pk


# ── QA-COHERENCE — audit nocturne des invariants métier (04:15) ─────────────
# LECTURE SEULE sur le métier (calcul dans une transaction annulée, voir
# ``coherence.moteur``) ; seule la table d'audit ``ViolationCoherence`` est
# tenue à jour. Ne notifie QUE les NOUVELLES violations, aux admins de la
# société, via ``notify()`` — donc REPORTÉ aux heures de travail (N1/N4 :
# aucune notification la nuit). Aucune nouvelle violation → aucune
# notification. AUCUN RETRY : une passe ratée est rejouée la nuit suivante,
# et l'état persistant rend la passe idempotente.
# ERR-JPB-AUDIT-COHERENCE-TUE-180S — limites propres (les 120/180 s globaux sont prévus pour le PDF).
@shared_task(name='ventes.audit_coherence_nuit', soft_time_limit=1500,
             time_limit=1800)
def audit_coherence_nuit():
    from celery.exceptions import SoftTimeLimitExceeded

    from .coherence.moteur import run_audit
    from .coherence.notification import (
        notifier_nouvelles_violations, notifier_regles_sans_verdict)

    try:
        report = run_audit(persist=True)
    except SoftTimeLimitExceeded as exc:
        # ERR-JPB-AUDIT-COHERENCE-TUE-180S — passe interrompue : les nouvelles
        # violations déjà persistées sont notifiées (sinon, vues comme
        # « existantes » la nuit suivante, elles ne le seraient jamais).
        partiel = getattr(exc, 'rapport', None)
        if partiel is not None and partiel.new:
            notifier_nouvelles_violations(partiel)
        raise
    notifications = notifier_nouvelles_violations(report) if report.new \
        else 0
    # AMOT61 (C-AMOT-037) — une règle restée SANS VERDICT n'est plus muette :
    # digest aux admins (« N règles sans verdict ») APRÈS la persistance du
    # rapport, puis la tâche échoue de façon visible. La commande
    # ``audit_coherence`` garde, elle, son code de sortie 0 (qa-explorer).
    if report.rule_errors:
        notifications += notifier_regles_sans_verdict(report)
    resume = {
        'companies': len(report.companies),
        'checked': dict(report.checked),
        'violations': len(report.violations),
        'new': len(report.new),
        'resolved': report.resolved,
        'rule_errors': len(report.rule_errors),
        'notifications': notifications,
        'duration_s': round(report.duration_s, 1),
    }
    logger.info('audit_coherence_nuit : %s', resume)
    if report.rule_errors:
        raise RuntimeError(
            'audit_coherence_nuit : %d règle(s) sans verdict — %s'
            % (len({e.get('rule') for e in report.rule_errors}), resume))
    return resume


# ── ADEV139 (D-ACAL-97) — relance de la conception rangée, hors requête ─────
# Mise en file par les abonnés de ``lead_entrees_modifiees`` / ``pose_enregistree``
# (``conception/receivers.py``, dédupliquée par porteur) et par le filet
# d'empreinte de la lecture ; jamais périodique (aucune entrée de beat). AUCUN
# RETRY : ``relancer`` est idempotent (empreinte égale ⇒ rien n'est écrit) et
# une relance ratée est rattrapée par le filet à la prochaine lecture.
@shared_task(name='ventes.relancer_conception', acks_late=True, soft_time_limit=300, time_limit=360)
def task_relancer_conception(company_id, lead_id=None, calepinage_id=None, origine='lead_entrees_modifiees',
                             champs=None, empreinte_pose=None, jeton=None):
    """Recalcule la conception du porteur (lead, sinon calepinage sans lead)
    par l'écrivain unique ; ne prend que des identifiants, relus en base."""
    from .conception.receivers import executer_relance

    return executer_relance(company_id, lead_id=lead_id, calepinage_id=calepinage_id, origine=origine,
                            champs=champs, empreinte_pose=empreinte_pose, jeton=jeton)


# ADEV147 (relecture E4 M2) — les brouillons intacts d'un lead suivent sa
# conception après CHAQUE version rangée (tâche, devis demandé, remplissage) :
# mise en file après validation par ``conception/service.py``, une par lead ;
# jamais périodique, aucun retry (« Mettre à jour » reste offert).
@shared_task(name='ventes.suivre_la_conception', acks_late=True, soft_time_limit=300, time_limit=360)
def task_suivre_la_conception(company_id, lead_id):
    """Réaligne les brouillons non retouchés du lead sur sa version courante."""
    from .conception.receivers import executer_suivi

    return executer_suivi(company_id, lead_id)


# Fondateur 04/12/2026 (D1) — l'écrêtage de l'onduleur VENDU, simulé à blanc sur
# le calepinage du devis (``domain/ecretage_onduleur``) : mis en file après un
# changement de lignes (``etudes._quatre_etudes``) ou une simulation enregistrée
# (``receivers``, ``calepinage_simule``). Aucun retry : l'empreinte empêche de
# servir un bloc périmé, et la commande ``calculer_ecretage_onduleur`` rattrape.
@shared_task(name='ventes.calculer_ecretage_onduleur', acks_late=True,
             soft_time_limit=600, time_limit=660)
def task_calculer_ecretage_onduleur(devis_id, company_id):
    """Calcule et range ``etude_params.onduleur_ecretage`` du devis."""
    from .domain.ecretage_onduleur import executer

    bloc = executer(devis_id, company_id)
    return bool(bloc)


# Lot 69 (reviser-rapide) — les études d'une révision, hors de la requête
# « Réviser » (``domain/etudes_revision``). Aucun retry : un échec est dit dans
# l'historique du devis, et l'envoi ou l'enregistrement suivant recalcule.
@shared_task(name='ventes.calculer_etudes_revision', acks_late=True,
             soft_time_limit=600, time_limit=660)
def task_calculer_etudes_revision(devis_id, company_id, forcer=True):
    """Vérifie puis range les études de la nouvelle version d'un devis."""
    from .domain.etudes_revision import executer

    return executer(devis_id, company_id, forcer)
