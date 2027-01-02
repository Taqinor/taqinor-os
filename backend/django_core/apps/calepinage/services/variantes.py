"""CAL9 — « une seule variante retenue », par un chemin d'écriture UNIQUE.

DEUX VERROUS, PAS UN
--------------------
1. **La base.** ``CalepinageVariante`` porte
   ``UniqueConstraint(fields=['calepinage'], condition=Q(retenue=True))``
   (CAL7/CAL9) : deux variantes retenues sur un même calepinage lèvent
   ``IntegrityError``. C'est la garantie qui survit à tout — script, admin,
   requête concurrente.
2. **Le chemin d'écriture.** La contrainte seule laisserait un appelant
   naïf « corriger » le problème en passant les DEUX à faux (zéro retenue,
   c'est-à-dire un calepinage sans option choisie — l'autre moitié du bug).
   Le champ ``retenue`` n'est donc écrivable QUE depuis ce module : partout
   ailleurs (vue, sérialiseur, script), une écriture est REFUSÉE en français.

Le service de bascule lui-même (``retenir_variante``), la création et la
duplication arrivent avec CAL14 — dans CE fichier, jamais dans un autre : un
second foyer d'écriture rouvrirait exactement ce que ce garde ferme.
"""
from __future__ import annotations

import copy

# Le verrou lui-même vit dans ``apps/calepinage/garde_retenue.py`` (stdlib
# pure) : le MODÈLE doit l'interroger, et s'il importait ce service la chaîne
# ``models -> services.variantes -> apps.ventes.services -> … -> les modèles
# d'une autre app``
# ferait rougir le contrat import-linter CAL5 (mesuré). On le RÉ-EXPORTE ici :
# le chemin d'écriture unique reste le service.
from ..garde_retenue import bascule_autorisee
from .resultat import poser_resultat_variante
from .versions import LIBELLE_AVANT_RETENUE, LIBELLE_AVANT_RETOUR


# ---------------------------------------------------------------------------
# CAL14 — les trois écritures : créer, retenir, dupliquer.
# ---------------------------------------------------------------------------


class VarianteRefusee(ValueError):
    """Refus métier sur une variante, message français, champ fautif nommé."""

    def __init__(self, message, *, champ='', etat=False):
        super().__init__(message)
        self.champ = champ
        #: Le refus vient de l'état ou d'un objet libre que le schéma ne peut
        #: pas décrire, pas de la forme du corps : 409 (ENF11).
        self.etat = etat


#: Longueur de la colonne ``CalepinageVariante.nom`` : au-delà, l'INSERT levait
#: une erreur SQL (500).
NOM_MAX = 160


def _sans_caractere_interdit(valeur, champ):
    """ERR-ENF11-FUZZ-CALEPINAGE — U+0000 ou un demi-substitut isolé (texte OU
    clé, à n'importe quelle profondeur) ne se range ni en colonne texte ni en
    JSONB : l'INSERT échouait en 500. Refus NOMMÉ à la place."""
    from .parametres import _chemin_caractere_interdit

    chemin = _chemin_caractere_interdit(valeur, champ)
    if chemin:
        raise VarianteRefusee(
            "« %s » contient un caractère interdit (caractère nul ou "
            "illisible) : corrigez la saisie." % chemin, champ=champ,
            etat=champ != 'nom')


def _nom_texte(nom):
    """ACAL277 — le nom d'une variante est un TEXTE : ``5`` ou ``['a']`` sont
    refusés en nommant ``nom`` (avant : ``AttributeError`` ⇒ 500)."""
    if nom is not None and not isinstance(nom, str):
        raise VarianteRefusee(
            "Le nom de la variante doit être un texte "
            f"(reçu : {type(nom).__name__}).", champ='nom')
    _sans_caractere_interdit(nom, 'nom')
    propre = (nom or '').strip()
    if len(propre) > NOM_MAX:
        raise VarianteRefusee(
            "Le nom de la variante tient en %d caractères au plus (reçu : "
            "%d)." % (NOM_MAX, len(propre)), champ='nom')
    return propre


def creer_variante(calepinage, *, nom, roof_layout=None, resultat=None,
                   user=None, retenir=False, devis=None):
    """Crée une variante sur ``calepinage``.

    ACON6 (D-ACON-2) — ``devis`` : le second devis actif du lead qu'elle
    PORTE ; le verrou lu est alors celui de CE devis, pas du devis du conteneur.

    ``retenir=True`` passe par la bascule atomique : l'ancienne retenue
    repasse à faux dans la MÊME transaction — jamais deux, jamais zéro.
    """
    from django.db import transaction

    from apps.ventes.services import layout_hash

    from ..models import CalepinageVariante
    from .besoin_auto import document_a_ranger

    if calepinage is None or not getattr(calepinage, 'pk', None):
        raise VarianteRefusee(
            "Le calepinage n'est pas encore enregistré : impossible d'y "
            "ajouter une variante.", champ='calepinage')
    # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute écriture.
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(calepinage, champ='variante', devis=devis)
    libelle = _nom_texte(nom)
    if not libelle:
        raise VarianteRefusee(
            "Donnez un nom à la variante : c'est lui qui permet de la "
            "reconnaître dans la comparaison.", champ='nom')
    if roof_layout is not None and not isinstance(roof_layout, dict):
        raise VarianteRefusee(
            "La conception de la variante doit être un objet "
            f"(reçu : {type(roof_layout).__name__}).", champ='roof_layout')
    _sans_caractere_interdit(roof_layout, 'roof_layout')
    _sans_caractere_interdit(resultat, 'resultat')
    # D-ACAL-318 — « Dupliquer » renvoie le document SERVI, qui porte le besoin des pans automatiques.
    roof_layout = document_a_ranger(None, roof_layout)

    with transaction.atomic():
        variante = CalepinageVariante.objects.create(
            company=calepinage.company,
            calepinage=calepinage,
            nom=libelle,
            roof_layout=roof_layout,
            layout_hash=layout_hash(roof_layout) or '',
            resultat=resultat,
            cree_par=user,
            devis=devis,
        )
        # ACAL110 — la création se journalise AVEC son auteur.
        from .journal import journaliser_variante_creee

        journaliser_variante_creee(calepinage, variante=variante, user=user)
        if retenir:
            retenir_variante(variante, user=user)
    return variante


