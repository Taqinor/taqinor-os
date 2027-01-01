import contextlib
import logging

logger = logging.getLogger(__name__)
"""QJR516 (Groupe QJR5, D-QJR5-1 / D-QJR5-2 / D-QJR5-5) — UN SEUL prédicat de
modifiabilité d'un devis, PAR GESTE, servi au front.

LE CONSTAT. La règle « ce devis se modifie-t-il encore ? » était recopiée en
ligne à six endroits (``_MODIFIABLES`` ×2 dans ``views/devis.py``, ``FROZEN``
×2 dans ``views/devis.py`` et ``views/ligne_devis.py``, le tuple des options
de ``cycle_vie.activate_optional_line``, le brouillon-seul de la
resynchronisation) — et huit écritures (layout, roof-image, overrides,
etude-params, offres-tailles config/regenerer, lots) n'en portaient AUCUNE :
un devis ACCEPTÉ, dont la chaîne BC/Facture dépend, restait modifiable par
elles. Le sélecteur du contexte 3D déclarait modifiable un calepinage que
sync-layout refusait.

LA TABLE (geste → statuts qui l'acceptent). Un devis INACTIF (remplacé par une
révision, archivé) n'accepte AUCUN geste et n'est pas révisable (on révise sa
remplaçante) ; un devis accepté / refusé / expiré n'accepte aucun geste mais
est révisable (D-QJR5-2).

* ``LIGNES`` / ``ENTETE`` / ``BOQ`` / ``OPTIONS`` / ``ETUDE`` — brouillon +
  envoyé (D-QJR5-1 : un envoyé se corrige SUR PLACE). ``ETUDE`` couvre les
  écritures d'étude et de rendu qui ne recomposent pas les lignes
  (etude-params, overrides, offres-tailles config/regenerer, layout brut,
  roof-image).
* ``CALEPINAGE`` / ``TAILLE`` — brouillon + envoyé depuis QJR557
  (D-QJR5-5, même règle que l'Édition complète : la resynchronisation des
  lignes depuis un calepinage et l'application d'une taille d'offre
  corrigent un envoyé SUR PLACE, tracées par ``fin_de_geste_devis`` —
  chatter « corrigé après envoi : calepinage » / « : taille d'offre »).
* ``ECHEANCIER`` — brouillon + envoyé + ACCEPTÉ (VNT25, D-VNT-3) ; la règle
  d'argent est :func:`controler_echeancier_vente`.

Ce module LIT le statut, il ne l'écrit jamais (règle #4). Les tuples de CYCLE
DE VIE (acceptation, expiration, gammes…) n'en font PAS partie : ce prédicat ne
dit que « ce geste d'ÉDITION est-il permis ? ».
"""

LIGNES = 'LIGNES'
ENTETE = 'ENTETE'
BOQ = 'BOQ'
OPTIONS = 'OPTIONS'
ETUDE = 'ETUDE'
CALEPINAGE = 'CALEPINAGE'
TAILLE = 'TAILLE'
ECHEANCIER = 'ECHEANCIER'

_BROUILLON = 'brouillon'
_ENVOYE = 'envoye'
_ACCEPTE = 'accepte'

#: La table unique geste → statuts qui l'acceptent.
GESTES = {
    LIGNES: frozenset({_BROUILLON, _ENVOYE}),
    ENTETE: frozenset({_BROUILLON, _ENVOYE}),
    BOQ: frozenset({_BROUILLON, _ENVOYE}),
    OPTIONS: frozenset({_BROUILLON, _ENVOYE}),
    ETUDE: frozenset({_BROUILLON, _ENVOYE}),
    # QJR557 (D-QJR5-5) — un envoyé se corrige aussi par le calepinage 3D et
    # par « appliquer une taille d'offre » (accepté/refusé/expiré → Réviser).
    CALEPINAGE: frozenset({_BROUILLON, _ENVOYE}),
    TAILLE: frozenset({_BROUILLON, _ENVOYE}),
    # VNT25 (D-VNT-3) — l'échéancier se réécrit même sur un ACCEPTÉ.
    ECHEANCIER: frozenset({_BROUILLON, _ENVOYE, _ACCEPTE}),
}

#: Les statuts CLOS (document engagé ou abandonné) : révisables, jamais
#: modifiables.
STATUTS_CLOS = frozenset({'accepte', 'refuse', 'expire'})


class DevisNonModifiable(Exception):
    """Levée par :func:`exiger_modifiable` — l'appelant la traduit en 409
    ``{detail, statut, revision_possible}`` (ou garde son propre code
    historique, voir les sites d'appel)."""

    def __init__(self, detail, *, statut='', revision_possible=False):
        super().__init__(detail)
        self.detail = detail
        self.statut = statut
        self.revision_possible = revision_possible

    def corps(self):
        return {'detail': self.detail, 'statut': self.statut,
                'revision_possible': self.revision_possible}


def _libelle_statut(devis):
    try:
        return devis.get_statut_display()
    except Exception:  # noqa: BLE001 — objet léger sans choices (D-ENF22-BLE001)
        logger.warning("modifiabilite._libelle_statut : erreur ignorée (mode dégradé)", exc_info=True)
        return str(getattr(devis, 'statut', '') or '')


def _reference_successeur(devis):
    if not getattr(devis, 'superseded_by_id', None):
        return None
    try:
        return devis.superseded_by.reference
    except Exception:  # noqa: BLE001 — successeur supprimé entre-temps (D-ENF22-BLE001)
        logger.warning("modifiabilite._reference_successeur : erreur ignorée (mode dégradé)", exc_info=True)
        return None


#: Un devis que le client a signé électroniquement n'est corrigé par
#: PERSONNE, Directeur compris : le refus le dit à la place du statut, n'est
#: jamais marqué ``passe_outre`` et ne se franchit pas.
RAISON_SIGNE = ('Devis signé électroniquement : il ne peut plus être modifié '
                'par personne, révisez-le')


def signe_electroniquement(devis):
    """Le devis porte-t-il la signature électronique du client ? Le prédicat
    est celui de ``selectors_calepinage.devis_est_signe`` (ACAL2056)."""
    from apps.ventes.selectors_calepinage import devis_est_signe
    return devis_est_signe(devis)


def phrase_du_refus(devis, phrase_equipe):
    """La phrase d'un refus d'édition qu'une garde écrit elle-même :
    ``phrase_equipe``, sauf sur un devis signé électroniquement."""
    if signe_electroniquement(devis):
        return RAISON_SIGNE + '.'
    return phrase_equipe


def revision_possible(devis):
    """D-QJR5-2 — actif ET pas brouillon (envoyé, accepté, refusé, expiré)."""
    return bool(getattr(devis, 'is_active', True)
                and getattr(devis, 'statut', None) != _BROUILLON)


def verdict(devis, geste=ENTETE):
    """Le verdict d'UN geste sur ce devis, sous la forme du contrat
    ``contract_samples/devis_modifiabilite.json`` :
    ``{modifiable, raison_non_modifiable, revision_possible}`` — la raison est
    toujours une chaîne (``''`` quand modifiable)."""
    if geste not in GESTES:
        raise ValueError(f'Geste de modification inconnu : {geste!r}.')
    statut = getattr(devis, 'statut', None)
    actif = bool(getattr(devis, 'is_active', True))
    revisable = revision_possible(devis)
    if not actif:
        ref = _reference_successeur(devis)
        raison = (f'Remplacé par {ref}' if ref
                  else 'Devis archivé : il ne se modifie plus')
        return {'modifiable': False, 'raison_non_modifiable': raison,
                'revision_possible': False}
    agricole = geste == CALEPINAGE and _conception_agricole_figee(devis)
    if statut in GESTES[geste] and not agricole:
        return {'modifiable': True, 'raison_non_modifiable': '',
                'revision_possible': revisable}
    if signe_electroniquement(devis):
        raison = RAISON_SIGNE
    elif agricole:
        raison = RAISON_CONCEPTION_AGRICOLE_ENVOYE
    elif statut == 'accepte':
        raison = 'Devis accepté : révisez-le'
    elif statut in STATUTS_CLOS:
        raison = 'Révisez-le (nouvelle version)'
    else:
        # Statut ouvert mais geste plus étroit (aucun depuis QJR557 ; garde
        # défensive si la table se resserre un jour).
        raison = (f'Devis « {_libelle_statut(devis)} » : révisez-le pour '
                  'faire ce changement')
    return {'modifiable': False, 'raison_non_modifiable': raison,
            'revision_possible': revisable}


def est_modifiable(devis, geste=ENTETE):
    return verdict(devis, geste)['modifiable']


# ── PASSE-OUTRE DU DIRECTEUR (règle fondateur du 03/12/2026) ───────────────
#
# Reda : « je veux pouvoir tout faire ». Le gel d'un devis ACTIF accepté,
# refusé ou expiré est la règle de l'équipe ; pour le Directeur, ce n'est pas
# une impasse : son refus revient marqué ``passe_outre`` (avec la conséquence,
# ``passe_outre_effet``) et, rejouée avec l'en-tête, la MÊME écriture suit le
# chemin normal, sur place, sans V2. Seule source de la règle :
# ``core/passe_outre.py``. Le prédicat :func:`verdict` (servi à l'écran)
# ne change pas : il dit la règle de l'équipe.
#
# JAMAIS OUVERT : un devis INACTIF (remplacé par une révision, archivé) reste
# de l'histoire — ses refus ne sont pas marqués et ne se franchissent pas.
#
# LA TRACE. Le passe-outre est NOTÉ sur la requête (:func:`passe_outre_edition`)
# et écrit UNE fois, à la réponse, par :func:`tracer_passe_outre_edition`
# (``finalize_response`` des vues qui l'ouvrent) : seulement si le geste a
# réellement abouti (2xx), avec le total TTC avant → après quand il a bougé,
# et une note au fil d'activité du devis. Une vue qui ne suit pas la trace
# (``suivre_passe_outre`` jamais appelé) n'ouvre rien : aucun gel ne tombe
# sans sa ligne de journal.

