"""CAL11 — les trois portes de création d'un calepinage.

TROIS PORTES, UN SEUL OBJET
---------------------------
* ``obtenir_ou_creer_pour_devis`` — la PARITÉ CRM. Le geste « Concevoir la
  toiture (3D) » d'un devis doit retomber sur LE MÊME calepinage à chaque
  appel : le service est IDEMPOTENT et reprend la conception déjà portée par
  le devis (``roof_layout`` / ``layout_hash``).
* ``_creer_pour_lead`` et ``creer_pour_client`` — les portes du module
  AUTONOME : on choisit un lead ou un client, et on conçoit sa toiture, même
  s'il n'existe aucun devis. Un calepinage sans devis est un objet de
  première classe.

CE QUE CE MODULE NE FAIT JAMAIS
-------------------------------
* il n'importe AUCUN modèle de ``crm`` ni de ``ventes`` : le lead et le
  client sont résolus par ``apps.crm.selectors`` (``get_company_lead`` /
  ``get_company_client``), le devis par ``apps.ventes.selectors``
  (``get_devis_by_pk``, dont l'appelant vérifie la société — c'est fait ici) ;
* il n'écrit JAMAIS un statut de devis (règle #4 : le moteur de devis ne fait
  que RENDRE) ;
* il ne lit JAMAIS la société d'un corps de requête : ``company`` et l'auteur
  sont posés par l'appelant côté serveur.

ACAL182 — UNE PORTE DE CRÉATION SUR UN LEAD (D-ACAL-12)
--------------------------------------------------------
Toute porte qui crée un calepinage pour un LEAD (``POST calepinages/``,
``depuis-lead``, ``depuis-modele`` sans modèle, la reprise du tracé public)
passe par ``ouvrir_ou_creer_pour_lead`` : sous un verrou consultatif
PostgreSQL (``_verrou_creation``, pris AVANT la relecture), elle rend le
calepinage OUVERT du lead s'il existe (``selectors.calepinage_ouvert_du_lead``)
et n'en crée un — chatter CREATION, client du lead, même titre de repli —
que sinon. UN calepinage ouvert par lead : deux clics simultanés n'en créent
jamais deux. ``obtenir_ou_creer_pour_devis`` prend le MÊME verrou (le lead
du devis).
"""
from __future__ import annotations

import contextlib
import hashlib
import logging

from .journal import journaliser_creation

logger = logging.getLogger(__name__)


class CreationRefusee(ValueError):
    """Refus métier de création, message français, champ fautif nommé."""

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


class JeuDeReglagesInconnu(CreationRefusee):
    """``preset_id`` bien formé mais absent des jeux de la société : 404
    (CI #993 api-fuzz — introuvable, pas mal formé) ; le message ne recopie
    jamais la valeur reçue (même texte qu'un jeu d'une autre société)."""

    statut_http = 404


class RattachementIntrouvable(CreationRefusee):
    """Le lead, le client ou le devis visé n'existe pas (ou pas dans CETTE
    société — même refus, aucun oracle) : un id bien formé qui ne désigne rien
    est introuvable (404), pas mal formé. Lu par ``depuis-modele``."""

    statut_http = 404


class RattachementEnConflit(CreationRefusee):
    """Le rattachement existe mais l'état de la donnée s'y oppose (devis déjà
    lié à un calepinage, liaison perdue en course) : refus d'ÉTAT que le
    schéma ne peut pas dire, 409. Lu par ``depuis-modele``."""

    statut_http = 409


class DevisTenuParUnArchive(CreationRefusee):
    """Refus 409 NOMMÉ : le devis est déjà tenu par un calepinage ARCHIVÉ
    (contrainte ``calepinage_un_par_devis`` ; l'archivé est caché par
    ``calepinages_actifs``) — on le restaure, on n'en crée pas un second."""

    def __init__(self, archive):
        super().__init__(
            f'Ce devis a déjà un calepinage archivé (#{archive.pk}) : '
            'restaurez-le depuis la corbeille.', champ='devis')
        self.calepinage_id = archive.pk

    def corps(self):
        return {'devis': str(self), 'calepinage_archive': self.calepinage_id}


def _refuser_si_un_archive_tient_le_devis(company, devis_id):
    """Lève :class:`DevisTenuParUnArchive` quand un calepinage ARCHIVÉ de
    ``company`` est lié à ``devis_id``."""
    from ..models import Calepinage

    archive = (Calepinage.objects
               .filter(company=company, devis_id=devis_id,
                       archive_le__isnull=False)
               .order_by('-archive_le', '-id')
               .first())
    if archive is not None:
        raise DevisTenuParUnArchive(archive)