def modifier_variante(variante, *, nom=None, roof_layout=..., resultat=...,
                      user=None):
    """CAL21 — édite une variante SANS jamais toucher ``retenue``.

    ``retenue`` n'a qu'un seul chemin d'écriture (``retenir_variante``, garde
    ``garde_retenue``) : une édition qui pourrait la basculer ouvrirait une
    seconde porte, et c'est comme ça qu'on se retrouve avec deux retenues ou
    zéro. L'empreinte suit la conception — jamais recodée ici.

    ``roof_layout`` / ``resultat`` valent ``...`` (Ellipsis) quand l'appelant
    ne les touche pas : ``None`` est une VALEUR (« efface »), pas une absence.

    ACAL110 — seul un changement RÉEL s'écrit et se journalise (« Variante
    « X » modifiée (nom | conception) », auteur ``user``) ; un PATCH à
    l'identique n'écrit rien.
    """
    from apps.ventes.services import layout_hash

    from .besoin_auto import document_a_ranger
    from .layout import empreinte_document, garder_types_numeriques

    if variante is None or not getattr(variante, 'pk', None):
        raise VarianteRefusee(
            "Cette variante n'existe pas : impossible de la modifier.",
            champ='variante')
    # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute écriture.
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(variante.calepinage, champ='variante',
                                devis=getattr(variante, 'devis', None))

    champs = []
    changements = []
    if roof_layout is not ...:
        _sans_caractere_interdit(roof_layout, 'roof_layout')
    if resultat is not ...:
        _sans_caractere_interdit(resultat, 'resultat')
    if nom is not None:
        libelle = _nom_texte(nom)
        if not libelle:
            raise VarianteRefusee(
                "Donnez un nom à la variante : c'est lui qui permet de la "
                "reconnaître dans la comparaison.", champ='nom')
        if libelle != variante.nom:
            variante.nom = libelle
            champs.append('nom')
            changements.append('nom')
    if roof_layout is not ...:
        if roof_layout is not None and not isinstance(roof_layout, dict):
            raise VarianteRefusee(
                "La conception de la variante doit être un objet "
                f"(reçu : {type(roof_layout).__name__}).", champ='roof_layout')
        # ERR-ACAL351 — 15 reçu sur 15.0 stocké n'est pas un changement.
        roof_layout = garder_types_numeriques(variante.roof_layout,
                                              roof_layout)
        roof_layout = document_a_ranger(variante.roof_layout, roof_layout)  # D-ACAL-318
        if (empreinte_document(roof_layout)
                != empreinte_document(variante.roof_layout)
                or (roof_layout is None) != (variante.roof_layout is None)):
            variante.roof_layout = roof_layout
            variante.layout_hash = layout_hash(roof_layout) or ''
            champs.extend(['roof_layout', 'layout_hash'])
            changements.append('conception')
            # ACAL112 — une conception changée périme sa simulation : le
            # résultat de la variante est remis à ``None`` (sauf s'il est
            # fourni dans le MÊME appel).
            if resultat is ... and variante.resultat is not None:
                poser_resultat_variante(variante, None)
                champs.append('resultat')
    if resultat is not ... and resultat != variante.resultat:
        poser_resultat_variante(variante, resultat)
        champs.append('resultat')

    if champs:
        variante.save(update_fields=champs + ['updated_at'])
    if changements:
        from .journal import journaliser_variante_modifiee

        journaliser_variante_modifiee(variante.calepinage, variante=variante,
                                      changements=changements, user=user)
    return variante


def supprimer_variante(variante, *, user=None):
    """CAL21 — retire une variante ; JAMAIS celle qui est retenue.

    Supprimer la retenue laisserait le calepinage sans option choisie — la
    moitié du bug que la contrainte de base ne couvre pas (elle interdit DEUX
    retenues, pas ZÉRO). Le refus nomme le geste à faire d'abord.
    """
    if variante is None or not getattr(variante, 'pk', None):
        raise VarianteRefusee(
            "Cette variante n'existe pas : impossible de la supprimer.",
            champ='variante')
    # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute écriture.
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(variante.calepinage, champ='variante')
    if variante.retenue:
        raise VarianteRefusee(
            f"« {variante.nom} » est la variante retenue : retenez-en une "
            "autre avant de la supprimer.", champ='retenue')
    calepinage, nom = variante.calepinage, variante.nom
    variante.delete()
    # ACAL110 — la suppression se journalise AVEC son auteur.
    from .journal import journaliser_variante_supprimee

    journaliser_variante_supprimee(calepinage, nom=nom, user=user)
    return True


#: ACON26 — retenir une variante dont la conception est vide.
MESSAGE_VARIANTE_SANS_CONCEPTION = ("La variante n'a pas de conception : "
                                    "dessinez-la avant de la retenir.")


def retenir_variante(variante, *, user=None, appliquer=True):
    """Bascule ``variante`` en RETENUE, atomiquement — et l'ÉCRIT comme
    conception courante (ACAL107, D-ACAL-2).

    L'ancienne retenue du même calepinage repasse à faux dans la même
    transaction : il n'y a jamais deux retenues, ni zéro, même une
    milliseconde. Dans CETTE transaction, ``enregistrer_layout`` pose
    ``variante.roof_layout`` sur le calepinage (empreinte, version
    « Variante « X » retenue », journal) : « Générer le devis », la
    resynchronisation, le chantier et l'as-built lisent tous la conception
    courante. Retenir deux fois la même variante ⇒ inchangé, aucune version,
    aucun journal.

    Args:
        user: l'auteur — posé côté serveur (vue : ``request.user``).
        appliquer: ``False`` pour l'import de projet (l'état importé EST déjà
            le document : on restaure la retenue sans réécrire la conception).

    Returns:
        La variante retenue (rafraîchie).
    """
    from django.db import transaction

    from ..models import Calepinage, CalepinageVariante

    if variante is None or not getattr(variante, 'pk', None):
        raise VarianteRefusee(
            "La variante n'est pas encore enregistrée : impossible de la "
            "retenir.", champ='variante')
    # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute écriture.
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(variante.calepinage, champ='variante')

    calepinage = variante.calepinage
    # CAL206 — feu vert bureau d'études / approbation : AVANT toute écriture.
    # C'est ICI, et nulle part ailleurs, que le refus doit vivre : c'est le
    # SEUL chemin d'écriture de « retenue » (CAL9).
    from .feu_vert import GESTE_RETENUE, verifier_avant_publication

    verifier_avant_publication(calepinage, geste=GESTE_RETENUE,
                               variante=variante)
    document = (variante.roof_layout
                if isinstance(variante.roof_layout, dict) else None)
    if appliquer and not document:
        # ACON26 — absent (None) ou VIDE ({}) : rien à écrire, rien à retenir.
        raise VarianteRefusee(MESSAGE_VARIANTE_SANS_CONCEPTION,
                              champ='roof_layout', etat=True)

    with transaction.atomic():
        # ACON29 — le PIVOT verrouillé AVANT de lire la retenue : deux
        # « Retenir » simultanés se sérialisent (jamais l'IntegrityError
        # de la contrainte partielle, rendue en 409 générique).
        list(Calepinage.objects.select_for_update()
             .filter(pk=variante.calepinage_id).values_list('pk', flat=True))
        # R104-10 — l'état D'AVANT, relu sous ce verrou : ce que « ne plus retenir » remettra.
        avant = Calepinage.objects.filter(pk=variante.calepinage_id).first()
        deja_retenue = bool(CalepinageVariante.objects
                            .filter(pk=variante.pk, retenue=True).exists())
        ancienne = (CalepinageVariante.objects
                    .filter(calepinage_id=variante.calepinage_id,
                            retenue=True)
                    .exclude(pk=variante.pk)
                    .first())
        if not deja_retenue:
            with bascule_autorisee():
                (CalepinageVariante.objects
                 .select_for_update()
                 .filter(calepinage_id=variante.calepinage_id, retenue=True)
                 .exclude(pk=variante.pk)
                 .update(retenue=False))
                variante.retenue = True
                variante.save(update_fields=['retenue', 'updated_at'])
        if appliquer:
            from .layout import LayoutRefuse, avec_plafonds_gardes, enregistrer_layout

            # Revue lot 8 (suite ACAL1720) — la variante devient la conception avec le plafond de numérotation
            # COURANT (document du pivot verrouillé) : un numéro dépensé depuis n'est jamais redonné.
            courant = avant.roof_layout
            document = avec_plafonds_gardes(courant, document)
            a_garder = not deja_retenue and isinstance(courant, dict) and bool(courant)
            # ACAL1659 — la pose est DÉJÀ celle de la variante : rien à défaire, donc rien à geler, sauf si
            # l'enregistrement écrit quand même (pivot sans aucune version) ; l'état d'avant se range alors après.
            identique = a_garder and _empreinte_du_dessin(courant) == _empreinte_du_dessin(document)
            if a_garder and not identique:
                _garder_la_conception_d_avant(avant, variante, ancienne, user=user)
            try:
                rendu = enregistrer_layout(
                    calepinage, document, user=user,
                    libelle=f'Variante « {variante.nom} » retenue')
            except LayoutRefuse as refus:
                raise VarianteRefusee(
                    str(refus), champ=refus.champ or 'roof_layout',
                    etat=True) from refus
            if identique and not rendu['inchange']:
                _garder_la_conception_d_avant(avant, variante, ancienne, user=user)
    if not deja_retenue:
        # CAL26 — la bascule se journalise par les NOMS, AVEC son auteur.
        from .journal import journaliser_variante_retenue

        journaliser_variante_retenue(calepinage, ancienne=ancienne,
                                     nouvelle=variante, user=user)
    return variante