#: Pseudo-geste des dérivations « Reprendre / Garder les valeurs du lead »
#: (garde ``devis_fige``) — hors de la table :data:`GESTES`.
DERIVE = 'DERIVE'

#: Une tranche couverte par un simple BROUILLON de facture, corrigée par le
#: Directeur — hors de la table :data:`GESTES` (aucun gel par statut).
TRANCHE_BROUILLON = 'TRANCHE_BROUILLON'

LIBELLES_GESTES = {
    LIGNES: 'modification des lignes',
    ENTETE: "modification de l'en-tête",
    BOQ: 'ajout des lignes électriques',
    OPTIONS: 'activation d’une option',
    ETUDE: "modification de l'étude",
    CALEPINAGE: 'modification de la conception (calepinage)',
    TAILLE: "application d'une taille d'offre",
    ECHEANCIER: "modification de l'échéancier",
    TRANCHE_BROUILLON: "modification d'une tranche déjà en brouillon de facture",
    DERIVE: 'reprise des valeurs du lead',
}

#: Attribut posé sur la requête HTTP : ``{devis_pk: {gestes, ttc_avant,
#: libelle_statut}}`` — les passe-outre accordés, en attente de leur trace.
_ATTENTE = '_passe_outre_devis'
#: Attribut posé par une vue qui écrit la trace à sa réponse.
_SUIVI = '_passe_outre_devis_suivi'


def gel_par_statut(devis):
    """Le refus d'édition de ce devis est-il un GEL PAR STATUT (devis ACTIF
    accepté / refusé / expiré) — le seul que le Directeur passe outre ?"""
    return (bool(getattr(devis, 'is_active', True))
            and getattr(devis, 'statut', None) in STATUTS_CLOS)


#: D-AGR-16 — les statuts où la conception d'un devis AGRICOLE est en lecture
#: seule alors que la table :data:`GESTES` l'ouvre aux autres marchés : le
#: client a reçu le devis, et la conception ne corrige pas ses lignes.
STATUTS_CONCEPTION_AGRICOLE_FIGEE = frozenset({_ENVOYE})
RAISON_CONCEPTION_AGRICOLE_ENVOYE = (
    'Devis agricole envoyé : révisez-le pour changer sa conception')


def _est_agricole(devis):
    from apps.ventes.models import Devis
    return (getattr(devis, 'mode_installation', None)
            == Devis.ModeInstallation.AGRICOLE)


def _conception_agricole_figee(devis):
    return (getattr(devis, 'statut', None) in STATUTS_CONCEPTION_AGRICOLE_FIGEE
            and _est_agricole(devis))


def gel_du_geste(devis, geste):
    """Le refus de CE geste est-il un gel que le Directeur passe outre ? Le
    gel par statut, plus — pour la seule conception — le devis agricole
    ACTIF envoyé (D-AGR-16) : aucun autre geste ne change sur un envoyé.
    Jamais sur un devis signé électroniquement : fermé pour tous. Tous les
    passe-outre d'un devis (édition, conception, aperçu, resynchro) passent
    par ici."""
    gel = gel_par_statut(devis) or (
        geste == CALEPINAGE and bool(getattr(devis, 'is_active', True))
        and _conception_agricole_figee(devis))
    return bool(gel) and not signe_electroniquement(devis)


def _effet_identite_figee(devis):
    """APOD34 — le bon de commande et les factures portent leur propre client,
    lead et tiers payeur : ceux qui existent déjà sont nommés, ou ``''``."""
    comptes = {}
    for relation in type(devis)._meta.related_objects:
        acces = relation.get_accessor_name()
        if acces in ('bon_commande', 'factures'):
            nombre = (relation.related_model._base_manager
                      .filter(**{relation.field.name: devis}).count())
            if nombre:
                comptes[acces] = _libelle_dependance(relation, nombre)
    if not comptes:
        return ''
    noms = ', '.join(comptes[acces] for acces in sorted(comptes))
    return (f' Les documents déjà créés ({noms}) gardent le client, le lead '
            "et le tiers payeur d'avant.")


def _effet_sur_les_actes(devis):
    """Les actes du dossier contractuel que le nouveau prix touche, nommés ;
    ``''`` quand aucun n'est émis ni signé."""
    from apps.documents.selectors import actes_face_au_prix
    emis, signes = actes_face_au_prix(devis)
    effet = ''
    if emis:
        effet += (" Actes émis qui repassent en brouillon si le prix ou "
                  "l'échéancier change (leur lien client ne vaudra plus) : "
                  f"{', '.join(emis)}.")
    if signes:
        effet += f" Actes signés, inchangés : {', '.join(signes)}."
    return effet


def effet_edition_passe_outre(devis, champs=()):
    """La conséquence, dite au Directeur avant son oui. Lue dans le code :
    BOM du chantier et lignes de facture sont COPIÉS à leur création ; le bon
    de commande lit les totaux du devis et le plan de facturation calcule les
    tranches non facturées sur son TTC courant ; un acte émis que le nouveau
    prix dément redevient un brouillon. Un devis signé électroniquement n'arrive jamais ici (:func:`gel_du_geste`).
    ``champs`` : les champs que le geste change."""
    if getattr(devis, 'statut', None) == _ACCEPTE:
        effet = ('Il reste accepté, même référence. Le chantier et les '
                 'factures déjà créés ne changent pas ; le bon de commande '
                 'et les tranches non facturées suivent le nouveau total.')
        effet += _effet_sur_les_actes(devis)
        if {'client', 'lead', 'tiers_payeur'} & set(champs):
            effet += _effet_identite_figee(devis)
        return effet
    return (f'Il reste « {_libelle_statut(devis)} », même référence et même '
            'lien client.')


def _requete_http(request=None):
    """La requête Django sous-jacente (DRF ``Request._request``), à défaut
    celle que le middleware du journal a posée pour ce fil."""
    if request is None:
        from core import audit_registry
        request = audit_registry.current_request()
    return getattr(request, '_request', request)


def suivre_passe_outre(request):
    """Appelé par une vue qui écrit la trace à sa réponse (son
    ``initial``) : sans lui, :func:`passe_outre_edition` n'accorde rien."""
    http = _requete_http(request)
    if http is not None:
        setattr(http, _SUIVI, True)


def _ttc_ou_none(devis):
    try:
        return ttc_du_devis(devis)
    except Exception:  # noqa: BLE001 — la trace ne bloque jamais (D-ENF22-BLE001)
        logger.warning('passe-outre : TTC illisible (devis %s)',
                       getattr(devis, 'pk', '?'), exc_info=True)
        return None


def passe_outre_edition(devis, geste, request=None):
    """``True`` quand le geste ``geste``, refusé par un gel par statut, est
    franchi par le Directeur (en-tête + droit) : la garde laisse passer et le
    passe-outre est NOTÉ pour sa trace. ``False`` partout ailleurs —
    sans en-tête, pour tout autre compte, sur un devis inactif, ou dans une
    vue qui ne suit pas la trace. ``request`` : à défaut, celle du fil."""
    if devis is None or not gel_du_geste(devis, geste):
        return False
    from core import passe_outre
    http = _requete_http(request)
    if http is None or not getattr(http, _SUIVI, False):
        return False
    if not passe_outre.accorde(request if request is not None else http):
        return False
    _noter_franchi(http, devis, geste)
    return True


def _noter_franchi(http, devis, geste):
    """Le passe-outre ACCORDÉ attend sa trace, écrite à la réponse de la vue
    (:func:`tracer_passe_outre_edition`)."""
    attente = getattr(http, _ATTENTE, None)
    if attente is None:
        attente = {}
        setattr(http, _ATTENTE, attente)
    entree = attente.get(devis.pk)
    if entree is None:
        entree = attente[devis.pk] = {
            'gestes': [], 'ttc_avant': _ttc_ou_none(devis),
            'libelle_statut': _libelle_statut(devis)}
    if geste not in entree['gestes']:
        entree['gestes'].append(geste)


def marquer_refus_edition(corps, devis, request=None, effet=None, geste=None):
    """Le corps d'un refus d'édition, marqué ``passe_outre`` (et son effet)
    pour un Directeur quand le refus est un gel par statut. Inchangé pour tout
    autre compte, pour un devis inactif, et quand le passe-outre vient déjà
    d'être accordé (le refus est alors d'une autre nature). Une vue qui ne
    suit pas la trace ne marque rien : elle n'ouvre rien. ``effet`` : la
    conséquence annoncée, à défaut :func:`effet_edition_passe_outre` ;
    ``geste`` : celui qui est refusé (voir :func:`gel_du_geste`)."""
    if devis is None or not gel_du_geste(devis, geste):
        return corps
    from core import passe_outre
    http = _requete_http(request)
    if http is None or not getattr(http, _SUIVI, False):
        return corps
    requete = request if request is not None else http
    if passe_outre.accorde(requete):
        return corps
    return passe_outre.marquer(
        corps, requete,
        effet=effet if effet else effet_edition_passe_outre(devis))


def passe_outre_deja_accorde(devis, gestes, request=None):
    """Un passe-outre d'un des ``gestes`` a-t-il DÉJÀ été accordé à cette
    requête pour ce devis (:func:`passe_outre_edition`) ? Les couches
    profondes d'un geste franchi (la resynchronisation sous verrou d'une
    taille d'offre ou d'une conception) le relisent au lieu de redemander :
    une seule trace par geste, et rien qui s'ouvre sans lui."""
    if devis is None or not any(gel_du_geste(devis, g) for g in gestes):
        return False
    http = _requete_http(request)
    attente = getattr(http, _ATTENTE, None) if http is not None else None
    entree = (attente or {}).get(getattr(devis, 'pk', None))
    return bool(entree) and any(g in entree['gestes'] for g in gestes)


