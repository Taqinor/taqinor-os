"""ACAL2173 (D-ACAL-395) — le verdict « à jour » ou « périmée » de chaque simulation, RANGÉ quand quelque chose
change, jamais recalculé quand la liste est lue.

Savoir si l'onduleur retenu serait encore le même demande de recomposer le devis à blanc (une soixantaine de
requêtes par dossier) : hors de portée d'une page de 50 lignes. Le verdict est donc rendu par la fonction qui le
rend à l'ouverture du dossier (``selectors.resultat_servi``, l'empreinte ENTIÈRE), puis rangé dans la colonne
``Calepinage.jugement_simulation``, que la liste lit avec la ligne. Trois écrivains, un seul rangement
(:func:`ranger_nature`) :

* l'ouverture du dossier (``GET resultat/``) par qui peut le modifier (un lecteur n'écrit rien) ;
* la tâche ``calepinage.juger_simulations``, mise en file par ``receivers.py`` après l'ÉCRITURE d'un produit, d'une
  fiche technique, des gammes de la société, d'un lead, d'un devis ou d'une conception, et chaque nuit pour ce
  qu'un ``update()`` en masse aurait changé sans signal ;
* la commande ``juger_simulations_rangees`` (simulations d'avant cette colonne).

Un verdict ne vaut que pour CE qu'il a jugé (:func:`cle_du_jugement`) : une autre simulation, une autre pose ou
une autre saisie ne l'héritent pas.
"""
from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import signal
import threading

from celery.exceptions import SoftTimeLimitExceeded
from django.db import transaction

from .fraicheur import avec_nature

logger = logging.getLogger(__name__)

#: Délai avant départ (s) : les écritures rapprochées (import, mouvements de stock) s'y regroupent.
DELAI_REGROUPEMENT_S = 10
#: Durée de vie (s) du marqueur « déjà en file » : une tâche perdue ne bloque pas la suivante au-delà.
DUREE_MARQUEUR_S = 300
#: Durée (s) pendant laquelle l'empreinte du catalogue déjà jugé est retenue : au-delà, on rejuge une fois.
DUREE_CATALOGUE_S = 7 * 24 * 3600
#: Où la dernière passe de la société s'est arrêtée (cache, sans migration) : la suivante repart du dossier d'après.
CLE_REPRISE = 'calepinage.jugement.reprise'
#: La dernière société commencée par la passe de nuit : la nuit suivante commence par celle d'après.
CLE_SOCIETE_COMMENCEE = 'calepinage:jugement:societe'
#: Durée (s) de vie de ces deux repères ; perdus (cache vidé), la passe repart du premier, comme une première fois.
DUREE_REPRISE_S = 30 * 24 * 3600
#: Durée (s) au-delà de laquelle un dossier est abandonné, et le suivant jugé (une ou deux d'ordinaire).
DUREE_MAX_DOSSIER_S = 30


class DossierTropLong(BaseException):
    """Le jugement d'un dossier dépasse :data:`DUREE_MAX_DOSSIER_S`. ``BaseException`` : les lectures traversées
    avalent toute ``Exception`` et continueraient (le délai de Celery compris)."""


@contextlib.contextmanager
def _borne_de_temps(secondes):
    """Lève :class:`DossierTropLong` dans le bloc au bout de ``secondes``. L'alarme du système ne se pose que dans le
    fil principal, celui des tâches Celery et des commandes ; ailleurs, rien n'est borné."""
    if not hasattr(signal, 'setitimer') or threading.current_thread() is not threading.main_thread():
        yield
        return

    def lever(_signal, _cadre):
        raise DossierTropLong('jugement abandonné après %s s' % secondes)

    precedent = signal.signal(signal.SIGALRM, lever)
    signal.setitimer(signal.ITIMER_REAL, secondes)
    try:
        yield
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, precedent)