# ---------------------------------------------------------------------------
# R104-10 — « ne plus retenir » : la conception d'avant « Retenir ».
# ---------------------------------------------------------------------------

#: Le SERVEUR sait à quoi revenir : « Retenir » gèle l'état d'avant (dessin ET ``resultat``) dans une version, et
#: y pose cette clé — ``{retenue_id, precedente: {id, nom, dessin} | None, image}`` — dans le ``resultat`` GELÉ de
#: la version, jamais dans celui du calepinage. Aucune colonne neuve, aucune version réécrite.
CLE_AVANT_RETENUE = 'avant_retenue'
#: Posée de même sur la version de l'état QUITTÉ par un retour : ``{version, variante: {id, nom}}`` = la version à
#: laquelle on est revenu et la variante quittée. Les « Retenir » plus récents qu'elle sont défaits : ils ne
#: s'offrent plus.
CLE_RETOUR_SUR = 'retour_sur'

LIBELLE_RETOUR = "Retour à la conception d'avant « {nom} »"

MESSAGE_PAS_RETENUE = ("« {nom} » n'est pas la variante retenue : il n'y a rien à défaire. Rechargez le "
                       "comparatif.")
MESSAGE_SANS_RETOUR = ("La conception d'avant « {nom} » n'est plus gardée : restaurez une version depuis "
                       "l'historique, ou retenez une autre variante.")


def _nombres_unifies(valeur):
    """``15.0`` et ``15`` sont le même nombre : l'enregistrement garde le type déjà rangé (ERR-ACAL351)."""
    if isinstance(valeur, dict):
        return {cle: _nombres_unifies(v) for cle, v in valeur.items()}
    if isinstance(valeur, (list, tuple)):
        return [_nombres_unifies(v) for v in valeur]
    if isinstance(valeur, float) and valeur.is_integer():
        return int(valeur)
    return valeur


def _empreinte_du_dessin(document):
    from .besoin_auto import sans_besoin_automatique
    from .layout import empreinte_document

    if not isinstance(document, dict):
        return ''
    return empreinte_document(_nombres_unifies(sans_besoin_automatique(document)))


def _empreinte_complete(document, resultat):
    """R104-10 — l'empreinte d'une conception ENTIÈRE : le dessin (``empreinte_document``) ET l'entrée électrique
    (``resultat['entree_electrique']``). Deux conceptions de même empreinte sont la même pose. Pure."""
    import hashlib
    import json

    from .electrique import CLE_ENTREE

    entree = resultat.get(CLE_ENTREE) if isinstance(resultat, dict) else None
    canonique = json.dumps([_empreinte_du_dessin(document), _nombres_unifies(entree or {})], sort_keys=True,
                           separators=(',', ':'), ensure_ascii=False, default=str)
    return hashlib.sha256(canonique.encode('utf-8')).hexdigest()


def _empreinte_image(image):
    import hashlib

    return hashlib.sha256(str(image or '').encode('utf-8')).hexdigest()


def _geler(etat, *, libelle, cle, valeur, user):
    """Une version de ``etat`` (dessin et ``resultat`` entiers), ``cle`` posée dans le ``resultat`` gelé."""
    from .versions import enregistrer_version

    resultat = etat.resultat if isinstance(etat.resultat, dict) else {}
    return enregistrer_version(etat, user=user, libelle=libelle, resultat={**resultat, cle: valeur},
                               meme_empreinte_admise=True)


def _garder_la_conception_d_avant(avant, variante, ancienne, *, user):
    precedente = None if ancienne is None else {
        'id': ancienne.pk, 'nom': ancienne.nom, 'dessin': _empreinte_du_dessin(ancienne.roof_layout)}
    return _geler(avant, libelle=LIBELLE_AVANT_RETENUE.format(nom=variante.nom), cle=CLE_AVANT_RETENUE,
                  valeur={'retenue_id': variante.pk, 'precedente': precedente,
                          'image': _empreinte_image(avant.roof_image)}, user=user)


def _dernier_geste(calepinage):
    """``(versions, version du dernier « Retenir » ou retour)`` ; la seconde vaut ``None`` sans aucun geste gardé."""
    from django.db.models import Q

    from ..models import CalepinageVersion

    versions = CalepinageVersion.objects.filter(calepinage_id=calepinage.pk).order_by('-created_at', '-id')
    return versions, versions.filter(
        Q(resultat__has_key=CLE_AVANT_RETENUE) | Q(resultat__has_key=CLE_RETOUR_SUR)).first()


def _version_d_avant(calepinage, retenue):
    """La version « Avant de retenir » de la variante RETENUE, ou ``None`` (jamais gardée, purgée, ou le dernier
    choix n'est pas passé par « Retenir »)."""
    if retenue is None or not getattr(calepinage, 'pk', None):
        return None
    versions, derniere = _dernier_geste(calepinage)
    if derniere is not None and CLE_RETOUR_SUR in derniere.resultat:
        derniere = versions.filter(pk__lt=derniere.resultat[CLE_RETOUR_SUR]['version'],
                                   **{f'resultat__{CLE_AVANT_RETENUE}__retenue_id': retenue.pk}).first()
    if derniere is None or derniere.resultat[CLE_AVANT_RETENUE]['retenue_id'] != retenue.pk:
        return None
    return derniere


def _precedente_a_retenir(calepinage, version):
    """``(variante, avertissement)`` — la variante retenue AVANT, si elle est restée telle quelle ; sinon ``None`` et
    la phrase qui dit pourquoi. Une variante modifiée depuis garde ses changements : elle n'est jamais écrasée."""
    from ..models import CalepinageVariante

    marque = version.resultat[CLE_AVANT_RETENUE]['precedente']
    if marque is None:
        return None, None
    variante = CalepinageVariante.objects.filter(calepinage_id=calepinage.pk, pk=marque['id']).first()
    if variante is None:
        return None, f"« {marque['nom']} » a été supprimée depuis : aucune variante ne sera retenue."
    if _empreinte_du_dessin(variante.roof_layout) != marque['dessin']:
        return None, (f"« {variante.nom} » a été modifiée depuis : elle garde ses changements et ne sera pas "
                      "retenue.")
    return variante, None