# ── PASSE-OUTRE DE LA CONCEPTION (calepinage lié d'un devis figé) ──────────
#
# Vague 2 (03/12/2026) — sur un devis ACTIF accepté, refusé ou expiré, le
# Directeur change la conception : le calepinage lié s'écrit (verrou de
# ``apps.calepinage``) et le devis se resynchronise sur place, sans V2, son
# statut intouché. Un seul refus n'est PAS un gel par statut et reste pour
# tous : le devis multi-villa, que l'écran 3D ne conçoit pas
# (:func:`conception_hors_statut`).
#
# D-AGR-16 — le devis AGRICOLE est lié à son calepinage comme les autres
# marchés : sa conception s'écrit en brouillon, elle est en lecture seule une
# fois le devis envoyé, et le Directeur passe outre. P99-15 (décision du
# 23/12/2026) — les LIGNES d'un brouillon suivent la pose
# (``domain.pompage_resync``) ; celles d'un devis sorti du brouillon jamais
# (``resynchronisation._refus_resynchro``).

#: Le refus de resynchroniser les lignes d'un devis agricole sorti du brouillon.
RAISON_LIGNES_AGRICOLE = (
    'Devis agricole déjà sorti du brouillon : le calepinage ne modifie plus '
    'ses lignes. Pour les changer, faites une nouvelle version du devis.')
#: La raison de lecture seule de la conception qui ne vient pas du statut
#: (texte de l'écran 3D, ACAL373 — repris par
#: ``selectors_calepinage.raison_lecture_seule_conception``).
RAISON_CONCEPTION_MULTI_VILLA = (
    'Devis multi-villa : chaque villa porte son propre '
    'calepinage — cet écran ne peut pas en modifier une seule.')


def conception_hors_statut(devis):
    """La raison de lecture seule de la conception qui NE vient PAS du
    statut (multi-villa), ``''`` sinon — jamais franchissable."""
    from apps.ventes.models import LigneDevis
    if LigneDevis.objects.filter(devis_id=getattr(devis, 'pk', None),
                                 groupe_index__gte=1).exists():
        return RAISON_CONCEPTION_MULTI_VILLA
    return ''


def effet_conception_passe_outre(devis):
    """La conséquence d'un passe-outre de la conception : celle de l'édition,
    plus la réécriture du calepinage lié et des lignes qui en suivent (un
    devis agricole garde ses lignes : seule la conception est réécrite)."""
    if _est_agricole(devis):
        return (f'Le devis reste « {_libelle_statut(devis)} », avec ses lignes '
                'et son total. Seule sa conception (le calepinage lié) est '
                'réécrite.')
    return (effet_edition_passe_outre(devis)
            + ' Sa conception (le calepinage lié) est réécrite, et ses lignes '
              'suivent la nouvelle pose à la resynchronisation.')


def passe_outre_conception(devis, request=None):
    """``True`` quand la conception de ce devis figé est franchie par le
    Directeur (geste ``CALEPINAGE``, noté pour sa trace) — jamais pour un
    devis inactif ou multi-villa, ni hors d'une vue qui suit la trace. Déjà
    accordé à cette requête : relu, pas redemandé."""
    if devis is None or not gel_du_geste(devis, CALEPINAGE) \
            or conception_hors_statut(devis):
        return False
    return (passe_outre_deja_accorde(devis, (CALEPINAGE,), request)
            or passe_outre_edition(devis, CALEPINAGE, request))


def marques_conception(devis, request=None):
    """Les clés ``passe_outre`` / ``passe_outre_effet`` à AJOUTER au refus
    d'une écriture de conception (``{}`` pour tout autre compte, un devis
    inactif ou multi-villa, ou une vue qui ne suit pas la trace)."""
    if devis is None or not gel_du_geste(devis, CALEPINAGE) \
            or conception_hors_statut(devis):
        return {}
    marque = marquer_refus_edition({}, devis, request, geste=CALEPINAGE,
                                   effet=effet_conception_passe_outre(devis))
    return {cle: marque[cle] for cle in ('passe_outre', 'passe_outre_effet')
            if cle in marque}


#: Attribut posé sur la requête HTTP le temps d'un APERÇU : les devis dont le
#: gel par statut est levé pour un calcul joué puis annulé (jamais de trace).
_APERCU = '_passe_outre_devis_apercu'


@contextlib.contextmanager
def apercu_conception_franchi(devis, request=None):
    """Le temps d'un APERÇU de resynchronisation (jouée puis annulée : rien
    n'est écrit), le gel par statut de la conception de ce devis tombe quand
    le Directeur l'a passé outre (en-tête + droit) — SANS trace : la ligne au
    journal est celle de l'écriture (``sync-devis``), jamais d'une lecture.
    Sans l'en-tête, pour tout autre compte, un devis inactif ou
    multi-villa, et hors d'une requête HTTP : sans effet, le refus est celui
    de l'équipe (marqué pour le seul Directeur)."""
    from core import passe_outre
    http = _requete_http(request)
    if (devis is None or http is None
            or not gel_du_geste(devis, CALEPINAGE)
            or conception_hors_statut(devis)
            or not passe_outre.accorde(
                request if request is not None else http)):
        yield False
        return
    leves = getattr(http, _APERCU, None)
    if leves is None:
        leves = set()
        setattr(http, _APERCU, leves)
    deja_leve = devis.pk in leves
    leves.add(devis.pk)
    try:
        yield True
    finally:
        if not deja_leve:
            leves.discard(devis.pk)


def apercu_en_cours(devis, request=None):
    """Le gel par statut de ce devis est-il levé pour l'aperçu EN COURS
    (:func:`apercu_conception_franchi`) ? Lu par le refus de la resynchro."""
    http = _requete_http(request)
    leves = getattr(http, _APERCU, None) if http is not None else None
    return bool(leves) and getattr(devis, 'pk', None) in leves


def noter_geste_sans_changement(devis, instance, validated_data, request):
    """APOD35 — AVANT l'écriture : quand chaque champ reçu vaut déjà celui
    d'``instance`` (le devis ou sa ligne), le passe-outre en attente de ce
    devis ne se trace pas."""
    entree = (getattr(_requete_http(request), _ATTENTE, None) or {}).get(
        getattr(devis, 'pk', None))
    if entree and all(
            hasattr(instance, champ)
            and getattr(valeur, 'pk', valeur) == getattr(
                getattr(instance, champ), 'pk', getattr(instance, champ))
            for champ, valeur in validated_data.items()):
        entree['sans_changement'] = True


def _entree_en_attente(devis, request):
    return (getattr(_requete_http(request), _ATTENTE, None) or {}).get(
        getattr(devis, 'pk', None))


def photo_du_contenu(devis, request, champs_entete=()):
    """D1 — le contenu SAISI de ce devis, relu en base : les champs d'en-tête
    reçus, chaque ligne dans son ordre (sans son id ni son rang : le
    remplacement recrée les lignes), les entrées de l'étude. ``None`` quand
    aucun passe-outre n'attend sa trace : rien à comparer."""
    if _entree_en_attente(devis, request) is None:
        return None
    from apps.ventes.domain.etude_schema import ENTREE, SCHEMA
    from apps.ventes.models import Devis, LigneDevis
    connus = {f.name for f in Devis._meta.concrete_fields}
    entete = Devis.objects.filter(pk=devis.pk).values(
        'taux_tva', 'etude_params',
        *(c for c in champs_entete if c in connus)).first() or {}
    etude = entete.pop('etude_params', None)
    lignes = list(LigneDevis.objects.filter(devis_id=devis.pk)
                  .order_by('ordre', 'id').values())
    for ligne in lignes:
        for cle in ('id', 'devis_id', 'ordre'):
            ligne.pop(cle, None)
        # ATOT20 — sans taux propre, la ligne suit celui du devis.
        if ligne.get('taux_tva') is None:
            ligne['taux_tva'] = entete.get('taux_tva')
    return {
        'entete': entete, 'lignes': lignes,
        'etude': {cle: valeur for cle, valeur in (
            etude if isinstance(etude, dict) else {}).items()
            if valeur is not None
            and SCHEMA.get(cle, {}).get('nature') == ENTREE},
    }


def noter_contenu_identique(devis, avant, request, champs_entete=()):
    """D1 — APRÈS l'écriture : le contenu saisi est celui d'``avant``
    (:func:`photo_du_contenu`), le passe-outre en attente ne se trace pas."""
    if avant is not None and avant == photo_du_contenu(
            devis, request, champs_entete):
        _entree_en_attente(devis, request)['sans_changement'] = True


#: Ce qu'une écriture pose à côté du contenu : l'heure, l'auteur, le compteur
#: de versions ; jamais un changement du devis.
_CHAMPS_DE_SUIVI = frozenset({
    'updated_at', 'updated_by_id', 'lock_version', 'total_affiche_range',
    'total_affiche_empreinte', 'pdf_render_meta', 'range_le'})
_CLES_DE_SUIVI = frozenset({
    'captured_at', 'pose_le', 'pose_par', 'modifie_le', 'modifie_par'})


def _sans_suivi(valeur):
    if isinstance(valeur, dict):
        return {cle: _sans_suivi(v) for cle, v in valeur.items()
                if cle not in _CLES_DE_SUIVI}
    if isinstance(valeur, list):
        return [_sans_suivi(v) for v in valeur]
    return valeur


def _photo_du_devis(devis, request):
    """Les lignes (:func:`photo_du_contenu`) et CHAQUE colonne du devis, relues
    en base sans leur horodatage ; ``None`` sans passe-outre en attente."""
    contenu = photo_du_contenu(devis, request)
    if contenu is None:
        return None
    from apps.ventes.models import Devis
    colonnes = Devis.objects.filter(pk=devis.pk).values().first() or {}
    return contenu['lignes'], {
        nom: None if valeur in ({}, []) else _sans_suivi(valeur)
        for nom, valeur in colonnes.items()
        if nom not in _CHAMPS_DE_SUIVI}


