"""Rappels posés par l'utilisateur (reference/donnees.md §2.13, invariant 19 ; regles.md « Les
sollicitations », rappels posés).

- Un rappel est à l'heure MURALE (`jour`, `heure`) ; ancré (`jour_prevu` ou `echeance` + un décalage
  de −7 à 0 jour), son `jour` suit l'ancre : recalculé quand elle bouge, `annule` quand elle s'efface.
- Au plus 5 rappels en attente par tâche, 100 par compte (vérifiés sous verrou).
- Tâche close, abandonnée ou supprimée → ses rappels en attente passent `annule`, même quand c'est un
  « Annuler » qui la referme (`faire_taire_les_closes`). L'occurrence suivante d'une série reprend les siens.
- Posé au plus une heure avant l'heure de la tâche (« 15 min avant »), il garde cet écart quand l'heure change.
- « Insister » : deux rappels de plus à +10 et +20 min, sans drapeau — c'est cet écart qui les
  reconnaît (même ancre). Retirer le premier, ou reporter la tâche, les fait taire.
- Posé hors de la fenêtre de la société, il sonnera quand même : le drapeau `hors_fenetre` le dit.

L'envoi (rappels dus, groupés par minute, `manque` au-delà de 2 h) est le balayage (TCH98).
"""
import datetime
from dataclasses import dataclass

from django.db import transaction
from django.db.models import Q
from django.http import Http404
from django.utils import timezone
from rest_framework import serializers

from apps.notifications.selectors import fenetre_notifications
from apps.taches.choix import AncreRappel, SourceRappel, StatutRappel, StatutTache
from apps.taches.entrees import MESSAGE_DATE, jour_dans_bornes, refus_etat
from apps.taches.models.gestes import GesteAnnulable
from apps.taches.models.rythme import ReglagesRythme
from apps.taches.models.taches import Rappel
from apps.taches.moteur.gabarits import format_duree, format_heure, format_jour
from apps.taches.selectors.base import rappels_de, taches_de
from apps.taches.services.gestes import enregistrer_geste, op_champ, op_creation

MAX_PAR_TACHE = 5
MAX_PAR_COMPTE = 100
DECALAGE_MIN, DECALAGE_MAX = -7, 0
STATUTS_CLOS = (StatutTache.FAIT, StatutTache.ANNULE)
ECART_INSISTANCE = datetime.timedelta(minutes=10)
AVANCE_LIEE = datetime.timedelta(hours=1)
INSISTANCES = 2  # 3 sonneries au plus, la première comprise


@dataclass(frozen=True)
class ResultatRappel:
    rappel: object
    hors_fenetre: bool
    question_titres: bool
    geste: object = None


def _heure(valeur):
    if isinstance(valeur, datetime.time):
        return valeur.replace(second=0, microsecond=0)
    try:
        return datetime.time.fromisoformat(str(valeur)).replace(second=0, microsecond=0)
    except ValueError:
        raise serializers.ValidationError({'heure': ['Heure attendue (HH:MM).']})


def _jour(valeur):
    if valeur is None or isinstance(valeur, datetime.date):
        return valeur
    try:
        jour = datetime.date.fromisoformat(str(valeur))
    except ValueError:
        raise serializers.ValidationError({'jour': [MESSAGE_DATE]})
    if not jour_dans_bornes(jour):
        raise serializers.ValidationError({'jour': [MESSAGE_DATE]})
    return jour


def _jour_du_rappel(tache, jour, ancre, decalage_jours):
    """Le jour du rappel : donné, ou ancre + décalage (−7 à 0)."""
    if ancre not in AncreRappel.values:
        raise serializers.ValidationError({'ancre': ['Valeur inconnue.']})
    if not ancre:
        if jour is None:
            raise serializers.ValidationError({'jour': ['Requis.']})
        return jour
    if not DECALAGE_MIN <= int(decalage_jours) <= DECALAGE_MAX:
        raise serializers.ValidationError({'decalage_jours': ['Entre -7 et 0.']})
    base = getattr(tache, ancre)
    if base is None:
        raise refus_etat({'ancre': ["Cette date n'est pas posée sur la tâche."]})  # état de la tâche : 409
    return base + datetime.timedelta(days=int(decalage_jours))