def _refus_de_publication(calepinage, version, precedente):
    """La phrase que la porte de publication (:func:`feu_vert.verifier_avant_publication`) opposerait au retour,
    ou ``None``. LECTURE seule : elle juge une copie en mémoire portant la conception qui serait REMISE."""
    from rest_framework.exceptions import ValidationError

    from core.conflit_etat import ConflitEtat

    from .feu_vert import GESTE_RETENUE, verifier_avant_publication
    from .layout import avec_plafonds_gardes
    from .resultat import appliquer_en_memoire

    remis = copy.copy(calepinage)
    appliquer_en_memoire(remis, _remise(version))
    remis.roof_layout = avec_plafonds_gardes(calepinage.roof_layout, version.roof_layout)
    precedente.calepinage = remis
    try:
        verifier_avant_publication(remis, geste=GESTE_RETENUE, variante=precedente)
    except (ConflitEtat, ValidationError) as refus:
        return str(next(valeur for cle, valeur in refus.detail.items() if cle != 'detail')[0])
    return None


def _refus_du_geste(calepinage, user, version, precedente):
    """R104-10-a — la phrase du refus que « ne plus retenir » répondrait à ``user``, ou ``None`` (geste ouvert, ou
    gel par statut que le Directeur franchit par le dialogue commun, comme pour « Retenir »). Deux portes, dans
    l'ordre du geste : le verrou, puis la publication de la variante d'avant."""
    from apps.ventes.selectors_calepinage import conception_franchissable

    from .archivage import est_archive
    from .verrou import VerrouilleRefuse, verifier_ecriture_autorisee

    try:
        verifier_ecriture_autorisee(calepinage, champ='variante')
    except VerrouilleRefuse as refus:
        if est_archive(calepinage) or not conception_franchissable(calepinage.devis, user):
            return str((refus.detail.get('variante') or refus.detail.get('calepinage'))[0])
    return None if precedente is None else _refus_de_publication(calepinage, version, precedente)


def retour_possible(calepinage, retenue, user=None):
    """R104-10 — ce à quoi « ne plus retenir » ``retenue`` reviendrait, ou ``None``. Lu des versions : l'offre survit
    à l'onglet. Rien à offrir à un ``user`` sans droit d'écriture (le geste répondrait 403). Forme :
    ``contract_samples/variantes_comparer.json``."""
    from core.permissions import _user_has_or_legacy

    from ..permissions import CAL_GERER
    from .resultat import CLE_SAISIE_LE

    if user is not None and not _user_has_or_legacy(user, CAL_GERER):
        return None
    version = _version_d_avant(calepinage, retenue)
    if version is None:
        return None
    precedente, avertissement = _precedente_a_retenir(calepinage, version)
    avertissements = [avertissement] if avertissement else []
    actuel = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    if actuel.get(CLE_SAISIE_LE) != version.resultat.get(CLE_SAISIE_LE):
        avertissements.append("L'étape Électrique a été modifiée depuis : ses saisies d'avant seront remises.")
    return {
        'variante_id': retenue.pk,
        'precedente': None if precedente is None else {'id': precedente.pk, 'nom': precedente.nom},
        'version': {'id': version.pk, 'libelle': version.libelle},
        'empreinte_avant': _empreinte_complete(version.roof_layout, version.resultat),
        'empreinte_courante': _empreinte_complete(calepinage.roof_layout, calepinage.resultat),
        'avertissements': avertissements,
        'refus': _refus_du_geste(calepinage, user, version, precedente),
    }


def dernier_retour(calepinage):
    """R104-10 — le verdict du dernier « ne plus retenir » : la conception courante est-elle EXACTEMENT celle d'avant
    (dessin et entrée électrique) ? ``None`` dès que la conception a bougé depuis : ce n'est plus de ce retour qu'on
    parlerait. Servi (et non gardé par l'écran) : la page de l'atelier se recharge après le geste."""
    from .resultat import CLE_SAISIE_LE

    if not getattr(calepinage, 'pk', None):
        return None
    versions, quittee = _dernier_geste(calepinage)
    if quittee is None or CLE_RETOUR_SUR not in quittee.resultat:
        return None
    marque = quittee.resultat[CLE_RETOUR_SUR]
    version = versions.filter(pk=marque['version']).first()
    actuel = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    libelle = LIBELLE_RETOUR.format(nom=marque['variante']['nom'])
    from ..models import CalepinageVariante

    retenue = CalepinageVariante.objects.filter(calepinage_id=calepinage.pk, retenue=True).values_list(
        'pk', flat=True).first()
    if 'retenue_apres' in marque and retenue != marque['retenue_apres']:
        return None  # une autre variante a été retenue depuis : ce verdict ne parle plus d'elle
    if version is None or actuel.get(CLE_SAISIE_LE) != version.resultat.get(CLE_SAISIE_LE) or versions.filter(
            pk__gt=quittee.pk).exclude(libelle=libelle).exists():
        return None
    return {
        'variante_quittee': marque['variante'],
        'version': {'id': version.pk, 'libelle': version.libelle},
        'exacte': (_empreinte_complete(version.roof_layout, version.resultat)
                   == _empreinte_complete(calepinage.roof_layout, calepinage.resultat)),
    }


#: L'étude de pompage (``views/pompage.py`` : saisie, dernier dimensionnement) : ni remise ni effacée par un retour.
CLES_POMPAGE_GARDEES = ('pompage_saisie', 'pompage_dernier', 'pompage_choix')


def _resultat_remis(actuel, version):
    """L'entrée électrique et les résultats GELÉS reviennent ; les autres saisies (schéma, raccordement,
    dérogations, étude de pompage) restent celles d'aujourd'hui : revenir n'efface pas un travail étranger au choix
    de la variante. Rend un dict neuf, ``actuel`` n'est pas modifié."""
    from .electrique import CLE_ENTREE
    from .resultat import CLES_SAISIES

    actuel = actuel if isinstance(actuel, dict) else {}
    etrangeres = [cle for cle in (*CLES_SAISIES, *CLES_POMPAGE_GARDEES) if cle != CLE_ENTREE]
    remis = {cle: copy.deepcopy(valeur) for cle, valeur in version.resultat.items()
             if cle not in (CLE_AVANT_RETENUE, CLE_RETOUR_SUR, *etrangeres)}
    remis.update({cle: actuel[cle] for cle in etrangeres if cle in actuel})
    return remis


def _remise(version):
    """Le ``modifier`` qui remet ``version`` dans un ``resultat``, pour les écrivains de ``services/resultat.py``."""
    def _remettre(resultat):
        remis = _resultat_remis(resultat, version)
        resultat.clear()
        resultat.update(remis)
    return _remettre


def _remettre_le_resultat(calepinage, version):
    from .resultat import modifier_resultat

    modifier_resultat(calepinage, _remise(version))