def _message_deja_ouvert(existant):
    """ACAL182 — le refus « un seul calepinage ouvert par lead » (D-ACAL-12),
    qui NOMME l'existant pour qu'on l'ouvre (contrat
    ``calepinage_creation_conflit.json``)."""
    titre = (getattr(existant, 'titre', '') or '').strip()
    etiquette = f'« {titre} », #{existant.pk}' if titre else f'#{existant.pk}'
    return (f'Ce lead a déjà un calepinage ouvert ({etiquette}) : '
            'ouvrez-le, ou créez une variante.')


#: ACAL295 — le 409 quand l'existant est HORS de la vue de l'appelant (vue
#: restreinte au responsable) : ni identifiant, ni référence, ni nom.
MESSAGE_HORS_VUE = ('Ce lead a déjà un calepinage ouvert confié à un autre '
                    'responsable : demandez-lui de vous le confier.')


def _visible(calepinage, user):
    from ..selectors import calepinages_visibles

    return calepinages_visibles(user, inclure_archives=True).filter(
        pk=calepinage.pk).exists()


def corps_conflit(existant, user=None):
    """Le corps 409 publié par les portes qui refusent un second ouvert.

    ACAL295 — ``user`` donné et l'existant hors de SA vue
    (``selectors.calepinages_visibles``) ⇒ ``{detail}`` SANS identifiant,
    référence ni nom : l'unicité reste tenue (D-ACAL-12), rien ne fuit.
    """
    if user is not None and not _visible(existant, user):
        return {'detail': MESSAGE_HORS_VUE}
    return {'lead': _message_deja_ouvert(existant),
            'calepinage_existant': existant.pk}


@contextlib.contextmanager
def _verrou_creation(company_id, lead_id):
    """ACAL182 — sérialise les créations visant le MÊME (société, lead).

    Verrou consultatif PostgreSQL porté par la transaction
    (``pg_advisory_xact_lock``, patron de ``apps.crm.services`` CRX24) : il ne
    bloque aucune ligne et se libère seul à la fin de la transaction, même en
    cas d'erreur. À prendre DANS ``transaction.atomic()`` et AVANT la
    relecture de l'existant. Sans lead, ou sur un moteur sans verrou
    consultatif, no-op.
    """
    from django.db import connection

    if not company_id or not lead_id or connection.vendor != 'postgresql':
        yield False
        return
    empreinte = hashlib.blake2b(
        f'calepinage.creation:{company_id}:{lead_id}'.encode('utf-8'),
        digest_size=8).digest()
    cle = int.from_bytes(empreinte, 'big', signed=True)
    with connection.cursor() as curseur:
        curseur.execute('SELECT pg_advisory_xact_lock(%s)', [cle])
    yield True


def ouvrir_ou_creer_pour_lead(lead_id, company, *, user=None, titre='',
                              preset_id=None, responsable=None):
    """ACAL182 — LE calepinage ouvert de ce lead, ou un neuf (D-ACAL-12).

    Returns:
        ``(calepinage, cree)`` — ``cree`` vaut ``False`` quand le lead avait
        déjà un calepinage OUVERT (non archivé) : rien n'est créé, rien n'est
        modifié, et c'est à la porte de décider (``depuis-lead`` l'ouvre,
        les autres répondent 409 avec ``corps_conflit``).

    Raises:
        CreationRefusee: lead absent ou d'une autre société (même message),
            jeu de réglages inconnu, responsable d'une autre société.
    """
    from django.db import transaction

    from ..selectors import calepinage_ouvert_du_lead

    _exiger_societe(company)
    if lead_id and user is not None and lead_en_portee(
            company, lead_id, user) is None:
        # ACON3 — résolu AVANT la relecture de l'ouvert : un lead hors de la
        # portée CRM de l'appelant ne fait jamais servir son calepinage.
        raise RattachementIntrouvable(
            f"Lead introuvable (#{lead_id}).", champ='lead')
    with transaction.atomic():
        with _verrou_creation(company.pk, lead_id):
            existant = calepinage_ouvert_du_lead(company, lead_id)
            if existant is not None:
                return existant, False
            calepinage = _creer_pour_lead(
                lead_id, company, user=user, titre=titre,
                preset_id=preset_id, responsable=responsable)
    return calepinage, True


def lead_en_portee(company, lead_id, user=None):
    """ACON3 — le lead ``lead_id`` de ``company`` DANS la portée CRM de
    ``user`` (``apps.crm.selectors.leads_visibles``), ou ``None``.

    Sans utilisateur authentifié (reprise du tracé public, scripts) : la
    société seule (``get_company_lead``). Un lead hors portée est
    « introuvable », exactement comme un lead absent — aucun oracle."""
    from apps.crm.selectors import get_company_lead, leads_visibles

    if not lead_id:
        return None
    if user is None or not getattr(user, 'is_authenticated', False):
        return get_company_lead(company, lead_id)
    return leads_visibles(user, company).filter(pk=lead_id).first()