@contextlib.contextmanager
def trace_si_change(devis, request):
    """C-APOD-008 — entoure l'écriture d'un geste dont le passe-outre vient
    d'être accordé (BOQ, conception électrique, taille, dérive, surcharges) :
    le devis relu après est celui d'avant, le passe-outre ne se trace pas.
    Une colonne de plus demain compte comme un changement : la trace reste."""
    avant = _photo_du_devis(devis, request)
    yield
    if avant is not None and avant == _photo_du_devis(devis, request):
        _entree_en_attente(devis, request)['sans_changement'] = True


def _tracer_entree(pk, entree, request):
    """Écrit la trace d'UN devis franchi (journal + fil), une seule fois. Lève
    si le journal est en panne : l'appelant décide."""
    from core import passe_outre
    from apps.ventes import activity
    from apps.ventes.models import Devis
    devis = Devis.objects.filter(pk=pk).first()
    if devis is None or entree.get('tracee'):
        return
    user = getattr(request, 'user', None)
    avant, apres = entree['ttc_avant'], _ttc_ou_none(devis)
    if entree.get('sans_changement') and avant == apres:
        return
    libelles = [LIBELLES_GESTES.get(g, g) for g in entree['gestes']]
    geste = "%s d'un devis « %s »" % (
        ' et '.join(libelles), entree['libelle_statut'])
    changes = None
    if avant is not None and apres is not None and avant != apres:
        changes = [{'field': 'total_ttc', 'old': str(avant),
                    'new': str(apres)}]
        geste += f' (total TTC {avant} → {apres})'
    passe_outre.tracer(devis, geste, request=request, changes=changes)
    activity.log_devis_note(
        devis, user if getattr(user, 'is_authenticated', False) else None,
        f'{passe_outre.PREFIXE_JOURNAL} : {geste}.')
    entree['tracee'] = True


def tracer_passe_outre_edition(request, status_code, *, rien_ecrit=False):
    """À la réponse : UNE ligne « Passe-outre du directeur : … » au journal
    d'activité et une note au fil du devis, par devis dont un gel a été
    franchi — seulement si la réponse dit que le geste a abouti (2xx). Le
    total TTC avant → après entre dans ``changes`` quand il a bougé. Jamais
    bloquant. ``rien_ecrit`` : la réponse dit que le geste n'a RIEN changé
    (document identique) — le journal note ce qui a été modifié, jamais une
    question posée : aucune ligne."""
    http = _requete_http(request)
    attente = getattr(http, _ATTENTE, None) if http is not None else None
    if not attente:
        return
    setattr(http, _ATTENTE, {})
    if rien_ecrit or not (200 <= int(status_code or 0) < 300):
        return
    for pk, entree in attente.items():
        try:
            _tracer_entree(pk, entree, request)
        except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
            logger.warning('passe-outre : trace non écrite (devis %s)', pk,
                           exc_info=True)


# ── SUPPRIMER UN DEVIS : CE QUI EN DÉPEND (passe-outre, 03/12/2026) ────────
#
# Le Directeur supprime un devis à tout statut TANT QUE RIEN N'EN DÉPEND.
# Lecture GÉNÉRIQUE de tout ce qui pointe vers le devis (``_meta`` — aucun
# import d'un autre app) : ce qui part avec lui est NOMMÉ (ses parties), ce qui
# s'en détache sans dommage est DIT, et tout le reste — bon de commande,
# facture, chantier, signature du client, dossier réglementaire, autre
# version, et toute relation ajoutée demain — RETIENT la suppression, qui
# n'est alors pas franchissable : chaque document se retire d'abord par son
# propre geste. Une suppression ne prend jamais un autre document avec elle et
# ne détache jamais en silence un chantier ou une facture.

#: Les parties du devis, supprimées avec lui (accessor → libellé).
PARTIES_DU_DEVIS = {
    'lignes': 'ses lignes',
    'lots': 'ses lots',
    'config_snapshots': 'son historique de configuration',
    'activites': "son fil d'activité",
    'email_logs': 'son journal des e-mails',
    'nudge_logs': 'son journal des relances automatiques',
    'share_links': 'ses liens de partage (le lien client cessera de marcher)',
}
#: Ce qui se détache du devis sans être supprimé (accessor → libellé).
DETACHES_DU_DEVIS = {
    'relance_etapes': 'ses étapes de relance perdent leur lien au devis',
    'calepinages': 'sa conception (calepinage) reste, détachée du devis',
    'variantes_calepinage': 'ses variantes de calepinage restent, détachées '
                            'du devis',
}
#: Libellés lisibles des dépendances fréquentes (sinon le nom du modèle).
_LIBELLES_DEPENDANCES = {
    'bon_commande': ('bon de commande', 'bons de commande'),
    'factures': ('facture', 'factures'),
    'lignes_facture_consolidee': ('ligne de facture consolidée',
                                  'lignes de facture consolidée'),
    'installations': ('chantier', 'chantiers'),
    'signature': ('signature électronique du client',
                  'signatures électroniques du client'),
    'signatures_archivees': ('signature archivée', 'signatures archivées'),
    'versions_enfants': ('version ou variante dérivée',
                         'versions ou variantes dérivées'),
    'remplace': ('version précédente acceptée',
                 'versions précédentes acceptées'),
    'variantes_cpq': ('variante', 'variantes'),
    'renouvellements': ('renouvellement', 'renouvellements'),
}

#: La preuve rangée par « Accepter » au bureau : aucune signature du client.
LIBELLE_ACCEPTATION_BUREAU = "1 acceptation enregistrée au bureau"


def _libelle_dependance(relation, nombre):
    noms = _LIBELLES_DEPENDANCES.get(relation.get_accessor_name())
    if noms is None:
        meta = relation.related_model._meta
        noms = (str(meta.verbose_name), str(meta.verbose_name_plural))
    nom = noms[0] if nombre == 1 else noms[1]
    return f'{nombre} {nom[:1].lower()}{nom[1:]}'


def dependances_suppression_devis(devis):
    """``{bloquants, parties, detaches}`` de la suppression de ``devis`` :
    listes de libellés français (« 1 facture », « ses lignes »…). Compte les
    lignes PHYSIQUES (``_base_manager`` : une ligne mise à la corbeille pointe
    encore vers le devis). ``remplace`` (versions que ce devis remplace) n'est
    pas bloquant hors accepté : la suppression les réactive
    (``revision.abandonner_revision``) — c'est dit dans ``detaches``."""
    bloquants, parties, detaches = [], [], []
    for relation in type(devis)._meta.related_objects:
        acces = relation.get_accessor_name()
        nombre = (relation.related_model._base_manager
                  .filter(**{relation.field.name: devis}).count())
        if not nombre:
            continue
        if acces in PARTIES_DU_DEVIS:
            parties.append(PARTIES_DU_DEVIS[acces])
        elif acces in DETACHES_DU_DEVIS:
            detaches.append(DETACHES_DU_DEVIS[acces])
        elif acces == 'remplace' and getattr(devis, 'statut', None) != _ACCEPTE:
            refs = ', '.join(type(devis)._base_manager.filter(
                superseded_by=devis).order_by('pk')
                .values_list('reference', flat=True))
            detaches.append(f'{refs} redevient la version en vigueur')
        elif acces == 'signature' and not signe_electroniquement(devis):
            bloquants.append(LIBELLE_ACCEPTATION_BUREAU)
        else:
            bloquants.append(_libelle_dependance(relation, nombre))
    return {'bloquants': bloquants, 'parties': parties, 'detaches': detaches}


def effet_suppression_devis(dependances, devis=None):
    """La conséquence d'une suppression, en une phrase (et le lead, quand le
    devis en a un : aucun abonné ne le change à la suppression)."""
    morceaux = list(dependances.get('parties') or [])
    effet = ('Le devis disparaît avec %s.' % ', '.join(morceaux) if morceaux
             else 'Le devis disparaît.')
    if dependances.get('detaches'):
        detaches = ' ; '.join(dependances['detaches'])
        effet += ' ' + detaches[:1].upper() + detaches[1:] + '.'
    if getattr(devis, 'lead_id', None):
        effet += ' Le lead reste à son étape actuelle.'
        if devis.statut == _ACCEPTE:
            from apps.crm.selectors import commission_a_payer_du_lead
            commission = commission_a_payer_du_lead(
                devis.lead_id, devis.company_id)
            if commission:
                montant = f'{commission:,.2f}'.replace(',', ' ').replace(
                    '.', ',')
                effet += (f" La commission d'apporteur de {montant} MAD à "
                          'payer reste due.')
    return effet


def exiger_modifiable(devis, geste):
    """Lève :class:`DevisNonModifiable` si ``geste`` n'est pas permis."""
    v = verdict(devis, geste)
    if not v['modifiable']:
        raise DevisNonModifiable(
            v['raison_non_modifiable'],
            statut=str(getattr(devis, 'statut', '') or ''),
            revision_possible=v['revision_possible'])
    return v


# ── ADEV7 (C-ADEV-002) — UNE VERSION REMPLACÉE EST HORS JEU ────────────────
#
# Distinct de la table d'ÉDITION ci-dessus : les gestes de CYCLE DE VIE
# (accepter, refuser, envoyer, relancer) ne lisent ici QUE la règle « version
# en jeu » — leurs propres conditions de statut restent à leurs sites
# (``accept_devis``, ``refuser``, ``mark_devis_sent``). Une V1 révisée
# (``is_active=False``) n'accepte AUCUN de ces gestes : la refuser émettait
# ``devis_refused`` et clôturait le lead alors que la V2 vit ; la renvoyer
# relançait le client sur une proposition caduque. Une seule règle, partagée
# avec la garde QJR520 de l'acceptation. Lecture seule (règle #4).

ACCEPTER = 'ACCEPTER'
REFUSER = 'REFUSER'
ENVOYER = 'ENVOYER'
RELANCER = 'RELANCER'
GESTES_CYCLE = frozenset({ACCEPTER, REFUSER, ENVOYER, RELANCER})
MESSAGE_HORS_JEU = "Ce devis n'est plus en jeu : un devis refusé ou expiré ne s'envoie plus."
CODE_VERSION_REMPLACEE = 'version_remplacee'