def est_hors_fenetre(company, jour, heure):
    """Vrai si la fenêtre des messages de la société est fermée à ce moment-là."""
    instant = timezone.make_aware(datetime.datetime.combine(jour, heure))
    return not fenetre_notifications(company, instant).ouverte


def _verrouiller_tache(acteur, tache):
    t = taches_de(acteur).select_for_update().filter(pk=getattr(tache, 'pk', tache)).first()
    if t is None:
        raise Http404('Introuvable.')
    if t.statut in STATUTS_CLOS:
        raise refus_etat({'rappel': ['Cette tâche est close.']})
    return t


def _verifier_plafonds(acteur, t, nouveaux=1):
    """≤ 5 en attente par tâche, ≤ 100 par compte. Le verrou des réglages du compte sérialise deux
    poses simultanées du même compte (la tâche, elle, est déjà verrouillée)."""
    reglages = (ReglagesRythme.objects.select_for_update()
                .filter(company_id=acteur.company_id, proprietaire=acteur).first())
    en_attente = rappels_de(acteur).filter(statut=StatutRappel.EN_ATTENTE)
    if en_attente.filter(tache=t).count() + nouveaux > MAX_PAR_TACHE:
        raise refus_etat({'rappel': [f'{MAX_PAR_TACHE} rappels au plus par tâche.']})
    if en_attente.count() + nouveaux > MAX_PAR_COMPTE:
        raise refus_etat({'rappel': [f'{MAX_PAR_COMPTE} rappels en attente au plus.']})
    return reglages


def _consigner(acteur, ops, collecte, message):
    if collecte is not None:
        collecte.extend(ops)
        return None
    return enregistrer_geste(acteur, 'rappel', message, ops)


def _creer(acteur, tache, *, heure, jour, ancre, decalage_jours, source, refuser_passe=True):
    t = _verrouiller_tache(acteur, tache)
    jour = _jour_du_rappel(t, _jour(jour), ancre or '', decalage_jours or 0)
    minute = timezone.now().replace(second=0, microsecond=0)
    if refuser_passe and timezone.make_aware(datetime.datetime.combine(jour, heure)) < minute:
        raise refus_etat({'jour': ['Ce moment est passé.']})  # l'heure qu'il est : 409
    deja = _en_attente_de(t).filter(jour=jour, heure=heure, ancre=ancre or '').first()
    if deja is not None:  # deux touchers, ou deux appareils : un seul rappel à cette minute
        return deja, False, False
    reglages = _verifier_plafonds(acteur, t)
    rappel = Rappel.objects.create(
        company_id=acteur.company_id, proprietaire=acteur, tache=t, ancre=ancre or '',
        decalage_jours=int(decalage_jours or 0) if ancre else 0, jour=jour, heure=heure,
        source=source)
    question = reglages is None or reglages.titres_notifications_demande_le is None
    return rappel, question, True


def poser_rappel(tache, *, acteur, heure, jour=None, ancre='', decalage_jours=0,
                 source=SourceRappel.MANUEL, collecte=None, refuser_passe=True):
    """Pose un rappel sur `tache` (à `acteur`) : `jour` + `heure`, ou ancre + décalage + heure.
    `collecte` reçoit l'opération sans créer de geste."""
    heure = _heure(heure)
    with transaction.atomic():
        rappel, question, neuf = _creer(acteur, tache, heure=heure, jour=jour, ancre=ancre,
                                        decalage_jours=decalage_jours, source=source, refuser_passe=refuser_passe)
        message = f'Rappel posé {format_jour(rappel.jour, timezone.localdate())} à {format_heure(heure)}'
        geste = _consigner(acteur, [op_creation('rappel', rappel)], collecte, message) if neuf else None
    return ResultatRappel(rappel, est_hors_fenetre(acteur.company, rappel.jour, rappel.heure), question, geste)


def _rappel_du_compte(acteur, rappel_id):
    try:
        pk = int(rappel_id)
    except (TypeError, ValueError):
        raise Http404('Introuvable.')
    rappel = rappels_de(acteur).select_for_update().filter(pk=pk).first()
    if rappel is None:
        raise Http404('Introuvable.')
    return rappel