def responsable_par_defaut(company, lead_id):
    """ACAL297 — le responsable STOCKÉ d'un calepinage neuf : le propriétaire
    du lead (``crm.selectors.get_company_lead(...).owner``), borné société,
    sinon ``None`` (pas de lead, lead sans propriétaire). UNE fonction pour
    TOUTES les portes de création : le responsable publié est la colonne,
    jamais un repli recalculé à la lecture."""
    if company is None or not lead_id:
        return None
    from apps.crm.selectors import get_company_lead

    lead = get_company_lead(company, lead_id)
    return getattr(lead, 'owner', None) if lead is not None else None


def _exiger_societe(company):
    if company is None:
        raise CreationRefusee(
            "Un calepinage est toujours rattaché à une société : aucune "
            "société n'a été fournie.", champ='company')


def obtenir_ou_creer_pour_devis(devis_id, company, *, user=None, titre='',
                                preset_id=None, calepinage_id=None):
    """Le calepinage de ce devis — le même à chaque appel (IDEMPOTENT).

    ACAL35 — ADAPTATEUR de :func:`adopter_ou_creer_pour_devis` (signature
    inchangée) : ``cree`` vaut ``True`` seulement quand un calepinage a été
    CRÉÉ ; un calepinage déjà lié ou ADOPTÉ (l'ouvert du lead) rend ``False``.

    CALX351 — ``preset_id`` (optionnel) désigne un jeu de réglages société
    (``services/presets.py``) appliqué aux pans du document de DÉPART, à la
    création seulement : un calepinage déjà existant n'est jamais retouché.

    D-AGR-16 — ``calepinage_id`` : voir :func:`adopter_ou_creer_pour_devis`.

    Returns:
        ``(calepinage, cree)``.

    Raises:
        CreationRefusee: devis absent, ou appartenant à une AUTRE société
            (rien n'est créé, et l'appelant n'apprend rien de son existence) ;
            jeu de réglages inconnu (``preset_id``).
    """
    calepinage, origine = adopter_ou_creer_pour_devis(
        devis_id, company, user=user, titre=titre, preset_id=preset_id,
        calepinage_id=calepinage_id)
    return calepinage, origine == ORIGINE_CREE


#: ACAL35 — les trois origines rendues par :func:`adopter_ou_creer_pour_devis`.
ORIGINE_EXISTANT = 'existant'
ORIGINE_ADOPTE = 'adopte'
ORIGINE_CREE = 'cree'
#: ACON6 (D-ACON-2) — le devis est porté par une VARIANTE neuve de l'ouvert.
ORIGINE_VARIANTE = 'variante'


def _sans_cles_privees(roof_layout):
    """ACAL35 — une COPIE du document du devis sans ses clés PRIVÉES (racine
    préfixée ``_`` : ``_pans_geometry``, ``_origine_calepinage``…), propres au
    devis et jamais recopiées dans la conception. L'empreinte imprimée
    (``layout_hash``) ne lit aucune de ces clés : elle est inchangée."""
    if not isinstance(roof_layout, dict):
        return roof_layout
    return {cle: valeur for cle, valeur in roof_layout.items()
            if not str(cle).startswith('_')}


def _ouverts_sans_devis(company, lead_id):
    """Les calepinages OUVERTS (non archivés, même filtre que
    ``selectors.calepinage_ouvert_du_lead``) de ce lead, sans devis lié.

    Un MODÈLE réutilisable (CAL14) n'est jamais une conception à adopter :
    il est écarté (on en part par copie, jamais en le liant)."""
    from ..selectors import liste_calepinages
    from .modeles import est_modele

    if not lead_id:
        return []
    return [calepinage for calepinage
            in liste_calepinages(company, lead_id=lead_id)
            .filter(devis__isnull=True)
            if not est_modele(calepinage)]