def ne_plus_retenir(variante, *, user=None):
    """R104-10 — défait « Retenir » : la conception d'avant (dessin ET entrée électrique) redevient la courante, et la
    variante retenue avant l'est de nouveau (aucune si aucune ne l'était).

    MÊMES verrous que :func:`retenir_variante`. L'historique n'est ni effacé ni réécrit : l'état quitté et le retour y
    AJOUTENT chacun une version. La variante quittée garde son dessin et reste dans la liste.

    Returns:
        La forme de ``contract_samples/calepinage_variante_ne_plus_retenir.json``.
    """
    from django.db import transaction

    from ..models import Calepinage, CalepinageVariante
    from .feu_vert import GESTE_RETENUE, verifier_avant_publication
    from .journal import journaliser_variante_retenue
    from .layout import LayoutRefuse, avec_plafonds_gardes, enregistrer_layout
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(variante.calepinage, champ='variante')
    with transaction.atomic():
        calepinage = Calepinage.objects.select_for_update().get(pk=variante.calepinage_id)
        if not CalepinageVariante.objects.filter(pk=variante.pk, retenue=True).exists():
            raise VarianteRefusee(MESSAGE_PAS_RETENUE.format(nom=variante.nom), champ='retenue', etat=True)
        version = _version_d_avant(calepinage, variante)
        if version is None:
            raise VarianteRefusee(MESSAGE_SANS_RETOUR.format(nom=variante.nom), champ='version', etat=True)
        precedente, _ = _precedente_a_retenir(calepinage, version)
        _geler(calepinage, libelle=LIBELLE_AVANT_RETOUR.format(nom=variante.nom), cle=CLE_RETOUR_SUR,
               valeur={'version': version.pk, 'variante': {'id': variante.pk, 'nom': variante.nom},
                       'retenue_apres': getattr(precedente, 'pk', None)}, user=user)
        # Plus AUCUNE retenue pendant l'écriture : ACON25 recopierait le dessin sur la variante retenue.
        with bascule_autorisee():
            CalepinageVariante.objects.filter(pk=variante.pk).update(retenue=False)
        # AVANT l'enregistrement (le suivi du module et le rejeu du verdict lisent la bonne entrée) ET après :
        # l'entrée remise est celle d'avant, même si le suivi du module en aurait choisi une autre.
        _remettre_le_resultat(calepinage, version)
        meme_image = _empreinte_image(calepinage.roof_image) == version.resultat[CLE_AVANT_RETENUE]['image']
        try:
            enregistrer_layout(
                calepinage, avec_plafonds_gardes(calepinage.roof_layout, version.roof_layout), user=user,
                libelle=LIBELLE_RETOUR.format(nom=variante.nom), roof_image=None if meme_image else '')
        except LayoutRefuse as refus:
            raise VarianteRefusee(str(refus), champ=refus.champ or 'roof_layout', etat=True) from refus
        _remettre_le_resultat(calepinage, version)
        if precedente is not None:
            # Jugée sur la conception REMISE (son module, ses chaînes) ; un refus annule tout le retour.
            precedente.calepinage = calepinage
            verifier_avant_publication(calepinage, geste=GESTE_RETENUE, variante=precedente)
            with bascule_autorisee():
                precedente.retenue = True
                precedente.save(update_fields=['retenue', 'updated_at'])
        journaliser_variante_retenue(calepinage, ancienne=variante, nouvelle=precedente, user=user)
        calepinage.refresh_from_db()
        avant = _empreinte_complete(version.roof_layout, version.resultat)
        apres = _empreinte_complete(calepinage.roof_layout, calepinage.resultat)
    variante.retenue = False
    return {
        'calepinage': calepinage.pk,
        'variante_quittee': {'id': variante.pk, 'nom': variante.nom},
        'retenue': None if precedente is None else {'id': precedente.pk, 'nom': precedente.nom},
        'version': {'id': version.pk, 'libelle': version.libelle},
        'empreinte_avant': avant,
        'empreinte_courante': apres,
        'exacte': avant == apres,
    }


#: ACAL117 (C-ACAL-011, C-ACAL-090) — LA règle de copie, UNE constante pour
#: Dupliquer, le modèle (``modeles.creer_depuis_modele`` /
#: ``creation.demarrer_depuis_modele``) et l'import de projet : la conception
#: et ses postes de pertes. JAMAIS : ``resultat`` (production d'un autre toit
#: + saisies de site), ``roof_image``, ``approbation``, ``devis``,
#: ``appel_offre_id`` ; les variantes copiées naissent NON retenues et SANS
#: résultat. Ni ``version_moteur`` (lot 2 critique #14) : elle qualifie un
#: RÉSULTAT, et la copie n'en a aucun — vide jusqu'au premier calcul.
#: ACON11 — vers un AUTRE site, le DOCUMENT lui-même perd en plus
#: :data:`CLES_D_UN_AUTRE_SITE` (``preparer_pour_cible``).
CHAMPS_COPIES = ('roof_layout', 'layout_hash', 'pertes')

#: ACAL959 (D-ACAL-15 : modèle = réglages + disposition relative) — le
#: MATÉRIEL de ``resultat['entree_electrique']`` suit la copie ; jamais les
#: saisies de site ni de géométrie (températures, longueurs, phases…). Une
#: clé ajoutée plus tard n'est pas copiée sans décision.
CHAMPS_ENTREE_DU_MODELE = ('module_produit', 'onduleur_produit',
                           'optimiseur_produit', 'plafond_kwc_par_onduleur',
                           'protections', 'inclure_prise_terre')


def _resultat_du_modele(resultat):
    """Le ``resultat`` de la copie : ``{'entree_electrique': {matériel}}``,
    ou ``None`` sans aucune clé blanche (comme avant ACAL959)."""
    from .electrique import CLE_ENTREE

    entree = (resultat or {}).get(CLE_ENTREE) if isinstance(
        resultat, dict) else None
    if not isinstance(entree, dict):
        return None
    materiel = {cle: copy.deepcopy(entree[cle])
                for cle in CHAMPS_ENTREE_DU_MODELE if cle in entree}
    return {CLE_ENTREE: materiel} if materiel else None


#: ACAL1253 — la provenance d'un onduleur REPRIS de l'original : à côté de ``entree_electrique``
#: (jamais dedans : aucune clé d'entrée de plus, aucune empreinte qui bouge), ``{calepinage,
#: onduleur_produit}``. Une désignation n'est « reprise » que tant que l'onduleur de l'entrée est
#: encore celui-là : un choix fait à la main ensuite la rend caduque d'elle-même.
CLE_ONDULEUR_REPRIS = 'onduleur_repris'


def onduleur_repris_valide(resultat):
    """Lot 8 (resync-apercu, tâche 2) — le marqueur :data:`CLE_ONDULEUR_REPRIS` de ``resultat`` tant
    qu'il est VALIDE (l'entrée électrique porte encore l'onduleur marqué), sinon ``None``. Pure."""
    from .electrique import CLE_ENTREE

    resultat = resultat if isinstance(resultat, dict) else {}
    repris = resultat.get(CLE_ONDULEUR_REPRIS)
    entree = resultat.get(CLE_ENTREE) if isinstance(resultat.get(CLE_ENTREE), dict) else {}
    if not isinstance(repris, dict) or entree.get('onduleur_produit') in (None, ''):
        return None
    return repris if repris.get('onduleur_produit') == entree.get('onduleur_produit') else None


#: ACAL2052 (rejeu 26, D-ACAL-217) — l'onduleur de l'original ÉCARTÉ à la copie parce qu'il ne convient pas à la
#: pose de la copie (:func:`_ecarter_l_onduleur_inadapte`) : ``{calepinage, onduleur_produit, raison}`` à côté de
#: ``entree_electrique`` ; dit par l'aperçu et l'étape Électrique tant que la copie ne désigne aucun onduleur.
CLE_ONDULEUR_NON_REPRIS = 'onduleur_non_repris'