def successeur_actif(devis):
    """VNT24 — ``{id, reference}`` de la TÊTE de chaîne : le devis au bout de
    ``superseded_by`` (jamais ``version_parent``, partagé avec variantes et
    gammes) ; ``None`` sans successeur. V1 → V2 → V3 : V1 et V2 désignent V3."""
    from apps.ventes.models import Devis
    pk, tete, vus = getattr(devis, 'superseded_by_id', None), None, set()
    while pk and pk not in vus:
        vus.add(pk)
        ligne = (Devis.objects.filter(pk=pk, company_id=devis.company_id)
                 .values('id', 'reference', 'superseded_by_id').first())
        if ligne is None:
            break
        tete = {'id': ligne['id'], 'reference': ligne['reference']}
        pk = ligne['superseded_by_id']
    return tete


#: Décision de Reda du 20/12/2026 — la phrase du client tant que la nouvelle
#: version de son devis est encore un brouillon.
MESSAGE_EN_PREPARATION = 'Une nouvelle version de ce devis est en préparation.'


def en_preparation(devis):
    """Vrai quand ``devis`` est remplacé (révision) par une version encore
    BROUILLON : son lien client se lit, rien ne s'y signe (décision de Reda
    du 20/12/2026). Un accepté garde ses propres règles."""
    from apps.ventes.models import Devis
    if (devis is None or getattr(devis, 'is_active', True)
            or getattr(devis, 'statut', '') == Devis.Statut.ACCEPTE):
        return False
    tete = successeur_actif(devis)
    return tete is not None and Devis.objects.filter(
        pk=tete['id'], statut=Devis.Statut.BROUILLON).exists()


def message_version_remplacee(devis, successeur=None):
    """Le message unique d'une version hors jeu (repris de QJR520) ; il
    nomme la TÊTE de chaîne (VNT24)."""
    successeur = successeur or successeur_actif(devis)
    ref = successeur['reference'] if successeur else None
    if ref:
        return f'Cette proposition a été remplacée par {ref}.'
    return "Cette proposition n'est plus active."


def geste_cycle_permis(devis, geste):
    """``(permis, message)`` — un geste de cycle de vie sur ce devis est-il
    permis au regard de la version en jeu ? ``message`` vaut ``''`` quand
    permis."""
    if geste not in GESTES_CYCLE:
        raise ValueError(f'Geste de cycle de vie inconnu : {geste!r}.')
    if not bool(getattr(devis, 'is_active', True)):
        return False, message_version_remplacee(devis)
    # AMSG38 — un devis refusé ou expiré ne s'ENVOIE ni ne se RELANCE plus.
    if geste in (ENVOYER, RELANCER) and getattr(devis, 'statut', '') in ('refuse', 'expire'):
        return False, MESSAGE_HORS_JEU
    return True, ''


def corps_version_remplacee(devis, detail=None):
    """LE corps 409 ``{detail, code, successeur}`` (contrats
    ``devis_refuser.json`` / ``devis_prix_negocie.json``) — repris tel quel
    par accepter, réviser, refuser et envoyer (VNT24). ``successeur`` =
    ``{id, reference}`` de la tête de chaîne, ``None`` pour un archivé."""
    successeur = successeur_actif(devis)
    return {'detail': detail or message_version_remplacee(devis, successeur),
            'code': CODE_VERSION_REMPLACEE, 'successeur': successeur}


# ── VNT25 — LE GESTE ÉCHÉANCIER (brouillon / envoyé / ACCEPTÉ) ─────────────
#
# D-VNT-3 : la valeur d'acompte tapée écrit l'échéancier du devis, même
# accepté. Règle (AGNR12 étendue) : une tranche COUVERTE par une facture
# (émise ; brouillon aussi par défaut) reste inchangée ; Σ des tranches NON
# dernières ≤ prix convenu et un acompte ≥ prix convenu est refusé ; la
# DERNIÈRE vaut le reste (en MAD hors tout-%) ; tout en % ⇒ total 100.
# 15 000 MAD + 60 % (29 400) = 44 400 ≤ 49 000 : permis (« Σ des valeurs
# déclarées ≤ TTC » refusait 49 300). Le statut n'est jamais écrit (règle #4).

CODE_SOMME_INVALIDE = 'somme_invalide'
CODE_TRANCHE_FACTUREE = 'tranche_facturee'
CODE_ECHEANCIER_INVALIDE = 'echeancier_invalide'


class EcheancierRefuse(Exception):
    """Refus du geste ÉCHÉANCIER : ``corps()`` = ``{detail, code[, tranche]}``
    (contrat ``devis_echeancier.json``) ; ``status`` = 400 ou 409.
    ``marque`` : les clés du passe-outre, pour le seul Directeur."""

    def __init__(self, detail, *, code, status=400, tranche=None, marque=None):
        super().__init__(detail)
        self.detail, self.code, self.status = detail, code, status
        self.tranche, self.marque = tranche, marque or {}

    def corps(self):
        corps = {'detail': self.detail, 'code': self.code, **self.marque}
        if self.tranche is not None:
            corps['tranche'] = self.tranche
        return corps


def _entree_stockee(entree):
    """Une tranche du contrat ``{cle, libelle, unite, valeur}`` sous la forme
    stockée ``{type, libelle, unite, pct_or_montant}`` (le reste intouché)."""
    if not isinstance(entree, dict) or 'pct_or_montant' in entree \
            or 'valeur' not in entree:
        return entree
    sortie = {k: v for k, v in entree.items() if k not in ('cle', 'valeur')}
    sortie['pct_or_montant'] = entree['valeur']
    if entree.get('cle') and not sortie.get('type'):
        sortie['type'] = str(entree['cle']).split('#')[0]
    return sortie


def regle_somme_vente(tranches, prix_convenu):
    """PURE — délégué de LA règle d'AGNR49 (``utils.echeancier.
    regle_somme_echeancier``) : ``(montants des NON dernières, reste)`` ; son
    refus devient :class:`EcheancierRefuse` ``somme_invalide`` (VNT66)."""
    from apps.ventes.utils.echeancier import (
        EcheancierIncoherent, regle_somme_echeancier)
    try:
        return regle_somme_echeancier(tranches, prix_convenu)
    except EcheancierIncoherent as exc:
        raise EcheancierRefuse(str(exc), code=CODE_SOMME_INVALIDE)


def echeancier_au_reste(entrees, total_ttc):
    """AGNR50 — LA règle d'AGNR49 sur des entrées STOCKÉES (PATCH/PUT,
    ``atomic``) : dès qu'une tranche est en MAD, la dernière devient le reste
    en MAD (autres clés gardées) ; lève ``EcheancierIncoherent`` (409). Tout
    en %, vide, illisible ou TTC nul : entrées rendues telles quelles."""
    from apps.ventes.utils.echeancier import (
        UNITE_MONTANT, UNITE_PCT, EcheancierInvalide, regle_somme_echeancier,
        valider_echeancier)
    try:
        tranches = valider_echeancier(entrees, controler_somme=False)
    except EcheancierInvalide:
        return entrees
    if not total_ttc or all(t['unite'] == UNITE_PCT for t in tranches):
        return entrees
    _montants, reste = regle_somme_echeancier(tranches, total_ttc)
    return list(entrees[:-1]) + [dict(
        entrees[-1], pct_or_montant=float(reste), unite=UNITE_MONTANT)]


def ttc_du_devis(devis):
    """AGNR63 — le TTC de l'option effective, relu en base (lignes fraîches)."""
    from apps.ventes.utils.options import option_totaux
    return option_totaux(type(devis).objects.get(pk=devis.pk))['ttc']


def rebaser_echeancier(devis, *, ttc_avant=None):
    """AGNR63 — LA règle d'AGNR49 (:func:`echeancier_au_reste`) re-jouée au
    TTC COURANT après un geste qui l'a changé (remise, ligne, étude, taille,
    prix négocié) : dernière tranche = reste en MAD ; dépassement ⇒
    ``EcheancierIncoherent`` (l'appelant annule son geste). ``ttc_avant``
    égal au TTC courant ⇒ rien (donnée d'hier jamais réécrite sans geste)."""
    from apps.ventes.utils.options import option_totaux
    frais = type(devis).objects.get(pk=devis.pk)
    ttc = option_totaux(frais)['ttc']
    if not frais.echeancier or (ttc_avant is not None and ttc == ttc_avant):
        return frais.echeancier
    nouveau = echeancier_au_reste(frais.echeancier, ttc)
    if nouveau != frais.echeancier:
        type(devis).objects.filter(pk=devis.pk).update(echeancier=nouveau)
        devis.echeancier = nouveau
    return nouveau


def rebaser_echeancier_ou_409(devis, *, ttc_avant=None):
    """AGNR63 — :func:`rebaser_echeancier` ; un refus devient le 409
    ``{echeancier}`` (``ConflitEtat``), levé SOUS la transaction du geste."""
    from apps.ventes.utils.echeancier import EcheancierIncoherent
    from core.conflit_etat import ConflitEtat
    try:
        return rebaser_echeancier(devis, ttc_avant=ttc_avant)
    except EcheancierIncoherent as exc:
        raise ConflitEtat({'echeancier': [str(exc)]})


def _franchir_tranche_brouillon(devis):
    """``(franchie ?, marque du refus)`` — une tranche couverte par un simple
    BROUILLON de facture se corrige par le Directeur (en-tête + droit, trace à
    la réponse) : rien n'est encore émis, et la facture demande ensuite quel
    montant garder (``montant_devis_divergent``). Sans en-tête, son refus est
    marqué ; tout autre compte garde le refus nu."""
    from core import passe_outre
    http = _requete_http()
    if http is None or not getattr(http, _SUIVI, False):
        return False, {}
    if passe_outre.accorde(http):
        _noter_franchi(http, devis, TRANCHE_BROUILLON)
        return True, {}
    return False, passe_outre.marquer({}, http, effet=(
        'La facture en brouillon garde son montant : ouvrez-la ensuite pour '
        'prendre celui du devis.'))