def adopter_ou_creer_pour_devis(devis_id, company, *, user=None, titre='',
                                preset_id=None, calepinage_id=None):
    """ACAL35 — LE calepinage de ce devis : déjà lié, ADOPTÉ, ou créé.

    D-ACAL-1 — le calepinage est l'unique conception d'un devis. Un devis né
    pour un lead dont la toiture est DÉJÀ conçue dans un calepinage ouvert
    (sans devis) ADOPTE ce calepinage (``liens.lier_devis``, chatter CAL26)
    au lieu d'en créer un second : son document n'est PAS réécrit.

    * déjà lié ⇒ ``'existant'`` ;
    * UN seul calepinage ouvert sans devis sur le lead du devis ⇒ adopté,
      ``'adopte'`` (``roof_layout`` / ``layout_hash`` octet-identiques) ;
    * aucun, ou PLUSIEURS (aucun choix silencieux : ils sont nommés au
      journal applicatif) ⇒ création, ``'cree'`` — le document de départ
      est celui du devis SANS ses clés privées.

    D-AGR-16 — ``calepinage_id`` : le calepinage OUVERT d'où vient le geste
    (l'atelier). Le devis s'y rattache même si le lead en a plusieurs ;
    introuvable ou en conflit, il est refusé et RIEN n'est créé.

    Course : même verrou consultatif que la porte lead (ACAL182) ; une
    liaison perdue (contrainte ``calepinage_un_par_devis``) est relue.

    Returns:
        ``(calepinage, origine)``, ``origine`` ∈ {'existant','adopte','cree'}.

    Raises:
        CreationRefusee: voir :func:`obtenir_ou_creer_pour_devis`.
    """
    from django.db import IntegrityError, transaction

    from apps.ventes.selectors import get_devis_by_pk

    from ..models import Calepinage
    from ..selectors import calepinage_du_devis

    _exiger_societe(company)
    jeu = _jeu_de_reglages(company, preset_id)
    if not devis_id:
        raise CreationRefusee(
            "Aucun devis n'a été indiqué : impossible de retrouver ou de "
            "créer son calepinage.", champ='devis')

    devis = get_devis_by_pk(devis_id)
    if devis is None or devis.company_id != company.pk:
        raise RattachementIntrouvable(
            f"Devis introuvable (#{devis_id}).", champ='devis')

    existant = calepinage_du_devis(devis_id, company)
    if existant is not None:
        return existant, ORIGINE_EXISTANT

    roof_layout = _sans_cles_privees(getattr(devis, 'roof_layout', None))
    empreinte = getattr(devis, 'layout_hash', None) or ''
    regles = 0
    if jeu is not None:
        roof_layout, regles = _layout_regle(roof_layout, jeu)
        if regles:
            from apps.ventes.services import layout_hash

            empreinte = layout_hash(roof_layout) or ''
        # ACAL186 (D-ACAL-20) — et MÉMORISÉ pour les pans à venir (clé
        # « document », hors empreinte imprimée).
        roof_layout = _document_avec_jeu(roof_layout, jeu)

    lead_id = getattr(devis, 'lead_id', None)
    with transaction.atomic(), _verrou_creation(company.pk, lead_id):
        # Re-lecture DANS la transaction, SOUS le verrou du lead (ACAL182) :
        # deux clics simultanés sur « Concevoir la toiture » ne doivent pas
        # produire deux calepinages.
        existant = calepinage_du_devis(devis_id, company)
        if existant is not None:
            return existant, ORIGINE_EXISTANT
        # Lot 2 critique #4 — un ARCHIVÉ qui tient déjà ce devis : refus
        # nommé (409, « restaurez-le »), jamais un IntegrityError en 500.
        _refuser_si_un_archive_tient_le_devis(company, devis.pk)
        if calepinage_id:
            adopte = _rattacher_au_designe(devis, company, lead_id,
                                           calepinage_id, user=user)
        else:
            adopte = (
                _adopter_l_ouvert_du_lead(devis, company, lead_id, user=user)
                or _variante_de_l_ouvert_lie(devis, company, lead_id,
                                             user=user))
        if adopte is not None:
            _marquer_l_adopte(adopte, devis)
            return adopte
        try:
            with transaction.atomic():
                calepinage = Calepinage.objects.create(
                    company=company,
                    devis=devis,
                    client_id=getattr(devis, 'client_id', None),
                    lead_id=lead_id,
                    titre=titre or _titre_du_devis(devis),
                    roof_layout=roof_layout,
                    layout_hash=empreinte,
                    roof_image=getattr(devis, 'roof_image', None) or '',
                    cree_par=user,
                    # ACAL297 — le propriétaire du lead, STOCKÉ.
                    responsable=responsable_par_defaut(company, lead_id),
                    # ACAL1006 — un toit dessiné à la main en mode devis est « complet ».
                    etat_conception=_etat_de_depart(devis, getattr(devis, 'roof_layout', None)),
                )
        except IntegrityError:
            # ACAL33 — course perdue : la contrainte ``calepinage_un_par_devis``
            # a gardé le calepinage du clic gagnant ; on le rend tel quel.
            existant = calepinage_du_devis(devis_id, company)
            if existant is None:
                _refuser_si_un_archive_tient_le_devis(company, devis.pk)
                raise
            return existant, ORIGINE_EXISTANT
    # CAL26 — la première ligne du chatter, par la primitive `records`.
    journaliser_creation(calepinage, user=user)
    _noter_jeu(calepinage, jeu, regles, user=user)
    return calepinage, ORIGINE_CREE


def _etat_de_depart(devis, document):
    """ACAL1006 — ``'rapide'`` pour un devis automatique (ACAL1004) dont le
    calepinage n'a encore aucun pan dessiné, sinon ``'complet'``. ACAL1419 :
    le document d'un devis automatique n'est pas vide (``{result, scenario,
    panelWatt}``, un RÉSUMÉ) : « dessiné » = au moins un pan (ou une surface de
    pose) lu par ``pans_du_document`` ; le compte ``result.count`` d'une zone
    synthétique n'est pas un dessin."""
    from apps.ventes.services import pans_du_document

    params = getattr(devis, 'etude_params', None)
    rapide = isinstance(params, dict) and params.get('origine_conception') == 'rapide'
    dessine = any(pan['source'] != 'result.count'
                  for pan in pans_du_document(document if isinstance(document, dict) else {}))
    return 'rapide' if rapide and not dessine else 'complet'