def cle_du_jugement(empreinte, calcule_le, *, layout_hash, entree, raccordement, pertes):
    """Ce qu'un verdict a jugé : la simulation (empreinte et instant) et les saisies du dossier à ce moment."""
    porte = [str(empreinte), str(calcule_le or ''), layout_hash or '', entree or {}, raccordement or {}, pertes or []]
    return hashlib.sha256(json.dumps(porte, sort_keys=True, default=str).encode('utf-8')).hexdigest()


def _cle_du_calepinage(calepinage):
    """:func:`cle_du_jugement` d'un calepinage chargé entier ; ``None`` sans simulation empreintée."""
    from .electrique import CLE_ENTREE, CLE_SIMULATION
    from .raccordement import CLE_SAISIE

    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    en_tete = resultat.get(CLE_SIMULATION)
    if not isinstance(en_tete, dict) or not en_tete.get('hash_entree'):
        return None
    return cle_du_jugement(en_tete['hash_entree'], en_tete.get('calcule_le'), layout_hash=calepinage.layout_hash,
                           entree=resultat.get(CLE_ENTREE), raccordement=resultat.get(CLE_SAISIE),
                           pertes=calepinage.pertes)


def ranger_nature(calepinage, nature):
    """Range ``nature`` telle quelle ; vrai quand la colonne a changé. Sans simulation empreintée ou sans verdict,
    rien n'est rangé. ``update()`` : ni ``updated_at``, ni version, ni journal ; relire ne réécrit rien."""
    cle = _cle_du_calepinage(calepinage)
    if cle is None or nature is None:
        return False
    neuf = {'cle': cle, 'nature': nature}
    if calepinage.jugement_simulation == neuf:
        return False
    type(calepinage).objects.filter(pk=calepinage.pk).update(jugement_simulation=neuf)
    calepinage.jugement_simulation = neuf
    return True


def nature_jugee(jugement, cle):
    """La nature que la colonne porte pour ce que ``cle`` désigne, ``None`` sans verdict sur ce contenu. Un verdict
    « à jour » ne rend jamais la ligne « à jour » : il lève un ancien « périmée » et un doute sur la pose rangée."""
    return jugement.get('nature') if isinstance(jugement, dict) and jugement.get('cle') == cle else None


def servi_du_jour(calepinage):
    """Ce que ``GET resultat/`` servirait maintenant, ``production_nature`` comprise ; ``None`` sans simulation
    empreintée. Lecture seule : aucune relance mise en file, aucun appel à la météo (une température de repli n'entre
    pas dans l'empreinte)."""
    from ..selectors import resultat_servi
    from .devis_retenu import lecture_de_liste
    from .temperatures_tmy import temperatures_sans_reseau

    if _cle_du_calepinage(calepinage) is None:
        return None
    with lecture_de_liste(), temperatures_sans_reseau():
        return avec_nature(resultat_servi(calepinage))


def _nature_du_jour(calepinage):
    """La nature que ``GET resultat/`` servirait maintenant (:func:`servi_du_jour`)."""
    return (servi_du_jour(calepinage) or {}).get('production_nature')


def simulees(company, *, lead_id=None, devis_id=None, calepinage_id=None):
    """Les calepinages SIMULÉS de ``company`` que la portée désigne (toute la société sans portée)."""
    from ..models import Calepinage

    portee = {nom: valeur for nom, valeur in (('lead_id', lead_id), ('devis_id', devis_id), ('pk', calepinage_id))
              if valeur is not None}
    return Calepinage.objects.filter(company=company, resultat__simulation__hash_entree__isnull=False,
                                     **portee).order_by('pk')


def _tour_depuis(valeurs, dernier):
    """``valeurs`` en un tour complet qui commence juste après ``dernier`` (``None`` : dans l'ordre)."""
    valeurs = sorted(valeurs)
    if dernier is None:
        return valeurs
    return [v for v in valeurs if v > dernier] + [v for v in valeurs if v <= dernier]