def _exiger_couvertes_inchangees(devis, plan, tranches, figer_brouillons):
    """409 ``tranche_facturee`` si une tranche couverte (émise ; brouillon
    quand ``figer_brouillons``, sauf passe-outre du Directeur) disparaît ou
    change (unité, valeur, libellé)."""
    from decimal import Decimal

    from apps.ventes.utils.echeancier import cles_tranches
    neuves = dict(zip(cles_tranches(tranches), tranches))
    figes = ('emise', 'brouillon') if figer_brouillons else ('emise',)
    for t in plan['tranches']:
        n = neuves.get(t['cle'])
        if t['statut'] not in figes or (
                n is not None and n['unite'] == t['unite']
                and n['libelle'] == t['libelle']
                and Decimal(str(n['valeur'])) == Decimal(str(t['valeur']))):
            continue
        marque = {}
        if t['statut'] == 'brouillon' and n is not None:
            franchie, marque = _franchir_tranche_brouillon(devis)
            if franchie:
                continue
        raise EcheancierRefuse(
            f"La tranche « {t['libelle']} » est déjà facturée : elle ne peut "
            'plus être modifiée.', code=CODE_TRANCHE_FACTUREE, status=409,
            tranche={'cle': t['cle'], 'libelle': t['libelle']}, marque=marque)


def _echeancier_a_ecrire(entries, prix_convenu):
    """``(entrées stockées, tranches normalisées)`` des tranches reçues : la
    forme puis la règle d'argent (hors tout-%, la dernière devient le reste en
    MAD). Lève :class:`EcheancierRefuse`."""
    from apps.ventes.utils.echeancier import (
        UNITE_MONTANT, UNITE_PCT, EcheancierInvalide, valider_echeancier)
    entrees = [_entree_stockee(e) for e in (entries or [])]
    try:
        tranches = valider_echeancier(entrees, controler_somme=False)
    except EcheancierInvalide as exc:
        raise EcheancierRefuse(str(exc), code=CODE_ECHEANCIER_INVALIDE)
    _montants, reste = regle_somme_vente(tranches, prix_convenu)
    if any(t['unite'] != UNITE_PCT for t in tranches):
        entrees[-1] = dict(entrees[-1], pct_or_montant=float(reste),
                           unite=UNITE_MONTANT)
        tranches[-1] = dict(tranches[-1], valeur=float(reste),
                            unite=UNITE_MONTANT)
    return entrees, tranches


def _tranches_comparables(tranches):
    from decimal import Decimal

    from apps.ventes.utils.echeancier import cles_tranches
    sortie = []
    for cle, tranche in zip(cles_tranches(tranches), tranches):
        t = dict(tranche, cle=cle, valeur=Decimal(str(tranche['valeur'])))
        if t.get('jalon') == t['key']:
            t.pop('jalon')  # CIQ212 — la clé dit déjà le jalon
        sortie.append(t)
    return sortie


def echeancier_identique(devis, entries):
    """C-APOD-008 — les tranches reçues sont-elles DÉJÀ celles du devis (son
    échéancier, à défaut celui de la société) ? Mêmes clés, libellés, unités,
    valeurs, dates : rien à écrire. Des tranches refusées ne le sont pas."""
    from apps.ventes.utils.echeancier import tranches_normalisees
    from apps.ventes.vente_facturation import plan_facturation
    try:
        _entrees, neuves = _echeancier_a_ecrire(
            entries, plan_facturation(devis)['prix_convenu_ttc'])
    except EcheancierRefuse:
        return False
    return (_tranches_comparables(neuves)
            == _tranches_comparables(tranches_normalisees(devis)))


def controler_echeancier_vente(devis, entries, *, figer_brouillons=True,
                               passe_outre=False):
    """VNT25 — LE contrôle du geste ÉCHÉANCIER (lecture seule). Rend les
    entrées À ÉCRIRE dans ``Devis.echeancier`` (forme stockée ; hors tout-%
    la dernière devient le reste en MAD). Lève :class:`DevisNonModifiable`
    (statut ou version hors jeu) ou :class:`EcheancierRefuse` (400
    ``echeancier_invalide`` / ``somme_invalide``, 409 ``tranche_facturee``).
    ``figer_brouillons=False`` : l'écrivain d'acompte (VNT28) qui édite son
    propre brouillon dans le même geste. Sur un accepté, l'écrivain trace par
    ``consigner_correction_apres_envoi(..., apres_acceptation=True)``.

    Passe-outre du directeur (vague 2) — ``passe_outre=True`` (la vue l'a
    accordé, :func:`passe_outre_edition`) lève le seul gel PAR STATUT d'un
    devis ACTIF refusé ou expiré, relu ici sous le verrou de la chaîne. La
    règle d'argent et les tranches ÉMISES restent pour tous ; une tranche en
    simple brouillon se franchit (:func:`_franchir_tranche_brouillon`)."""
    from apps.ventes.vente_facturation import plan_facturation
    if not (passe_outre and gel_par_statut(devis)):
        exiger_modifiable(devis, ECHEANCIER)
    plan = plan_facturation(devis)
    entrees, tranches = _echeancier_a_ecrire(entries, plan['prix_convenu_ttc'])
    _exiger_couvertes_inchangees(devis, plan, tranches, figer_brouillons)
    return entrees


# ── QJR518 — UNE CORRECTION APRÈS ENVOI EST TRACÉE À UN SEUL POINT ─────────
#
# D-QJR5-1 : un devis ENVOYÉ se corrige SUR PLACE — même référence, même lien
# public, statut « envoyé » intouché. Mais l'état que le client a vu ne doit
# pas disparaître (replace-lines recrée les lignes, nouveaux ids), et la
# correction doit se voir : chatter du devis ET du lead, « Document mis à jour
# le … » sur la page publique (``etude_params.resync_apres_envoi``).
#
# LE PATRON, À CHAQUE SITE D'ÉCRITURE (pipeline MODE_ECRIRE / RECONCILIER,
# perform_update, etude-params, overrides, LigneDevisViewSet,
# catalogue_events) :
#
#     avant = debut_de_geste_devis(devis, user)   # AVANT la 1re écriture
#     ... écritures ...
#     fin_de_geste_devis(devis, user, avant=avant, objet='…')
#
# ``debut`` ne fait rien hors ENVOYÉ (rend ``None``) ; sur un envoyé il prend
# l'instantané (dédoublonné : un contenu identique au dernier n'en crée pas un
# second) et rend l'empreinte VISIBLE. ``fin`` compare : SEULEMENT si un
# contenu visible a changé, ``consigner_correction_apres_envoi`` écrit la
# trace. Aucun événement core ici (``devis_corrige_apres_envoi`` relève de
# QJR660). Le statut n'est JAMAIS écrit (règle #4).

#: Les champs d'une ligne que le client voit (jamais ``prix_achat``, jamais
#: l'id — replace-lines recrée les lignes, un id neuf n'est pas un changement).
_CHAMPS_LIGNE_VISIBLES = (
    'type_ligne', 'produit_id', 'designation', 'quantite', 'prix_unitaire',
    'remise', 'taux_tva', 'optionnelle', 'variante', 'groupe_index',
    'groupe_label',
)
#: L'en-tête CLIENT (ce que le PDF / la proposition impriment).
_CHAMPS_ENTETE_VISIBLES = (
    'client_id', 'date_validite', 'taux_tva', 'remise_globale', 'echeancier',
)
#: ADEV18 — nom PUBLIC de la même liste : l'instantané restaurable
#: (``historique_config.configuration_devis_contenu``) la lit pour porter
#: chaque champ d'en-tête que l'empreinte compare — une seule source.
CHAMPS_ENTETE_VISIBLES = _CHAMPS_ENTETE_VISIBLES
_LIBELLES = {
    'lignes': 'lignes',
    'entete': 'en-tête',
    'note': 'note',
    'option': 'option recommandée',
    'conception': 'conception',
    'etude': 'étude',
}
#: ADVS25 — entrées d'écran que le client ne lit pas dans l'étude : l'attribution
#: (snapshot + marqueur CAPI posés à l'acceptation) et l'option (déjà ``option``).
_ETUDE_HORS_EMPREINTE = frozenset({'attribution', 'recommended_option'})
#: ADVS25 — la resynchro du calepinage réécrit elle-même ces entrées, dérivées de
#: la conception et des lignes (déjà comparées) : un layout renvoyé à l'identique
#: n'est pas une correction, même quand il les pose pour la première fois.
_ETUDE_REECRITE_PAR_CALEPINAGE = frozenset({'scenario', 'toiture'})
#: QJR557 — les gestes NOMMÉS dans le chatter (« corrigé après envoi :
#: calepinage (lignes) »). Les autres objets gardent le résumé seul.
_OBJETS_NOMMES = {
    'calepinage': 'calepinage',
    'taille': "taille d'offre",
    # ADEV19 — l'option activée par le CLIENT sur sa page publique.
    'option client': 'option client',
}


def _etude_saisie(etude):
    """ADVS25 (C-ADVS-044) — l'étude SAISIE à l'écran : la liste vient du SCHÉMA
    (entrées de propriétaire ECRAN) ; sorties du moteur et marqueur
    ``resync_apres_envoi`` (CALEPINAGE) n'y entrent jamais. Valeur nulle = absente."""
    from apps.ventes.domain.etude_schema import ECRAN, ENTREE, SCHEMA
    return {cle: valeur for cle, valeur in etude.items()
            if valeur is not None and cle not in _ETUDE_HORS_EMPREINTE
            and SCHEMA.get(cle, {}).get('proprietaire') == ECRAN
            and SCHEMA[cle]['nature'] == ENTREE}