def onduleur_non_repris_valide(resultat):
    """ACAL2052 — le marqueur :data:`CLE_ONDULEUR_NON_REPRIS` tant que l'entrée ne porte AUCUN onduleur (un choix
    fait ensuite sur la copie le rend caduc), sinon ``None``. Pure."""
    from .electrique import CLE_ENTREE

    if not isinstance(resultat, dict):
        return None
    marque, entree = resultat.get(CLE_ONDULEUR_NON_REPRIS), resultat.get(CLE_ENTREE) or {}
    if not isinstance(marque, dict) or not isinstance(entree, dict) or entree.get('onduleur_produit') not in (None, ''):
        return None
    return marque


def _ecarter_l_onduleur_inadapte(copie):
    """ACAL2052 (rejeu 26, D-ACAL-217) — juste après la copie : l'onduleur repris de l'original qui ne convient pas
    à la pose de la copie (``devis.raison_onduleur_repris_inadapte``) n'entre pas dans son entrée électrique. Le
    schéma, le verdict électrique, l'aperçu et la génération du devis lisent alors TOUS la même chose (le devis
    choisit son onduleur) et la raison reste dite (:data:`CLE_ONDULEUR_NON_REPRIS`). Seule la POSE l'écarte ici
    (non conforme, non raccordé) : non évalué, fiche à compléter ou hors catalogue, rien n'est écarté, la lecture
    le juge à chaque aperçu, comme avant."""
    from .devis import RAISON_REPRIS_HORS_CATALOGUE, RAISON_REPRIS_NON_EVALUE, raison_onduleur_repris_inadapte
    from .electrique import CLE_ENTREE
    from .equipements import RAISON_FICHE_A_COMPLETER
    from .resultat import modifier_resultat

    resultat = getattr(copie, 'resultat', None)
    marque = onduleur_repris_valide(resultat)
    raison = raison_onduleur_repris_inadapte(copie) if marque is not None else None
    if (raison in (None, RAISON_REPRIS_NON_EVALUE, RAISON_REPRIS_HORS_CATALOGUE)
            or raison.startswith(RAISON_FICHE_A_COMPLETER % '')):
        return

    def ecarter(frais):
        frais[CLE_ENTREE] = {cle: valeur for cle, valeur in (frais.get(CLE_ENTREE) or {}).items()
                             if cle not in ('onduleur_produit',) + CLES_DE_POSE_DE_L_ONDULEUR}
        frais.pop(CLE_ONDULEUR_REPRIS, None)
        frais[CLE_ONDULEUR_NON_REPRIS] = {**marque, 'raison': raison}

    modifier_resultat(copie, ecarter)


def onduleur_designe_a_la_main(calepinage):
    """L'onduleur de l'entrée électrique est-il une désignation DU VENDEUR ? Faux sans onduleur, et faux
    quand il est « repris de l'original » (:func:`onduleur_repris_valide`) : la copie n'a pas choisi cet
    onduleur, il n'est pas imposé au moteur du lead (``ventes.conception.porte_calepinage``) ; le devis le
    propose comme une désignation S'IL CONVIENT à la pose de la copie, sinon choisit le sien (D-ACAL-205,
    ``services.devis._onduleur_designe``), et le dit « repris de l'original » — qu'il ait été issu de la
    conception ou désigné à la main sur l'original (lot 22, Q-a). Un choix fait à la main sur la copie
    ensuite (autre onduleur) rend le marqueur caduc : la désignation redevient celle du vendeur."""
    resultat = getattr(calepinage, 'resultat', None)
    from .electrique import entree_stockee

    if entree_stockee(calepinage).get('onduleur_produit') in (None, ''):
        return False
    return onduleur_repris_valide(resultat) is None


#: R76 — les clés d'entrée que la copie d'un original ajoute à côté de l'onduleur repris (nombre et longueur de chaîne
#: forcée) : la copie d'une copie les garde aussi.
CLES_DE_POSE_DE_L_ONDULEUR = ('nombre_onduleurs', 'longueur_chaine_forcee')


def _resultat_de_la_copie(calepinage, lead_cible):
    """ACAL1253 (D-ACAL-65) — le ``resultat`` de la copie : le matériel explicite de l'original
    (:func:`_resultat_du_modele`) et, SEULEMENT si la copie ne pourrait pas relire ce que
    l'original lisait (autre lead ou aucun : la conception se lit par lead, sinon par calepinage),
    l'onduleur, le nombre d'onduleurs et la longueur de chaîne que ``options_de_la_conception``
    donne à l'original (même règle, même condition de pose), marqués :data:`CLE_ONDULEUR_REPRIS`.
    Même lead ⇒ rien n'est écrit : la copie relit la même conception. Lecture seule.

    Critique lot 21-e (C2, D-ACAL-205) — copie d'une copie : l'onduleur que la SOURCE avait elle-même
    repris (marqueur valide, :func:`onduleur_repris_valide`) reste « repris » dans la nouvelle copie
    (marqueur posé, provenance = la source), donc jugé « s'il convient » par le devis.

    Lot 22 (fondateur, 06/12/2026, réponse à Q-a : « oui, même contrôle ») — un onduleur DÉSIGNÉ À LA
    MAIN sur la source est lui aussi « repris » dans la copie (marqueur posé, provenance = la source) :
    venu de l'original, il passe le MÊME jugement « convient à la nouvelle pose »
    (``devis.raison_onduleur_repris_inadapte``), il n'est plus imposé sans contrôle. Seul un onduleur
    choisi à la main SUR LA COPIE ensuite (autre onduleur : le marqueur devient caduc) est un choix du
    vendeur, imposé comme toute désignation."""
    from .electrique import CLE_ENTREE
    from .devis_apercu import onduleur_du_calepinage_lie
    from .equipements import (
        _sans_onduleur_d_une_autre_taille, materiel_de_la_conception, options_de_la_conception,
    )

    resultat = _resultat_du_modele(getattr(calepinage, 'resultat', None))
    entree = (resultat or {}).get(CLE_ENTREE) or {}
    if entree.get('onduleur_produit') not in (None, ''):
        # Repris (C2) ou désigné à la main (Q-a) sur la source : venu de l'original, marqué « repris ».
        # R76 — la copie d'une copie garde aussi le nombre d'onduleurs et la longueur de chaîne forcée que la
        # copie d'un original écrit (``ajout`` plus bas) : ils se lisent sur l'entrée BRUTE de la source, le
        # filtre des clés blanches (:data:`CHAMPS_ENTREE_DU_MODELE`) ne les laisse pas passer.
        brute = ((getattr(calepinage, 'resultat', None) or {}).get(CLE_ENTREE) or {})
        gardees = {cle: copy.deepcopy(brute[cle]) for cle in CLES_DE_POSE_DE_L_ONDULEUR
                   if brute.get(cle) not in (None, '')}
        return {**resultat, CLE_ENTREE: {**resultat[CLE_ENTREE], **gardees},
                CLE_ONDULEUR_REPRIS: {'calepinage': calepinage.pk, 'onduleur_produit': entree['onduleur_produit']}}
    if lead_cible and lead_cible == getattr(calepinage, 'lead_id', None):
        return resultat
    # Lot 69 (onduleur-sol) : même règle que la carte — conception d'une autre taille que la pose, onduleur non
    # proposé, donc rien à reprendre (il reste à désigner) ; comptes égaux : lecture inchangée.
    lu = _sans_onduleur_d_une_autre_taille(calepinage, materiel_de_la_conception(calepinage))
    onduleur = (lu.get('produits') or {}).get('onduleur')
    if onduleur in (None, ''):
        # Lot 90 (A22) — la conception n'en donne aucun : la carte de l'original affiche celui de son devis LIÉ
        # (R92-12). Rien n'était repris, la copie relisait le sien au catalogue. Sans devis lié, l'onduleur affiché
        # n'est qu'une proposition du calcul : la copie fait la sienne.
        onduleur = onduleur_du_calepinage_lie(calepinage)[0]
    if onduleur in (None, ''):
        return resultat
    options = options_de_la_conception({}, calepinage, {})
    ajout = {'onduleur_produit': onduleur}
    if options.get('nombre_onduleurs'):
        ajout['nombre_onduleurs'] = options['nombre_onduleurs']
    if options.get('longueur_forcee'):
        ajout['longueur_chaine_forcee'] = options['longueur_forcee']
    return {CLE_ENTREE: {**entree, **ajout},
            CLE_ONDULEUR_REPRIS: {'calepinage': calepinage.pk, 'onduleur_produit': onduleur}}