def societes_de_la_nuit(societes):
    """Les sociétés de la passe de nuit, en commençant par celle qui suit la dernière commencée : une société qui
    prend toute la nuit n'empêche pas les autres d'être jugées la nuit suivante."""
    from django.core.cache import cache

    par_pk = {societe.pk: societe for societe in societes}
    for pk in _tour_depuis(par_pk, cache.get(CLE_SOCIETE_COMMENCEE)):
        cache.set(CLE_SOCIETE_COMMENCEE, pk, DUREE_REPRISE_S)
        yield par_pk[pk]


class PasseCoupee(SoftTimeLimitExceeded):
    """Une passe en file arrêtée par sa durée : ``vus`` dossiers faits, ``reste`` à voir pour finir le tour."""

    def __init__(self, vus, reste, changees):
        super().__init__('jugement coupé après %d dossier(s), %d à voir' % (vus, reste))
        self.vus, self.reste, self.changees = vus, reste, changees


def juger(company, *, ranger=True, reprendre=False, reste=None, **portee):
    """Rejuge les simulations de la portée. Rend ``[(pk, ancienne nature, nouvelle nature)]`` des lignes dont le
    verdict rangé change ; ``ranger=False`` : rien n'est écrit. Un dossier illisible, ou
    plus long que :data:`DUREE_MAX_DOSSIER_S`, est journalisé et sauté. ``reprendre`` (les passes en file) : le tour
    commence après le dernier dossier vu par la passe précédente, donc par ceux jugés il y a le plus longtemps ; un
    dossier sauté compte comme vu, sinon il reviendrait en tête et prendrait la place des autres. Coupée par sa
    durée, elle lève :class:`PasseCoupee` ; ``reste`` borne la suite aux dossiers que son tour n'a pas vus."""
    from core import cache as cache_societe

    changees = []
    pks = list(simulees(company, **portee).values_list('pk', flat=True))
    if reprendre:
        pks = _tour_depuis(pks, cache_societe.get(company.pk, CLE_REPRISE))[:reste]
    vus = 0
    try:
        for pk in pks:
            _juger_un_dossier(company, pk, changees, ranger=ranger)
            if reprendre:
                cache_societe.set(company.pk, CLE_REPRISE, pk, DUREE_REPRISE_S)
            vus += 1
    except SoftTimeLimitExceeded as exc:  # les verdicts déjà rangés restent
        if not reprendre:
            raise
        raise PasseCoupee(vus, len(pks) - vus, changees) from exc
    return changees


def _juger_un_dossier(company, pk, changees, *, ranger):
    """Un dossier de :func:`juger` : ``changees`` reçoit sa ligne quand son verdict rangé change."""
    from ..models import Calepinage

    # Un dossier à la fois : ``resultat`` porte la série horaire (plusieurs Mo).
    calepinage = Calepinage.objects.select_related('company').filter(pk=pk, company=company).first()
    if calepinage is None:
        return
    try:
        with _borne_de_temps(DUREE_MAX_DOSSIER_S):
            nature = _nature_du_jour(calepinage)
    except SoftTimeLimitExceeded:
        raise
    except DossierTropLong:
        logger.error('ACAL2173 : simulation du calepinage #%s non jugée en %s s', pk, DUREE_MAX_DOSSIER_S)
        return
    except Exception:  # noqa: BLE001 — un dossier illisible n'empêche pas de juger les autres (D-ENF22-BLE001)
        logger.exception('ACAL2173 : simulation du calepinage #%s non jugée', pk)
        return
    cle, ancien = _cle_du_calepinage(calepinage), calepinage.jugement_simulation
    ancienne = ancien.get('nature') if isinstance(ancien, dict) and ancien.get('cle') == cle else None
    if nature is not None and nature != ancienne:
        changees.append((pk, ancienne, nature))
    if ranger:
        ranger_nature(calepinage, nature)


def _empreinte_du_materiel_vendu(company):
    """Ce que la composition lit du catalogue et des marques de la société : un mouvement de stock ordinaire ne la
    change pas (seul « en stock ou non » compte)."""
    from .equipements import empreintes_du_materiel

    marques, _vivier, _lead, catalogue = empreintes_du_materiel()
    return '%s|%s' % (marques(company), catalogue(company))