def empreinte_visible(devis):
    """Ce que le CLIENT voit de ce devis, relu en BASE (jamais l'instance en
    mémoire, qui peut être périmée ou déjà mutée) : ``{lignes, entete, note,
    option, conception, etude, tranches, regles}``.

    ACAL2065 R2 (choix le plus sûr, à confirmer par le fondateur) — ``regles``
    = le niveau de règles de calcul : il change les chiffres que la page montre
    sans toucher au contenu saisi (montée au niveau 15, retour arrière). Une
    page lue avant la montée ne fait donc jamais accepter d'anciens chiffres :
    409 ``empreinte_perimee``, puis acceptée après rechargement. Conséquence :
    l'empreinte de tous les devis change une fois au déploiement. Hors de
    l'en-tête (``CHAMPS_ENTETE_VISIBLES`` reste la liste restaurable) ; les
    gestes tracés (:func:`fin_de_geste_devis`) ne comparent que leurs clés."""
    from apps.ventes.models import Devis, LigneDevis
    from apps.ventes.utils.echeancier import tranches_normalisees

    relu = Devis.objects.select_related('company').filter(pk=devis.pk).first()
    ligne_devis = (Devis.objects.filter(pk=devis.pk)
                   .values(*_CHAMPS_ENTETE_VISIBLES, 'note', 'etude_params',
                           'layout_hash', 'regles_calcul')
                   .first()) or {}
    # ATOT20 — une ligne sans taux (« Vide = taux global du devis ») et la
    # même ligne réécrite avec le taux du DEVIS sont le MÊME contenu visible :
    # le taux comparé est le taux EFFECTIF, sinon réenregistrer à l'identique
    # une ligne ancienne d'un envoyé tracerait une fausse correction.
    i_taux = _CHAMPS_LIGNE_VISIBLES.index('taux_tva')
    taux_devis = ligne_devis.get('taux_tva')

    def _visible(ligne):
        valeurs = list(ligne)
        if valeurs[i_taux] is None:
            valeurs[i_taux] = taux_devis
        return tuple(str(v) if v is not None else None for v in valeurs)

    lignes = [
        _visible(ligne)
        for ligne in LigneDevis.objects.filter(devis_id=devis.pk)
        .order_by('ordre', 'id').values_list(*_CHAMPS_LIGNE_VISIBLES)
    ]
    etude = ligne_devis.get('etude_params') or {}
    if not isinstance(etude, dict):
        etude = {}
    return {
        'lignes': lignes,
        'entete': tuple(str(ligne_devis.get(c)) for c in
                        _CHAMPS_ENTETE_VISIBLES),
        'note': (ligne_devis.get('note') or '').strip(),
        'option': str(etude.get('recommended_option') or ''),
        # ACAL41 (C-ACAL-090, D-ACAL-21) — la CONCEPTION imprimée : l'empreinte
        # « imprimée » du layout (``geometrie.layout_hash`` étendue par ACAL40 :
        # pans, surfaces de pose, exclusions, module, batterie, ombrage dessiné,
        # horizon) relue en base. Une correction d'un ENVOYÉ qui ne déplace que
        # des panneaux ou ne retouche que l'ombrage est ainsi tracée.
        'conception': ligne_devis.get('layout_hash') or '',
        'etude': _etude_saisie(etude),
        # ASOC40 (D-ASOC-1) — tranches EFFECTIVES : échéancier propre, sinon jalons société.
        'tranches': [(t.get('key'), str(t.get('valeur')), t.get('unite'))
                     for t in (tranches_normalisees(relu) if relu else [])],
        # ACAL2065 R2 — le niveau de règles (voir la docstring).
        'regles': ligne_devis.get('regles_calcul'),
    }


#: ADEV96 — les chiffres de l'étude C&I SCELLÉS (projection ``chiffres_cles``
#: de ``quote_engine/ci/synthese``, celle que lisent la page et le PDF) :
#: kWc, production, consommation, autoconsommation, couverture, économie de
#: l'année 1 et sa base, retour, revente, « sous réserve ».
CLES_CHIFFRES_SCELLES = (
    'kwc', 'production_kwh_an', 'conso_kwh_an', 'taux_autoconso_pct',
    'taux_couverture_pct', 'economie_annuelle_mad', 'base_economie',
    'payback_ans', 'revente_kwh_an', 'revente_mad_an', 'sous_reserve',
)


class SyntheseCiIllisible(Exception):
    """C (revue du 24/10/2026) — l'étude C&I d'un devis commercial /
    industriel n'a pas pu être lue (``synthese_ci_lue(strict=True)``)."""


def synthese_ci_lue(devis, link=None, *, strict=False):
    """ADEV96 — la ``synthese_ci`` que la page ``/proposition`` montre : MÊME
    fonction que le PDF, sur la charge moteur assainie (``_strip_confidential
    _deep``) ; argent retiré quand la section « économies » n'est pas servie
    sur ``link``. ``None`` hors commercial / industriel (sans rendu moteur).
    Point de sauvegarde : appelée DANS la transaction d'acceptation, un
    incident de lecture ne la rend jamais invalide (``None``, journalisé).

    ``strict=True`` (le sceau de l'acceptation) : l'incident lève
    :class:`SyntheseCiIllisible` au lieu de rendre ``None`` — un devis C&I ne
    se scelle jamais SANS son étude en silence (refus « fermé »)."""
    mode = str(getattr(devis, 'mode_installation', '') or '').strip().lower()
    if devis is None or mode not in ('commercial', 'industriel'):
        return None
    from django.db import transaction
    from apps.ventes.public.noyau import _strip_confidential_deep
    from apps.ventes.public.payload_economie import _sans_internes_bancables
    from apps.ventes.quote_engine.builder import build_quote_data
    from apps.ventes.quote_engine.ci.synthese import synthese_ci
    opts = {'pdf_mode': 'full'}
    if (getattr(link, 'token', '') or '').strip():
        opts['share_token'] = link.token.strip()
    try:
        with transaction.atomic():
            # Les MÊMES étapes que ``proposal_data`` avant sa ``synthese_ci``.
            synthese = synthese_ci(_sans_internes_bancables(
                _strip_confidential_deep(build_quote_data(devis, opts))))
    except Exception as exc:  # noqa: BLE001 — lecture : page sans étude ; sceau (strict) : refus fermé (D-ENF22-BLE001)
        logger.warning('ADEV96 : synthèse C&I illisible (devis %s)',
                       getattr(devis, 'reference', '?'), exc_info=True)
        if strict:
            raise SyntheseCiIllisible(str(exc)) from exc
        return None
    if synthese is not None and link is not None \
            and not link.section_servie('economies'):
        synthese = {cle: val for cle, val in synthese.items() if cle != 'argent'}
    return synthese


def figures_etude_scellees(synthese):
    """ADEV96 — ce que le sceau couvre de l'étude C&I : les chiffres de
    :data:`CLES_CHIFFRES_SCELLES`, les indicateurs (retour, TRI et son
    horizon), l'économie de l'année 1 HT/TTC, les hypothèses chiffrées du bloc
    argent et les CLÉS des hypothèses imprimées. ``None`` sans synthèse (hors
    C&I) : le contenu scellé est alors celui d'avant, à l'octet."""
    if not isinstance(synthese, dict):
        return None
    from apps.ventes.quote_engine.ci.synthese import chiffres_cles
    chiffres = chiffres_cles(synthese)
    argent = synthese.get('argent') if isinstance(synthese.get('argent'), dict) else {}
    eco = argent.get('economie_annee1') if isinstance(
        argent.get('economie_annee1'), dict) else {}
    return {
        'chiffres': {cle: chiffres.get(cle) for cle in CLES_CHIFFRES_SCELLES},
        'indicateurs': argent.get('indicateurs') or {},
        'economie_annee1': {'ht': eco.get('total_mad'),
                            'ttc': eco.get('total_mad_ttc')},
        'hypotheses_argent': argent.get('hypotheses') or {},
        'hypotheses': sorted(str(h.get('cle')) for h in synthese.get(
            'hypotheses') or [] if isinstance(h, dict)),
    }


def figures_sceau(devis, *, strict=False, link=None):
    """ADEV96 — les chiffres de l'étude C&I que le sceau v3 de
    ``DevisSignature`` couvre. Calculés ICI, dans la couche domaine :
    ``ventes.models`` ne relance jamais le moteur (contrat import-linter
    « Core domain models stay decoupled »). ``strict`` — voir
    :func:`synthese_ci_lue` (acceptation : refus fermé).

    ADEV104 — ``link`` (signature au jeton) : l'étude telle que CE lien la
    montre, mêmes sections servies que le défi (``argent`` retiré d'un lien
    « sans économies ») ; ``None`` (portail, ERP) : l'étude complète."""
    return figures_etude_scellees(synthese_ci_lue(devis, link, strict=strict))


def lien_scelle(link):
    """ADEV104 — le niveau du lien gardé avec le sceau
    (``DevisSignature.figures_scellees['lien']``) : ``{niveau,
    sections_masquees}`` — avec ``figures_scellees['etude']`` il suffit à
    recalculer ce que ce lien a montré. ``None`` sans lien (portail, ERP)."""
    if link is None:
        return None
    return {'niveau': getattr(link, 'niveau', '') or '',
            'sections_masquees': sorted(
                cle for cle in link.SECTIONS_CLES
                if not link.section_servie(cle))}


#: ADEV51 — le refus 409 du contrat ``proposal_accept.json``
#: (``reponses_409.empreinte_perimee``), mot pour mot.
EMPREINTE_PERIMEE = ('La proposition a changé depuis votre lecture : '
                     'rechargez la page avant de signer.')