def _decaler(jour, heure, rang):
    instant = datetime.datetime.combine(jour, heure) + rang * ECART_INSISTANCE
    return instant.date(), instant.time()


def _par_instant(rappels):
    return {(r.ancre, r.jour, r.heure): r for r in rappels}


def _suivants(rappel, index):
    """Les rappels qui font insister `rappel` : la suite à +10, +20 min (même ancre), sans trou."""
    suite = []
    for rang in range(1, INSISTANCES + 1):
        suivant = index.get((rappel.ancre, *_decaler(rappel.jour, rappel.heure, rang)))
        if suivant is None:
            break
        suite.append(suivant)
    return suite


def _groupes(rappels):
    """`[premier, suivants…]` par rappel insistant (ou seul), dans l'ordre des instants."""
    rappels = sorted(rappels, key=lambda r: (r.jour, r.heure, r.pk))
    index, pris, groupes = _par_instant(rappels), set(), []
    for rappel in rappels:
        if rappel.pk not in pris:
            groupe = [rappel] + [s for s in _suivants(rappel, index) if s.pk not in pris]
            pris.update(r.pk for r in groupe)
            groupes.append(groupe)
    return groupes


def _annuler(rappel):
    rappel.statut = StatutRappel.ANNULE
    rappel.save(update_fields=['statut', 'updated_at'])
    return op_champ('rappel', rappel, 'statut', StatutRappel.EN_ATTENTE)


def _insistance(acteur, tache, premier, deja):
    """Crée ce qui manque après `premier` pour qu'il insiste → les opérations."""
    instants = [_decaler(premier.jour, premier.heure, rang) for rang in range(1, INSISTANCES + 1)]
    manquants = instants[len(deja):]
    if not manquants:
        return []
    _verifier_plafonds(acteur, tache, len(manquants))
    crees = [Rappel.objects.create(
        company_id=acteur.company_id, proprietaire=acteur, tache=tache, ancre=premier.ancre, jour=jour,
        # Passé minuit, le décalage avance avec le jour : le rappel ancré suit ainsi le premier.
        decalage_jours=premier.decalage_jours + (jour - premier.jour).days if premier.ancre else 0,
        heure=heure, source=SourceRappel.REPETITION) for jour, heure in manquants]
    return [op_creation('rappel', r) for r in crees]


def insister_rappel(acteur, rappel_id, insister):
    """« Insister » coché ou décoché sur un rappel posé, en UN geste (idempotent : `geste` = None)."""
    with transaction.atomic():
        tache_id = _rappel_du_compte(acteur, rappel_id).tache_id
        tache = _verrouiller_tache(acteur, tache_id)
        rappel = _rappel_du_compte(acteur, rappel_id)
        if rappel.statut != StatutRappel.EN_ATTENTE:
            raise refus_etat({'rappel': ['Ce rappel n’est plus en attente.']})
        suite = _suivants(rappel, _par_instant(_en_attente_de(tache)))
        if insister:
            ops = _insistance(acteur, tache, rappel, suite)
            message = 'Le rappel insiste'
        else:
            ops = [_annuler(r) for r in suite]
            message = 'Le rappel n’insiste plus'
        geste = enregistrer_geste(acteur, 'rappel', message, ops) if ops else None
    return ResultatRappel(rappel, est_hors_fenetre(acteur.company, rappel.jour, rappel.heure), False, geste)


def taire_insistances(tache, ancien_jour):
    """La tâche est reportée (jour repoussé, retiré ou « Plus tard ») : un rappel resté avant elle
    ne sonne plus qu'une fois. Ceux ancrés sur le jour prévu se déplacent ensemble. Rend les opérations."""
    repoussee = tache.quelque_jour or (
        ancien_jour is not None and (tache.jour_prevu is None or tache.jour_prevu > ancien_jour))
    if not repoussee:
        return []
    ops = []
    for premier, *suite in _groupes(_en_attente_de(tache).exclude(ancre=AncreRappel.JOUR_PREVU)):
        if tache.jour_prevu is None or premier.jour < tache.jour_prevu:
            ops += [_annuler(r) for r in suite]
    return ops