def _marquer_l_adopte(adopte, devis):
    """ACAL1006 — l'ouvert ADOPTÉ jamais dessiné devient ``rapide`` ; un
    calepinage déjà dessiné (ou existant, ou variante) n'est jamais réécrit."""
    calepinage, origine = adopte
    if origine != ORIGINE_ADOPTE or _etat_de_depart(devis, calepinage.roof_layout) != 'rapide':
        return
    type(calepinage).objects.filter(pk=calepinage.pk).update(etat_conception='rapide')
    calepinage.etat_conception = 'rapide'


def _adopter_l_ouvert_du_lead(devis, company, lead_id, *, user=None):
    """ACAL35 — ``(calepinage, origine)`` si l'ouvert UNIQUE du lead a été
    adopté (ou si une liaison concurrente a gagné), sinon ``None``."""
    from django.db import transaction

    from ..selectors import calepinage_du_devis
    from .liens import LiaisonRefusee, lier_devis

    candidats = _ouverts_sans_devis(company, lead_id)
    if not candidats:
        return None
    if len(candidats) > 1:
        logger.warning(
            'ACAL35 : le lead %s a %d calepinages ouverts sans devis (%s) — '
            'aucun choix silencieux, un calepinage est créé pour le devis %s.',
            lead_id, len(candidats),
            ', '.join(f'#{c.pk}' for c in candidats), devis.pk)
        return None
    try:
        with transaction.atomic():
            calepinage = lier_devis(candidats[0], devis.pk, user=user)
    except LiaisonRefusee:
        # Course : un autre rattachement du MÊME devis a gagné — relecture.
        gagnant = calepinage_du_devis(devis.pk, company)
        if gagnant is None:
            raise
        return gagnant, ORIGINE_EXISTANT
    return calepinage, ORIGINE_ADOPTE


def _rattacher_au_designe(devis, company, lead_id, calepinage_id, *, user=None):
    """D-AGR-16 — ``(calepinage, origine)`` : le devis se rattache au calepinage
    DÉSIGNÉ par le geste, un ouvert de SON lead que ``user`` voit, sinon refus
    nommé (404, aucun oracle). Lié à un autre devis actif, il porte ce devis en
    variante (D-ACON-2) ; son document n'est jamais réécrit."""
    from django.db import transaction

    from ..selectors import calepinage_du_devis, liste_calepinages
    from .liens import LiaisonRefusee, lier_devis
    from .modeles import est_modele

    designe = (liste_calepinages(company, lead_id=lead_id)
               .filter(pk=calepinage_id).first() if lead_id else None)
    if (designe is None or est_modele(designe)
            or (user is not None and not _visible(designe, user))):
        raise RattachementIntrouvable(
            f"Calepinage introuvable (#{calepinage_id}) parmi les calepinages "
            "ouverts du lead de ce devis.", champ='calepinage_id')
    if _lie_a_un_autre_devis_actif(designe, devis):
        return _variante_pour_le_devis(designe, devis, user=user)
    try:
        with transaction.atomic():
            return lier_devis(designe, devis.pk, user=user), ORIGINE_ADOPTE
    except LiaisonRefusee as refus:
        # Course : un autre rattachement du MÊME devis a gagné — relecture.
        gagnant = calepinage_du_devis(devis.pk, company)
        if gagnant is None:
            raise RattachementEnConflit(
                str(refus), champ='calepinage_id') from None
        return gagnant, ORIGINE_EXISTANT


def _lie_a_un_autre_devis_actif(calepinage, devis):
    """Le calepinage porte-t-il un AUTRE devis actif, dont ``devis`` n'est pas
    la révision (ACAL92) ?"""
    lie = getattr(calepinage, 'devis', None)
    return not (lie is None or lie.pk == devis.pk
                or not getattr(lie, 'is_active', True)
                or getattr(lie, 'superseded_by_id', None) == devis.pk)


def _variante_pour_le_devis(calepinage, devis, *, user=None):
    """``(calepinage, 'variante')`` : le devis naît comme variante liée (copie
    du document sans clés privées)."""
    import copy

    from .variantes import creer_variante

    reference = (getattr(devis, 'reference', '') or '').strip()
    creer_variante(calepinage, nom=f'Devis {reference or devis.pk}',
                   roof_layout=copy.deepcopy(
                       _sans_cles_privees(calepinage.roof_layout)),
                   user=user, devis=devis)
    return calepinage, ORIGINE_VARIANTE