def juger_apres_ecriture(company, *, si_catalogue_change=False, reste=None, **portee):
    """Le corps de la tâche. ``si_catalogue_change`` (écriture d'un PRODUIT) : rien n'est rejugé quand l'empreinte
    du catalogue est celle du dernier jugement de la société. ``reste`` : la suite d'une passe coupée ; le catalogue
    a pu changer entre les deux, son empreinte n'est donc pas retenue. Une passe coupée remet le reste de son tour en
    file, puis lève :class:`PasseCoupee` ; celle qui n'a pas avancé attend la suivante. Rend le nombre de verdicts
    changés."""
    from core import cache as cache_societe

    nom, empreinte = 'calepinage.jugement.catalogue', None
    if not portee and reste is None:
        empreinte = _empreinte_du_materiel_vendu(company)
        if si_catalogue_change and cache_societe.get(company.pk, nom) == empreinte:
            return 0
    try:
        changees = juger(company, reprendre=not portee, reste=reste, **portee)
    except PasseCoupee as coupee:
        if coupee.vus:
            _mettre_en_file(company.pk, {'reste': coupee.reste})
        raise
    if empreinte is not None:
        cache_societe.set(company.pk, nom, empreinte, DUREE_CATALOGUE_S)
    return len(changees)


def _marqueur(company_id, portee):
    from core.cache import tenant_key

    return tenant_key(company_id, 'calepinage.jugement.en_file:%s' % json.dumps(portee, sort_keys=True))


def liberer(company_id, portee):
    """La tâche part : une écriture faite pendant qu'elle juge en remet une en file."""
    from django.core.cache import cache

    cache.delete(_marqueur(company_id, portee))


def _mettre_en_file(company_id, portee):
    from django.core.cache import cache

    from ..models import Calepinage
    from ..tasks import juger_simulations_calepinage

    cible = {nom: valeur for nom, valeur in portee.items() if nom not in ('si_catalogue_change', 'reste')}
    cible = {'pk' if nom == 'calepinage_id' else nom: valeur for nom, valeur in cible.items()}
    cle = _marqueur(company_id, portee)
    try:
        if not Calepinage.objects.filter(company_id=company_id, **cible).exists():
            return
        if not cache.add(cle, True, DUREE_MARQUEUR_S):
            return
        try:
            juger_simulations_calepinage.apply_async(
                kwargs={'company_id': company_id, 'portee': portee}, countdown=DELAI_REGROUPEMENT_S, retry=False)
        except Exception:
            cache.delete(cle)  # la prochaine écriture retentera
            raise
    except Exception:  # noqa: BLE001 — l'écriture est faite ; la passe de nuit rattrape (D-ENF22-BLE001)
        logger.warning('ACAL2173 : jugement des simulations non mis en file (société %s, %s)', company_id, portee,
                       exc_info=True)


def juger_les_autres(societes, *, sauf):
    """Met en file une passe entière pour chaque société de ``societes`` hors ``sauf`` (la nuit coupée avant elles)."""
    for societe in societes:
        if societe.pk not in sauf:
            _mettre_en_file(societe.pk, {})


def programmer_jugement(company_id, **portee):
    """Après validation de l'écriture en cours, UNE tâche de jugement par portée. Ne lève jamais. Un devis enregistré
    six fois dans la même transaction n'est cherché qu'une fois : ses six demandes partagent ``fait``, et la première
    qui part le pose ; une demande annulée avec son point de reprise n'emporte pas les autres."""
    if not company_id:
        return
    cible = (company_id, json.dumps(portee, sort_keys=True))
    fait = next((attente[1].fait for attente in reversed(transaction.get_connection().run_on_commit)
                 if getattr(attente[1], 'jugement', None) == cible and not attente[1].fait), [])

    def lancer():
        if not fait:
            fait.append(True)
            _mettre_en_file(company_id, portee)
    lancer.jugement, lancer.fait = cible, fait
    transaction.on_commit(lancer, robust=True)