def retirer_rappel(acteur, rappel_id):
    """Retire (statut `annule`) un rappel du compte → le geste, ou `None` s'il n'était plus en
    attente (idempotent)."""
    with transaction.atomic():
        rappel = _rappel_du_compte(acteur, rappel_id)
        if rappel.statut != StatutRappel.EN_ATTENTE:
            return None
        suite = _suivants(rappel, _par_instant(_en_attente_de(rappel.tache)))
        return enregistrer_geste(acteur, 'rappel', 'Rappel retiré', [_annuler(r) for r in [rappel, *suite]])


def repeter_rappel(acteur, rappel_id, *, dans_minutes=None, jour=None, heure=None):
    """« Encore 10 min · 1 h · Demain 9 h » : un NOUVEAU rappel (source `repetition`) sur la même
    tâche, dans `dans_minutes` à partir de maintenant, ou à `jour` + `heure`."""
    maintenant = timezone.localtime()
    if dans_minutes is not None:
        cible = maintenant + datetime.timedelta(minutes=int(dans_minutes))
        jour, heure = cible.date(), cible.time()
        message = f'Rappel dans {format_duree(int(dans_minutes))}'
    else:
        heure = _heure(heure)
        message = f'Rappel posé {format_jour(_jour(jour), maintenant.date())} à {format_heure(heure)}'
    with transaction.atomic():
        source_rappel = _rappel_du_compte(acteur, rappel_id)
        rappel, question, neuf = _creer(acteur, source_rappel.tache_id, heure=_heure(heure), jour=jour,
                                        ancre='', decalage_jours=0, source=SourceRappel.REPETITION)
        geste = enregistrer_geste(acteur, 'rappel', message, [op_creation('rappel', rappel)]) if neuf else None
    return ResultatRappel(rappel, est_hors_fenetre(acteur.company, rappel.jour, rappel.heure), question, geste)


def _en_attente_de(tache):
    return (Rappel.objects.select_for_update()
            .filter(company_id=tache.company_id, tache_id=tache.pk, statut=StatutRappel.EN_ATTENTE))


def _passe(jour, heure):
    return timezone.make_aware(datetime.datetime.combine(jour, heure)) <= timezone.now()


def _glissement(tache, rappel, ancienne_heure):
    """De combien l'heure de `rappel` suit celle de la tâche : nul s'il n'est pas posé dans l'heure d'avant elle
    (« appeler à 14 h, rappel 9 h » reste à 9 h), ou si le suivre le ferait changer de jour."""
    nul, nouvelle = datetime.timedelta(0), tache.heure_debut
    if None in (ancienne_heure, nouvelle) or rappel.ancre != AncreRappel.JOUR_PREVU or rappel.decalage_jours:
        return nul
    jour = datetime.datetime.combine
    avance = jour(rappel.jour, ancienne_heure) - jour(rappel.jour, rappel.heure)
    ecart = jour(rappel.jour, nouvelle) - jour(rappel.jour, ancienne_heure)
    suit = nul <= avance <= AVANCE_LIEE and (jour(rappel.jour, rappel.heure) + ecart).date() == rappel.jour
    return ecart if suit else nul


def _suivre_l_ancre(tache, rappel, glisse=datetime.timedelta(0)):
    base = getattr(tache, rappel.ancre)
    avant, heure_avant, decalage_avant = rappel.jour, rappel.heure, rappel.decalage_jours
    jour, heure = None, heure_avant
    if base is not None:
        cible = datetime.datetime.combine(base + datetime.timedelta(days=rappel.decalage_jours), heure_avant) + glisse
        jour, heure = cible.date(), cible.time()
    if (jour, heure) == (avant, heure_avant):
        return []
    if jour is None or _passe(jour, heure):  # jamais un rappel posé dans le passé
        rappel.statut = StatutRappel.ANNULE
        rappel.save(update_fields=['statut', 'updated_at'])
        return [op_champ('rappel', rappel, 'statut', StatutRappel.EN_ATTENTE)]
    # une insistance passée de l'autre côté de minuit change aussi d'écart avec le jour de la tâche
    rappel.jour, rappel.heure, rappel.decalage_jours = jour, heure, (jour - base).days
    rappel.save(update_fields=['jour', 'heure', 'decalage_jours', 'updated_at'])
    avants = (('jour', avant), ('heure', heure_avant), ('decalage_jours', decalage_avant))
    return [op_champ('rappel', rappel, champ, valeur) for champ, valeur in avants if getattr(rappel, champ) != valeur]