#: ACON11 (D-ACAL-15) — les clés du document propres au site et au client
#: de la SOURCE : jamais recopiées vers un autre lead/client (modèle compris).
CLES_D_UN_AUTRE_SITE = ('consumption', 'billKwh', 'result', 'underlay',
                        'imageCapture')  # ACAL1041 : date de l'image du site

MESSAGE_CIBLE_SANS_REPERE = ("Le lead n'a pas de repère toit (GPS ou point "
                             "de toit) : placez-le d'abord")


def preparer_pour_cible(source, pin):
    """ACON11 (D-ACAL-15) — LA règle de copie d'un document vers un autre
    site : translaté sur ``pin`` (s'il y en a un), sans
    :data:`CLES_D_UN_AUTRE_SITE`. Lue par Dupliquer ET le modèle."""
    if pin is not None:
        from .translation_conception import translater_conception

        prepare = translater_conception(source, pin)
    else:
        prepare = copy.deepcopy(source)
    if isinstance(prepare, dict):
        for cle in CLES_D_UN_AUTRE_SITE:
            prepare.pop(cle, None)
    return prepare


def _preparateur_vers_un_autre_site(calepinage, lead_id):
    """ACON11 — la préparation d'une copie vers un AUTRE lead/client : le
    repère toit du lead cible (``apps.crm.selectors.repere_toit``) ; une
    source épinglée vers un lead sans repère est refusée (409, nommé)."""
    pin = None
    if lead_id:
        from apps.crm.selectors import get_company_lead, repere_toit

        pin = repere_toit(get_company_lead(calepinage.company, lead_id))[0]
        document = calepinage.roof_layout
        if pin is None and isinstance(document, dict) and document.get('pin'):
            raise DuplicationEnConflit(
                MESSAGE_CIBLE_SANS_REPERE,
                corps={'lead': MESSAGE_CIBLE_SANS_REPERE}, champ='lead')
    return lambda document: preparer_pour_cible(document, pin)


#: ACAL187 (D-ACAL-12) — Dupliquer un calepinage OUVERT sans cible : la
#: copie serait un second calepinage ouvert sur le MÊME lead.
MESSAGE_SOURCE_OUVERTE = ("Ce lead n'a qu'un calepinage ouvert : créez une "
                          "variante, ou indiquez un autre lead/client pour "
                          "la copie")


#: ACAL184 — UNE règle (modèle et Dupliquer) : le client de la copie est
#: celui du lead ; un couple lead/client qui se contredit est refusé.
MESSAGE_CLIENT_PAS_CELUI_DU_LEAD = (
    "Ce client n'est pas celui du lead choisi : laissez le client vide, il "
    "est repris du lead.")


class DuplicationEnConflit(VarianteRefusee):
    """ACAL187 — refus 409 : ``corps`` est la réponse publiée telle quelle."""

    def __init__(self, message, *, corps, champ='lead'):
        super().__init__(message, champ=champ)
        self.corps = corps

    def __reduce__(self):
        # Argument mot-clé obligatoire : sans ce réducteur l'exception ne se
        # « dé-picklise » pas (le lanceur de tests parallèle s'y bloquait).
        return (_reconstruire_duplication_en_conflit,
                (str(self), self.corps, self.champ))


def _reconstruire_duplication_en_conflit(message, corps, champ):
    return DuplicationEnConflit(message, corps=corps, champ=champ)


def _cible_de_copie(calepinage, lead_id, client_id, user=None):
    """ACAL187 — ``(lead_id, client_id)`` de la copie, ou un refus.

    Cible EXPLICITE (``lead_id`` et/ou ``client_id`` donnés) : bornée à la
    société de la source (``get_company_lead`` / ``get_company_client`` —
    une cible étrangère est « introuvable », jamais « interdite ») ; le
    client du lead est repris. Sans cible, la copie garde le rattachement de
    la source — refusé (409) quand la source est un calepinage OUVERT d'un
    lead (ni modèle, ni archivé) : Dupliquer sert à un AUTRE lead ou à un
    modèle, la même toiture se décline en VARIANTE.
    """
    company = calepinage.company
    if lead_id is ... and client_id is ...:
        if calepinage.lead_id and not _hors_unicite(calepinage):
            raise DuplicationEnConflit(
                MESSAGE_SOURCE_OUVERTE,
                corps={'lead': MESSAGE_SOURCE_OUVERTE})
        return calepinage.lead_id, calepinage.client_id
    lead_id = None if lead_id is ... else lead_id
    client_id = None if client_id is ... else client_id
    if not lead_id and not client_id:
        raise VarianteRefusee(
            "Indiquez le lead ou le client de la copie.", champ='lead')
    if lead_id:
        from .creation import lead_en_portee

        # ACON3 — dans la portée CRM de l'auteur (hors portée = absent).
        lead = lead_en_portee(company, lead_id, user)
        if lead is None:
            raise VarianteRefusee(f"Lead introuvable (#{lead_id}).",
                                  champ='lead')
        client_du_lead = getattr(lead, 'client_id', None)
        if client_id and client_du_lead and str(client_id) != str(
                client_du_lead):
            raise VarianteRefusee(MESSAGE_CLIENT_PAS_CELUI_DU_LEAD,
                                  champ='client')
        client_id = client_du_lead or client_id
        lead_id = lead.pk
    if client_id:
        from apps.crm.selectors import get_company_client

        if get_company_client(company, client_id) is None:
            raise VarianteRefusee(f"Client introuvable (#{client_id}).",
                                  champ='client')
    return lead_id or None, client_id or None


def _hors_unicite(calepinage):
    """Une source MODÈLE ou ARCHIVÉE n'est pas « le » calepinage ouvert de
    son lead : elle se duplique sans cible (ACAL187)."""
    from .archivage import est_archive
    from .modeles import est_modele

    return est_archive(calepinage) or est_modele(calepinage)