def _variante_de_l_ouvert_lie(devis, company, lead_id, *, user=None):
    """ACON6 (D-ACON-2) — ``(C1, 'variante')`` quand l'UNIQUE ouvert du lead
    est lié à un AUTRE devis actif : le devis naît comme variante liée de C1
    (copie de son document sans clés privées), jamais un second calepinage."""
    from ..selectors import liste_calepinages
    from .modeles import est_modele

    if not lead_id:
        return None
    ouverts = [c for c in liste_calepinages(company, lead_id=lead_id)
               if not est_modele(c)]
    if len(ouverts) != 1 or not _lie_a_un_autre_devis_actif(ouverts[0], devis):
        return None  # pas d'autre devis ACTIF (ou B est sa révision, ACAL92)
    return _variante_pour_le_devis(ouverts[0], devis, user=user)


def _titre_du_devis(devis):
    """Un titre lisible, dérivé du devis — jamais un prénom codé en dur."""
    reference = (getattr(devis, 'reference', '') or '').strip()
    return f'Calepinage {reference}'.strip() if reference else ''


def _creer_pour_lead(lead_id, company, *, user=None, titre='',
                     preset_id=None, responsable=None):
    """Crée un calepinage sur un LEAD (porte autonome du module).

    CALX351 — ``preset_id`` : voir ``obtenir_ou_creer_pour_devis``. Un
    calepinage neuf n'a encore aucun pan : le jeu est VALIDÉ et son choix
    noté au chatter, rien n'est inventé dans un document vide.

    ACAL182 — les portes de l'écran passent par ``ouvrir_ou_creer_pour_lead``
    (verrou + un seul ouvert par lead) ; ``responsable`` (optionnel) doit
    être un compte de la MÊME société.

    Raises:
        CreationRefusee: lead absent ou d'une autre société — rien n'est
            créé ; jeu de réglages inconnu (``preset_id``).
    """
    from ..models import Calepinage

    _exiger_societe(company)
    jeu = _jeu_de_reglages(company, preset_id)
    if not lead_id:
        raise CreationRefusee(
            "Aucun lead n'a été indiqué : choisissez le lead dont vous "
            "concevez la toiture.", champ='lead')

    lead = lead_en_portee(company, lead_id, user)  # ACON3
    if lead is None:
        raise RattachementIntrouvable(
            f"Lead introuvable (#{lead_id}).", champ='lead')
    _exiger_responsable(company, responsable)
    if responsable is None:
        # ACAL297 — un responsable EXPLICITE reste prioritaire ; à défaut,
        # le propriétaire du lead est STOCKÉ (plus de repli à la lecture).
        responsable = responsable_par_defaut(company, lead.pk)

    # CIQ112 — toit DÉCLARÉ sur le lead (contrat CIQ1) → mode de pose du
    # document : chaque pan dessiné ensuite le reçoit (lu par
    # ``traduction._politique`` quand le pan n'a pas son propre ``modePose``).
    # Toit non déclaré ou ambigu ⇒ document vide, comme aujourd'hui.
    from .traduction import mode_pose_declare_du_lead

    mode_pose = mode_pose_declare_du_lead(lead)
    document = {'modePoseDeclare': mode_pose} if mode_pose else None
    # ACAL186 (D-ACAL-20) — un jeu choisi sur un calepinage VIERGE est
    # MÉMORISÉ dans le document (``jeuReglages``), jamais validé puis jeté.
    document = _document_avec_jeu(document, jeu)
    calepinage = Calepinage.objects.create(
        company=company,
        lead_id=lead.pk,
        client_id=getattr(lead, 'client_id', None),
        # ACAL300 — jamais le nom d'une personne par défaut : sans titre
        # saisi, le nom affiché retombe sur « Calepinage #N ».
        titre=titre or '',
        cree_par=user,
        responsable=responsable,
        **({'roof_layout': document} if document is not None else {}),
    )
    journaliser_creation(calepinage, user=user)  # CAL26
    _noter_jeu(calepinage, jeu, 0, user=user)
    return calepinage


def creer_pour_client(client_id, company, *, user=None, titre='',
                      preset_id=None, responsable=None):
    """Crée un calepinage sur un CLIENT (porte autonome du module).

    CALX351 — ``preset_id`` : voir ``_creer_pour_lead``.

    Raises:
        CreationRefusee: client absent ou d'une autre société — rien n'est
            créé ; jeu de réglages inconnu (``preset_id``).
    """
    from apps.crm.selectors import get_company_client

    from ..models import Calepinage

    _exiger_societe(company)
    jeu = _jeu_de_reglages(company, preset_id)
    if not client_id:
        raise CreationRefusee(
            "Aucun client n'a été indiqué : choisissez le client dont vous "
            "concevez la toiture.", champ='client')

    client = get_company_client(company, client_id)
    if client is None:
        raise RattachementIntrouvable(
            f"Client introuvable (#{client_id}).", champ='client')
    _exiger_responsable(company, responsable)

    document = _document_avec_jeu(None, jeu)  # ACAL186
    calepinage = Calepinage.objects.create(
        company=company,
        client_id=client.pk,
        titre=titre or '',  # ACAL300
        cree_par=user,
        responsable=responsable,
        **({'roof_layout': document} if document is not None else {}),
    )
    journaliser_creation(calepinage, user=user)  # CAL26
    _noter_jeu(calepinage, jeu, 0, user=user)
    return calepinage