def _resonner(tache, ancienne_heure):
    """Un rappel ancré déjà envoyé sonne de nouveau quand sa tâche est reportée plus loin : sinon « demain 10 h
    rappelle-moi », reportée, ne sonnait plus et rien ne le disait. Un seul par ancre, décalage et heure."""
    ops, poses = [], set(Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).values_list(
        'ancre', 'decalage_jours', 'heure'))
    envoyes = Rappel.objects.select_for_update().filter(
        company_id=tache.company_id, tache_id=tache.pk, statut=StatutRappel.ENVOYE)
    for r in envoyes.exclude(ancre='').exclude(source=SourceRappel.REPETITION).order_by('-jour', 'pk'):
        heure = (datetime.datetime.combine(r.jour, r.heure) + _glissement(tache, r, ancienne_heure)).time()
        base, cle = getattr(tache, r.ancre), (r.ancre, r.decalage_jours, heure)
        jour = base + datetime.timedelta(days=r.decalage_jours) if base is not None else None
        if jour is None or cle in poses or (jour, heure) <= (r.jour, r.heure) or _passe(jour, heure):
            continue
        poses.add(cle)
        ops.append(op_creation('rappel', Rappel.objects.create(
            company_id=r.company_id, proprietaire_id=r.proprietaire_id, tache=tache, ancre=r.ancre, jour=jour,
            decalage_jours=r.decalage_jours, heure=heure, source=r.source)))
    return ops


def recalculer_ancres(tache, collecte=None, *, ancienne_heure=None):
    """L'ancre a bougé : le `jour` de chaque rappel ancré en attente suit, un rappel déjà envoyé en repose un ;
    une ancre effacée, ou qui le mettrait dans le passé, l'annule. `ancienne_heure` : l'heure de la tâche avant
    l'écriture, que suit un rappel posé dans l'heure d'avant. Rend les opérations (ajoutées aussi à `collecte`).
    `tache` = déjà relue sous verrou par l'appelant (`planifier`, PATCH de l'échéance)."""
    ops = []
    with transaction.atomic():
        for premier, *suite in _groupes(_en_attente_de(tache).exclude(ancre='')):
            glisse = _glissement(tache, premier, ancienne_heure)
            ops += _suivre_l_ancre(tache, premier, glisse)
            muet = premier.statut == StatutRappel.ANNULE  # un premier annulé n'insiste plus
            for rappel in suite:
                ops += [_annuler(rappel)] if muet else _suivre_l_ancre(tache, rappel, glisse)
        ops += _resonner(tache, ancienne_heure)
    if collecte is not None:
        collecte.extend(ops)
    return ops


def annuler_rappels(tache, collecte=None):
    """Invariant 19 : tâche close, abandonnée ou supprimée → ses rappels en attente `annule`.
    Rend les opérations (ajoutées aussi à `collecte`)."""
    ops = []
    with transaction.atomic():
        for rappel in _en_attente_de(tache):
            rappel.statut = StatutRappel.ANNULE
            rappel.save(update_fields=['statut', 'updated_at'])
            ops.append(op_champ('rappel', rappel, 'statut', StatutRappel.EN_ATTENTE))
    if collecte is not None:
        collecte.extend(ops)
    return ops