def _refuser_second_ouvert(calepinage, lead_id, *, user=None):
    """D-ACAL-12 — la cible ne reçoit pas un second calepinage OUVERT (409
    ``calepinage_creation_conflit.json``). Une source MODÈLE ne compte pas
    comme l'ouvert de son propre lead."""
    if not lead_id:
        return
    from ..selectors import calepinages_ouverts_du_lead
    from .creation import corps_conflit

    ouverts = [c for c in calepinages_ouverts_du_lead(calepinage.company,
                                                      lead_id)
               if not (c.pk == calepinage.pk and _hors_unicite(calepinage))]
    if ouverts:
        corps = corps_conflit(ouverts[0], user)
        raise DuplicationEnConflit(
            str(corps.get('lead') or corps.get('detail') or ''), corps=corps)


def dupliquer(calepinage, *, user=None, titre='', avec_variantes=True,
              roof_layout=..., lead_id=..., client_id=...,
              preparer_document=None):
    """Recopie la conception (et les variantes) vers un NOUVEAU calepinage.

    Le duplicata reste dans la MÊME société et garde le rattachement
    lead/client (sinon il violerait la contrainte « lead ou client »), mais
    il ne porte NI ``devis`` NI ``appel_offre_id`` : dupliquer une conception
    ne réquisitionne pas le devis de l'original.

    CALX35 — ``avec_variantes`` vaut ``True`` par DÉFAUT : c'est le
    comportement du service depuis CAL14, et la décision D12 exige qu'un
    réglage neuf ne change rien pour un appelant qui ne le passe pas. À
    ``False``, seule la conception suit : aucune variante n'est recopiée.

    ACAL117 — ce qui est copié est :data:`CHAMPS_COPIES` (conception +
    pertes) ; aucun résultat (re-simulable), aucune variante retenue, aucun
    rendu ; une version « Conception d'origine (copie de #C) » est déposée.
    ``roof_layout`` (facultatif) remplace la conception copiée (modèle
    translaté sur le repère du lead cible, D-ACAL-15).

    ``preparer_document`` (facultatif) : la MÊME transformation appliquée au
    document de CHAQUE variante copiée (modèle : translation sur le repère du
    lead cible, consommation d'un autre client retirée — D-ACAL-15), son
    empreinte recalculée ; elle reçoit une copie profonde.
    """
    from django.db import transaction

    from apps.ventes.services import layout_hash

    from ..models import Calepinage, CalepinageVariante
    from .versions import LIBELLE_CONCEPTION_ORIGINE, enregistrer_version

    if calepinage is None or not getattr(calepinage, 'pk', None):
        raise VarianteRefusee(
            "Le calepinage à dupliquer n'est pas enregistré.",
            champ='calepinage')
    # ACAL187 — la CIBLE (lead/client) est résolue et le « un seul ouvert
    # par lead » (D-ACAL-12) tenu AVANT toute écriture.
    lead_cible, client_cible = _cible_de_copie(calepinage, lead_id, client_id,
                                               user=user)
    autre_site = (preparer_document is None and roof_layout is ...
                  and (lead_cible, client_cible)
                  != (calepinage.lead_id, calepinage.client_id))
    if autre_site:  # ACON11 — même règle que le modèle (D-ACAL-15)
        preparer_document = _preparateur_vers_un_autre_site(calepinage,
                                                            lead_cible)
        if isinstance(calepinage.roof_layout, dict):
            roof_layout = preparer_document(calepinage.roof_layout)
            if roof_layout == calepinage.roof_layout:
                roof_layout = ...

    copies = {champ: copy.deepcopy(getattr(calepinage, champ, None))
              for champ in CHAMPS_COPIES}
    if roof_layout is not ...:
        copies['roof_layout'] = roof_layout
        copies['layout_hash'] = layout_hash(roof_layout) or ''
    copies['layout_hash'] = copies['layout_hash'] or ''
    copies['pertes'] = (copies['pertes']
                        if isinstance(copies['pertes'], list) else [])
    copies['resultat'] = _resultat_de_la_copie(calepinage, lead_cible)  # ACAL959 + ACAL1253

    from .creation import _verrou_creation, responsable_par_defaut

    with transaction.atomic(), _verrou_creation(calepinage.company_id,
                                                lead_cible):
        # Lot 2 critique #11 — le « un seul ouvert par lead » est relu SOUS
        # le verrou consultatif du lead cible (même verrou que creation.py /
        # liens.py), dans la transaction de la création : deux copies
        # simultanées vers le même lead n'en créent jamais deux.
        _refuser_second_ouvert(calepinage, lead_cible, user=user)
        if 'responsable' not in copies and 'responsable_id' not in copies:
            # ACAL297 — la copie (et la création depuis un modèle) STOCKE le
            # propriétaire du lead de SA cible.
            copies['responsable'] = responsable_par_defaut(
                calepinage.company, lead_cible)
        copie = Calepinage.objects.create(
            company=calepinage.company,
            lead_id=lead_cible,
            client_id=client_cible,
            titre=(titre or '').strip() or _titre_de_copie(calepinage),
            statut=Calepinage.Statut.BROUILLON,
            chaines_a_la_pose=True if autre_site else calepinage.chaines_a_la_pose,  # même toit, mêmes chaînes
            cree_par=user,
            **copies,
        )
        _ecarter_l_onduleur_inadapte(copie)  # ACAL2052 (D-ACAL-217) : jugé sur la pose de la copie
        sources = ((CalepinageVariante.objects
                    .filter(calepinage=calepinage).order_by('id'))
                   if avec_variantes else CalepinageVariante.objects.none())
        for source in sources:
            document_variante = source.roof_layout
            empreinte_variante = source.layout_hash or ''
            prepare = (preparer_document(copy.deepcopy(document_variante))
                       if preparer_document is not None
                       else document_variante)
            if prepare != document_variante:
                document_variante = prepare
                empreinte_variante = (layout_hash(document_variante) or ''
                                      if document_variante else '')
            CalepinageVariante.objects.create(
                company=copie.company,
                calepinage=copie,
                nom=source.nom,
                roof_layout=document_variante,
                layout_hash=empreinte_variante,
                resultat=None,
                retenue=False,
                cree_par=user,
            )
        # CYC-G2-03 — la copie porte SA version d'origine (historique non
        # vide, restaurable), sans résultat gelé.
        if copie.roof_layout is not None:
            enregistrer_version(
                copie, user=user,
                libelle=LIBELLE_CONCEPTION_ORIGINE.format(
                    source=calepinage.pk),
                resultat=None, meme_empreinte_admise=True)
    # ACAL187 — l'histoire de la copie commence par sa création ET sa
    # provenance.
    from .journal import journaliser_creation, noter

    journaliser_creation(copie, user=user)
    source = (getattr(calepinage, 'titre', '') or '').strip()
    noter(copie, f'Dupliqué depuis #{calepinage.pk}'
          + (f' (« {source} »)' if source else '')
          + (' — consommation, production et fond de plan non recopiés'
             if autre_site else ''), user=user)
    return copie


def _titre_de_copie(calepinage):
    """« <titre> (copie) » — dérivé de la donnée, jamais d'un nom figé."""
    titre = (getattr(calepinage, 'titre', '') or '').strip()
    # Colonne à 200 : un titre plein + « (copie) » levait DataError (500).
    return f'{titre[:192]} (copie)' if titre else 'Calepinage (copie)'