def _exiger_responsable(company, responsable):
    """ACAL182 — un responsable choisi à la création est de la MÊME société
    (refus nommé ``responsable``, sans jamais nommer le compte étranger)."""
    if responsable is None:
        return
    if getattr(responsable, 'company_id', None) != company.pk:
        raise CreationRefusee(
            'Responsable introuvable dans votre société.',
            champ='responsable')


# ── CALX351 — partir d'un MODÈLE et d'un JEU DE RÉGLAGES société ────────────
#
# Les trois portes ci-dessus acceptent un ``preset_id`` optionnel : un jeu
# MAISON de la section ``presets`` (``services/presets.py``, CAL197), appliqué
# aux pans du document de départ par ``services/gabarits.py::
# appliquer_gabarit`` — le SEUL applicateur de réglages de pose du module :
# il ne touche que les clés de pan déjà définies par le contrat v2 (type de
# toit, pente, azimut…) et JAMAIS la géométrie. ``preset_id`` absent ⇒ AUCUNE
# lecture de réglage, création strictement identique à aujourd'hui (D12).

#: Les entrées de la section ``presets`` qui ne sont PAS un jeu de réglages
#: nommé : la liste des jeux elle-même (CAL197) et le catalogue de kits
#: (SOLMVP15). Même liste que ``PRESETS_RESERVES`` de ``Bibliotheque.jsx``.
ENTREES_RESERVEES = ('jeux', 'kits')


def _jeux_disponibles(company):
    """Les jeux de réglages société qu'on peut choisir à la création.

    DEUX formes coexistent dans la section ``presets`` et les deux sont
    offertes : la liste ``jeux`` (``[{id, nom, …}]``, ``services/presets.py``)
    et les PRÉRÉGLAGES NOMMÉS édités par la bibliothèque (``{<nom>: {…,
    source}}``, CALX43) — un préréglage nommé a pour ``id`` son nom. Les
    interrupteurs (booléens : feu vert, approbation exigée) n'en sont pas.
    """
    from ..selectors import parametres_de_societe

    section = parametres_de_societe(company).get('presets') or {}
    jeux = [jeu for jeu in (section.get('jeux') or [])
            if isinstance(jeu, dict) and str(jeu.get('id') or '').strip()]
    for cle, valeur in section.items():
        if cle in ENTREES_RESERVEES or not isinstance(valeur, dict):
            continue
        jeux.append(dict(valeur, id=cle, nom=valeur.get('nom') or cle))
    return jeux


def _jeu_de_reglages(company, preset_id):
    """Le jeu ``preset_id`` de la société, ``None`` s'il n'est pas demandé —
    :class:`JeuDeReglagesInconnu` (404, nomme ``preset_id``) s'il est inconnu."""
    if preset_id in (None, ''):
        return None
    demande = str(preset_id).strip()
    for jeu in _jeux_disponibles(company):
        if str(jeu.get('id') or '').strip() == demande:
            return jeu
    raise JeuDeReglagesInconnu(
        "Jeu de réglages inconnu — choisissez l'un des jeux enregistrés dans "
        "les réglages de la société.", champ='preset_id')


def _layout_regle(roof_layout, jeu):
    """``(copie du document, nombre de pans réglés)`` — l'original intact."""
    import copy

    from .gabarits import appliquer_gabarit

    if not isinstance(roof_layout, dict):
        return roof_layout, 0
    document = copy.deepcopy(roof_layout)
    zones = document.get('zones')
    if not isinstance(zones, list):
        return document, 0
    regles = 0
    for rang, zone in enumerate(zones):
        if not isinstance(zone, dict):
            continue
        reglee, _regles_moteur = appliquer_gabarit(jeu, zone)
        if reglee != zone:
            regles += 1
        zones[rang] = reglee
    return document, regles


#: ACAL186 (D-ACAL-20) — la clé RACINE « document » (hors empreinte
#: imprimée) où le jeu choisi à la création est mémorisé.
CLE_JEU_REGLAGES = 'jeuReglages'


def _libelle_jeu(jeu):
    return str(jeu.get('nom') or jeu.get('id') or '').strip()


def _instantane_jeu(jeu):
    """``{presetId, libelle, valeurs}`` — un INSTANTANÉ des valeurs du jeu
    lu une fois (jamais une référence vivante : modifier le jeu société
    ensuite ne change pas ce calepinage)."""
    import copy

    return {
        'presetId': jeu.get('id'),
        'libelle': _libelle_jeu(jeu),
        'valeurs': {cle: copy.deepcopy(valeur) for cle, valeur in jeu.items()
                    if cle not in ('id', 'nom')},
    }