def _a_suivi_l_heure(close, anciens):
    """Le rappel dépend-il de l'heure de `close` ? Non s'il était déjà posé quand elle a changé et n'a pas bougé avec
    elle (14 h avec un rappel à 9 h, celle-ci mise à 10 h : 9 h n'est pas « une heure avant »)."""
    gestes = GesteAnnulable.objects.filter(
        company_id=close.company_id, proprietaire_id=close.proprietaire_id, annule_le__isnull=True,
        operations__contains=[{'objet': 'tache', 'id': close.pk, 'champ': 'heure_debut'}])
    gestes = [(g.created_at, [op for op in g.operations if op.get('objet') == 'rappel']) for g in gestes]
    glisses = {op['id'] for _, ops in gestes for op in ops if op.get('champ') == 'heure'}
    # déjà envoyé, il a été reposé par ce changement (`_resonner`) : à une autre heure que l'envoyé, il a suivi
    reposes = {op['id'] for _, ops in gestes for op in ops if op['op'] == 'creation'}

    def suit(rappel):
        if rappel.pk in reposes:
            return all(a.pk == rappel.pk or a.heure != rappel.heure for a in anciens)
        return rappel.pk in glisses or not any(rappel.created_at < quand for quand, _ in gestes)
    return suit


def heriter_rappels(acteur, close, suivante, ops):
    """L'occurrence `suivante` d'une série reprend les rappels ancrés de celle qui se
    clôt : ceux qui ont sonné et ceux que cette clôture (`ops`) vient d'annuler, jamais un rappel retiré par son
    propriétaire. Après « Celle-ci seulement », elle retrouve l'heure de la série : un rappel lié à l'heure la suit."""
    tus = [op['id'] for op in ops if op.get('objet') == 'rappel' and op.get('champ') == 'statut']
    anciens = (Rappel.objects.select_for_update()
               .filter(company_id=close.company_id, tache_id=close.pk, ancre=AncreRappel.JOUR_PREVU)
               .filter(Q(pk__in=tus) | Q(statut__in=(StatutRappel.ENVOYE, StatutRappel.MANQUE))).order_by('jour', 'pk'))
    poses, libres = {}, MAX_PAR_COMPTE - rappels_de(acteur).filter(statut=StatutRappel.EN_ATTENTE).count()
    suit, nul = _a_suivi_l_heure(close, anciens), datetime.timedelta(0)
    # un rappel qui insiste garde son écart : toute la suite glisse comme le premier
    glisses = [(r, _glissement(suivante, premier, close.heure_debut) if suit(premier) else nul)
               for premier, *suite in _groupes(anciens) for r in (premier, *suite)]
    for r, glisse in glisses:
        jour = suivante.jour_prevu + datetime.timedelta(days=r.decalage_jours)
        quand = datetime.datetime.combine(jour, r.heure) + glisse
        jour, heure = quand.date(), quand.time()
        if len(poses) < min(libres, MAX_PAR_TACHE) and not _passe(jour, heure):
            poses.setdefault(((jour - suivante.jour_prevu).days, heure), (jour, r.source))
    for (decalage, heure), (jour, source) in poses.items():
        ops.append(op_creation('rappel', Rappel.objects.create(
            company_id=close.company_id, proprietaire_id=close.proprietaire_id, tache_id=suivante.pk, jour=jour,
            heure=heure, ancre=AncreRappel.JOUR_PREVU, decalage_jours=decalage, source=source)))


def faire_taire_les_closes(acteur):
    """Passe finale d'un « Annuler » : défaire « Rouvrir », ou le retrait d'un rappel, peut laisser un rappel en attente
    sur une tâche close ou supprimée ; il ne sonnera pas."""
    vivantes = taches_de(acteur).exclude(statut__in=STATUTS_CLOS)
    (rappels_de(acteur).filter(statut=StatutRappel.EN_ATTENTE).exclude(tache__in=vivantes)
     .update(statut=StatutRappel.ANNULE, updated_at=timezone.now()))


def reposer_rappels(taches, deleted_at, fenetre, collecte=None):
    """Restauration : les rappels annulés AVEC la suppression (`deleted_at` ± `fenetre`) et encore à
    venir repassent `en_attente` ; un moment passé reste `annule`."""
    annules = Rappel.objects.select_for_update().filter(
        tache__in=taches, statut=StatutRappel.ANNULE,
        updated_at__range=(deleted_at - fenetre, deleted_at + fenetre))
    for rappel in annules:
        if not _passe(rappel.jour, rappel.heure):
            rappel.statut = StatutRappel.EN_ATTENTE
            rappel.save(update_fields=['statut', 'updated_at'])
            if collecte is not None:
                collecte.append(op_champ('rappel', rappel, 'statut', StatutRappel.ANNULE))