def empreinte_contenu_signable(devis, synthese=None, link=None):
    """ADEV51 (C-ADEV-018) — empreinte du CONTENU signable de ce devis :
    SHA-256 de :func:`empreinte_visible` (lignes, en-tête, note, option,
    conception, étude saisie — relus en base). Une correction SUR PLACE d'un
    envoyé (D-QJR5-1) la change, comme un changement du niveau de règles
    (ACAL2065 R2) ; rien d'autre ne la change.

    ADEV96 — en commercial / industriel, elle couvre AUSSI les chiffres de
    l'étude que la page montre (:func:`figures_etude_scellees` de la
    ``synthese_ci`` : kWc, production, autoconsommation, couverture, économie
    de l'année 1, retour/TRI, hypothèses) : une correction de l'étude seule
    après l'envoi donne 409 ``empreinte_perimee``. ``synthese`` = celle déjà
    calculée par la lecture (``proposal_data``) ; absente, elle est relue
    (:func:`synthese_ci_lue`, mêmes sections servies que ``link``). Hors C&I :
    l'empreinte d'avant, à l'octet. UNE fonction pour la lecture, la garde de
    la vue et la re-vérification SOUS le verrou d'``accept_devis``."""
    import hashlib
    import json
    contenu = empreinte_visible(devis)
    if synthese is None:
        synthese = synthese_ci_lue(devis, link)
    etude = figures_etude_scellees(synthese)
    if etude is not None:
        contenu = dict(contenu, etude_ci=etude)
    brut = json.dumps(contenu, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(brut.encode('utf-8')).hexdigest()


def _est_envoye(devis):
    from apps.ventes.models import Devis
    statut = (Devis.objects.filter(pk=getattr(devis, 'pk', None))
              .values_list('statut', flat=True).first())
    return statut == Devis.Statut.ENVOYE


class _EmpreinteAccepte(dict):
    """L'empreinte visible d'un ACCEPTÉ, avec l'id de l'instantané de sa
    version acceptée : un attribut, jamais une clé comparée."""
    instantane_accepte = None


def _debut_sur_accepte(frais, user):
    """APOD31 — garde la version acceptée avant sa PREMIÈRE modification (les
    suivantes gardent l'instantané déjà nommé par le marqueur)."""
    from apps.ventes.domain.historique_config import capturer_configuration_devis
    empreinte = _EmpreinteAccepte(empreinte_visible(frais))
    marque = (frais.etude_params or {}).get('modifie_apres_acceptation')
    empreinte.instantane_accepte = (
        marque.get('instantane') if isinstance(marque, dict) else getattr(
            capturer_configuration_devis(frais, user=user, version_acceptee=True), 'pk', None))
    return empreinte


def _dater_modification_acceptee(devis, instantane, user=None):
    """APOD31 — date la modification d'un ACCEPTÉ, écrite sur une RELECTURE ;
    l'instance de l'appelant ne suit que pour cette clé. APOD80 : l'annonce."""
    from django.utils import timezone

    from core.events import devis_modifie_apres_acceptation

    from apps.ventes.domain.etude_schema import ENVOI, appliquer, ecrire
    from apps.ventes.models import Devis
    frais = Devis.objects.filter(pk=devis.pk, statut=Devis.Statut.ACCEPTE).first()
    if frais is not None:
        marque = {'date': timezone.now().isoformat(), 'instantane': instantane}
        ecrire(frais, proprietaire=ENVOI, modifie_apres_acceptation=marque)
        appliquer(devis, proprietaire=ENVOI, modifie_apres_acceptation=marque)
        devis_modifie_apres_acceptation.send(sender=Devis, devis=frais, user=user)


def debut_de_geste_devis(devis, user=None):
    """AVANT la première écriture d'un geste. Hors ENVOYÉ et ACCEPTÉ →
    ``None`` (rien à tracer). Sinon : instantané de l'état vu par le client
    (dédoublonné) + l'empreinte visible, à rendre à :func:`fin_de_geste_devis`.
    Ne lève jamais : la trace ne bloque pas une écriture."""
    if devis is None or getattr(devis, 'pk', None) is None:
        return None
    try:
        from apps.ventes.models import Devis
        from apps.ventes.domain.historique_config import capturer_configuration_devis
        frais = Devis.objects.get(pk=devis.pk)
        if frais.statut == Devis.Statut.ACCEPTE:
            # Un aperçu (joué puis annulé) ne garde ni ne date aucune version.
            return None if getattr(devis, 'apercu_annule', False) else _debut_sur_accepte(frais, user)
        if frais.statut != Devis.Statut.ENVOYE:
            return None
        capturer_configuration_devis(frais, user=user, avant_correction=True)
        return empreinte_visible(frais)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning("modifiabilite.debut_de_geste_devis : erreur ignorée (mode dégradé)", exc_info=True)
        import logging
        logging.getLogger(__name__).exception(
            'QJR518 : début de geste ignoré (devis %s)', devis.pk)
        return None


def _etude_comparee(empreinte, objet):
    """ADVS25 — l'étude à comparer pour ce geste : la resynchro du calepinage ne
    répond pas de :data:`_ETUDE_REECRITE_PAR_CALEPINAGE`."""
    etude = empreinte.get('etude') or {}
    if objet != 'calepinage':
        return etude
    return {cle: valeur for cle, valeur in etude.items()
            if cle not in _ETUDE_REECRITE_PAR_CALEPINAGE}


def fin_de_geste_devis(devis, user=None, *, avant=None, objet=''):
    """APRÈS les écritures d'un geste. Si ``avant`` (l'empreinte de
    :func:`debut_de_geste_devis`) diffère de l'empreinte courante, consigne
    la correction ; sinon rien (un enregistrement sans changement réel
    n'écrit ni chatter ni marqueur). Rend l'activité créée ou ``None`` ;
    un ACCEPTÉ modifié est seulement daté (APOD31)."""
    if avant is None or devis is None:
        return None
    accepte = isinstance(avant, _EmpreinteAccepte)
    try:
        if not accepte and not _est_envoye(devis):
            return None
        apres = empreinte_visible(devis)
        changes = [cle for cle in ('lignes', 'entete', 'note', 'option',
                                   'conception')
                   if avant.get(cle) != apres.get(cle)]
        if _etude_comparee(avant, objet) != _etude_comparee(apres, objet):
            changes.append('etude')
        if not changes:
            return None
        if accepte:
            return _dater_modification_acceptee(
                devis, avant.instantane_accepte, user)
        resume = ', '.join(_LIBELLES[c] for c in changes)
        if objet in _OBJETS_NOMMES:
            resume = '%s (%s)' % (_OBJETS_NOMMES[objet], resume)
        return consigner_correction_apres_envoi(
            devis, user=user, objet=objet, resume=resume)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning("modifiabilite.fin_de_geste_devis : erreur ignorée (mode dégradé)", exc_info=True)
        import logging
        logging.getLogger(__name__).exception(
            'QJR518 : fin de geste ignorée (devis %s)', devis.pk)
        return None


def consigner_correction_apres_envoi(devis, *, user=None, objet='',
                                     resume='', apres_acceptation=False):
    """La TRACE d'une correction après envoi, en un seul point :

    * une ``DevisActivity`` « Corrigé après envoi — <resume> » ;
    * ``etude_params.resync_apres_envoi = {'date': <iso>}`` sous son
      propriétaire (CALEPINAGE, ``etude_schema``), écrit sur une RELECTURE du
      devis (l'instance de l'appelant peut porter des études périmées) ;
    * un reflet best-effort sur le chatter du lead
      (``crm.services.noter_devis_corrige``).

    Référence, jeton et statut inchangés (règle #4). No-op hors ENVOYÉ —
    VNT25 : ``apres_acceptation=True`` trace aussi un ACCEPTÉ (geste
    ÉCHÉANCIER) : « Corrigé après acceptation — <resume> », clauses signées
    jamais re-gelées.

    APOD37 — la trace d'un passe-outre en attente pour ce devis s'écrit ICI,
    dans la transaction du geste, à tout statut : journal en panne ⇒ l'erreur
    remonte et le geste est annulé."""
    from django.utils import timezone

    from apps.ventes import activity
    from apps.ventes.models import Devis, DevisActivity
    from apps.ventes.domain.etude_schema import CALEPINAGE, ecrire

    http = _requete_http()
    entree_po = (getattr(http, _ATTENTE, None) or {}).get(devis.pk)
    if entree_po:
        _tracer_entree(devis.pk, entree_po, http)
    frais = Devis.objects.select_related('lead').filter(pk=devis.pk).first()
    statuts = ((Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE)
               if apres_acceptation else (Devis.Statut.ENVOYE,))
    if frais is None or frais.statut not in statuts:
        return None
    libelle = resume or objet or 'contenu'
    accepte = frais.statut == Devis.Statut.ACCEPTE
    entree = (DevisActivity.objects.create(
        company=frais.company, devis=frais, user=user,
        kind=DevisActivity.Kind.MODIFICATION,
        field='correction_apres_acceptation',
        field_label='Corrigé après acceptation', new_value=libelle,
        body=f'Corrigé après acceptation — {libelle}.') if accepte else
        activity.log_devis_correction_apres_envoi(frais, user, libelle))
    ecrire(frais, proprietaire=CALEPINAGE,
           resync_apres_envoi={'date': timezone.now().isoformat()})
    # L'instance de l'appelant suit (sa réponse sérialise le marqueur) : on ne
    # recopie QUE la clé du marqueur, jamais le bloc (QJR105).
    if isinstance(devis.etude_params, dict):
        devis.etude_params['resync_apres_envoi'] = (
            frais.etude_params or {}).get('resync_apres_envoi')
    # QJR668 — les clauses/CGV gelées à l'envoi sont RE-gelées sur le contenu
    # corrigé (le PDF les imprime telles quelles) ; l'instance suit.
    if not accepte:
        from apps.ventes.domain.envoi import figer_clauses_devis
        figer_clauses_devis(frais)
        devis.clauses_appliquees = frais.clauses_appliquees
    if frais.lead_id:
        try:
            from apps.crm.services import noter_devis_corrige
            noter_devis_corrige(frais.reference, frais.lead, (
                f'{libelle}, après acceptation' if accepte else libelle))
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning(
                "modifiabilite.consigner_correction_apres_envoi : erreur ignorée (mode dégradé)", exc_info=True)
    return entree