def _document_avec_jeu(roof_layout, jeu):
    """ACAL186 — le document avec ``jeuReglages`` posé (copie) ; inchangé
    (objet identique) quand aucun jeu n'est demandé."""
    import copy

    if jeu is None:
        return roof_layout
    document = (copy.deepcopy(roof_layout) if isinstance(roof_layout, dict)
                else {})
    document[CLE_JEU_REGLAGES] = _instantane_jeu(jeu)
    return document


def _noter_jeu(calepinage, jeu, regles, *, user=None):
    """Le choix du jeu au chatter — rien quand aucun jeu n'est demandé.

    ACAL186 — le jeu est MÉMORISÉ dans le document (``jeuReglages``) et
    appliqué à chaque nouveau pan : la ligne le dit (fin de « aucun pan
    modifié »)."""
    if jeu is None:
        return
    from .journal import noter

    nom = _libelle_jeu(jeu)
    if regles:
        texte = (f"Jeu de réglages « {nom} » appliqué à {regles} pan(s) du "
                 "document de départ et mémorisé : appliqué à chaque "
                 "nouveau pan.")
    else:
        texte = (f"Jeu de réglages « {nom} » mémorisé : appliqué à chaque "
                 "nouveau pan.")
    noter(calepinage, texte, user=user)


def demarrer_depuis_modele(modele, company, *, user=None, lead_id=None,
                           client_id=None, devis_id=None, titre='',
                           preset_id=None):
    """CALX351 — un calepinage NEUF depuis un MODÈLE, sur un lead, un client
    OU un devis, avec un jeu de réglages optionnel.

    La copie reste le service UNIQUE ``services.modeles.creer_depuis_modele``
    (qui appelle ``services.variantes.dupliquer``, CAL14) : aucun troisième
    chemin de copie. Un ``devis_id`` rattache la copie à ce devis (son lead et
    son client en sont repris) ; rien n'est écrit si le devis, le jeu ou le
    rattachement est refusé.

    Raises:
        CreationRefusee: jeu inconnu (``preset_id``), devis introuvable
            (``devis_id``).
        services.modeles.ModeleInvalide: modèle non marqué, rattachement
            absent ou étranger (champ nommé par le service).
    """
    from django.db import transaction

    from apps.ventes.selectors import get_devis_by_pk

    from .modeles import creer_depuis_modele

    _exiger_societe(company)
    jeu = _jeu_de_reglages(company, preset_id)
    devis = None
    if devis_id:
        devis = get_devis_by_pk(devis_id)
        if devis is None or devis.company_id != company.pk:
            raise RattachementIntrouvable(
                f"Devis introuvable (#{devis_id}).", champ='devis_id')
        # ACAL33 — un devis déjà rattaché est refusé AVANT toute copie : la
        # base n'admet qu'un calepinage par devis, et le refus nomme le
        # calepinage qui le tient.
        from ..selectors import calepinage_du_devis
        from .liens import _message_deja_lie

        deja = calepinage_du_devis(devis.pk, company)
        if deja is not None:
            raise RattachementEnConflit(_message_deja_lie(devis, deja),
                                        champ='devis_id')
        lead_id = getattr(devis, 'lead_id', None) or lead_id
        client_id = getattr(devis, 'client_id', None) or client_id
        if not lead_id and not client_id:
            raise RattachementEnConflit(
                "Ce devis n'a ni lead ni client : rattachez-le d'abord, la "
                "copie n'aurait aucun rattachement.", champ='devis_id')

    # Lot 2 critique #15 — le jeu est appliqué à la conception AVANT la
    # copie : la version « Conception d'origine » déposée par ``dupliquer``
    # est le document courant (jamais l'état d'avant réglage).
    regles = 0

    def regler(document):
        nonlocal regles
        if jeu is None:
            return document
        document, regles = _layout_regle(document, jeu)
        # ACAL186 — le jeu est aussi MÉMORISÉ pour les pans à venir.
        return _document_avec_jeu(document, jeu)

    with transaction.atomic():
        copie = creer_depuis_modele(modele, user=user, lead_id=lead_id,
                                    client_id=client_id, titre=titre,
                                    regler_conception=regler)
        if devis is not None:
            # ACAL33 — le SEUL écrivain de ``Calepinage.devis`` ; un refus
            # (course perdue) annule la copie entière.
            from .liens import LiaisonRefusee, lier_devis

            try:
                lier_devis(copie, devis.pk, user=user)
            except LiaisonRefusee as refus:
                raise RattachementEnConflit(
                    str(refus), champ='devis_id') from None
    _noter_jeu(copie, jeu, regles, user=user)
    return copie
