"""CAL8 — l'historique du calepinage : des instantanés GELÉS, purge bornée.

LE DÉFAUT QUE CE MODULE CORRIGE
--------------------------------
L'atelier 3D des ventes n'historise RIEN : ``Devis.roof_layout`` est écrasé à
chaque enregistrement. Un commercial qui a repris sa toiture ce matin ne peut
pas revenir à l'état de la veille — l'état de la veille n'existe plus nulle
part. Le module Calepinage garde, lui, une trace de chaque enregistrement
SIGNIFICATIF.

LES TROIS RÈGLES
----------------
1. **Une version par enregistrement SIGNIFICATIF.** « Significatif » = le
   DOCUMENT a changé : son empreinte « document »
   (``services.layout.empreinte_document``, ACAL39 / D-ACAL-4) diffère de
   celle du document de la dernière version. ``layout_hash`` (l'empreinte
   « imprimée » des ventes, péremption du devis) n'en décide PAS : elle est
   aveugle à l'horizon, aux champs au sol, à l'épingle. Ré-enregistrer à
   l'identique (double-clic, renvoi réseau, état d'écran) ne pollue pas
   l'historique.
2. **Une version n'est JAMAIS modifiée après sa création.** C'est ce qui en
   fait une preuve : un instantané qu'on peut retoucher ne prouve rien. Le
   modèle lui-même refuse la ré-écriture (``CalepinageVersion.save``).
3. **La purge est BORNÉE et OFF par défaut.** Rien n'est jamais purgé tant que
   la société n'a pas SAISI sa borne : une conservation « par défaut » qui
   efface silencieusement l'historique de quelqu'un est exactement ce qu'il ne
   faut pas faire. La borne est rangée dans la section ``presets`` des
   réglages société (CAL45) — aucune huitième section n'est créée.

Aucune migration ici : les modèles arrivent dans ``0001_initial`` (CAL7).
"""
from __future__ import annotations

#: Clé de la borne de conservation, dans la section ``presets`` des réglages
#: société (CAL45). Absente ⇒ purge DÉSACTIVÉE (rien n'est jamais retiré).
CLE_BORNE_PURGE = 'versions_conservees'

#: ACAL92 — le libellé de la version FIGÉE déposée à la révision d'un devis
#: (``receivers.relier_calepinage_au_devis_revise``) : la conception ENVOYÉE
#: au client, relue pour rendre le PDF du devis remplacé
#: (``selectors.conception_figee_du_devis``).
LIBELLE_VERSION_ENVOYEE = 'Version envoyée — {reference}'

#: ACAL45 — l'état d'avant une restauration (``restaurer_version``).
LIBELLE_AVANT_RESTAURATION = 'Avant restauration de #{version}'

#: ACAL117 — la conception d'origine d'une copie (``variantes.dupliquer``).
LIBELLE_CONCEPTION_ORIGINE = "Conception d'origine (copie de #{source})"

#: R104-10 — l'état d'avant « Retenir » et d'avant « ne plus retenir » (``services.variantes``).
LIBELLE_AVANT_RETENUE = 'Avant de retenir « {nom} »'
LIBELLE_AVANT_RETOUR = 'Avant de ne plus retenir « {nom} »'

#: Les versions PIVOTS ne sont JAMAIS purgées (``purger_versions``) : la
#: preuve de ce qui a été envoyé (ACAL92), le retour arrière d'une
#: restauration (ACAL45), l'origine d'une copie (ACAL117), ce que « Retenir »
#: et « Revenir » défont (R104-10-d). Préfixes tirés des
#: libellés ci-dessus — un seul endroit à tenir.
PREFIXES_VERSIONS_PIVOTS = tuple(
    gabarit.split('{', 1)[0] for gabarit in (
        LIBELLE_VERSION_ENVOYEE, LIBELLE_AVANT_RESTAURATION,
        LIBELLE_CONCEPTION_ORIGINE, LIBELLE_AVANT_RETENUE, LIBELLE_AVANT_RETOUR))


class VersionInvalide(ValueError):
    """Erreur métier sur l'historique, avec un message français.

    ``champ`` nomme le champ fautif pour que l'écran puisse le pointer au lieu
    d'afficher un « non enregistré » générique.
    """

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


def derniere_version(calepinage):
    """La version la plus récente de ``calepinage``, ou ``None``."""
    from ..models import CalepinageVersion

    if calepinage is None or not calepinage.pk:
        return None
    return (CalepinageVersion.objects
            .filter(calepinage=calepinage)
            .order_by('-created_at', '-id')
            .first())


def instant_de_la_pose(calepinage, document=None):
    """D107-14 — quand la pose dessinée a été enregistrée (heure du Maroc).

    ``document`` est la conception réellement dessinée (l'as-built : celle que
    le chantier a reçue) ; à défaut, la conception courante. C'est la PREMIÈRE
    version de la dernière suite qui porte cette pose : la révision d'un devis
    et le constat de pose en redéposent une copie, qui n'est pas un
    enregistrement. ``None`` dès que la dernière version ne porte pas CETTE
    pose : un instant qui n'est pas le sien n'est jamais imprimé.
    """
    from core.dates import TZ_METIER

    from ..models import Calepinage, CalepinageVersion
    from .layout import empreinte_document

    if not isinstance(calepinage, Calepinage) or not calepinage.pk:
        return None  # pivot d'essai ou de contrat : aucun historique
    pose = calepinage.roof_layout if document is None else document
    if not pose:
        return None
    empreinte = empreinte_document(pose)
    instant = None
    versions = (CalepinageVersion.objects.filter(calepinage=calepinage)
                .order_by('-created_at', '-id')
                .values_list('roof_layout', 'created_at'))
    for dessin, cree_le in versions.iterator(chunk_size=10):
        if empreinte_document(dessin) != empreinte:
            break
        instant = cree_le
    return instant and instant.astimezone(TZ_METIER)


def mention_de_version(calepinage, document=None, *, langue='fr',
                       code='version_enregistree'):
    """« Version enregistrée le 01/12/2026 à 10:05 », ``''`` sans instant."""
    from core.dates import date_locale, heure_locale

    from .documents.libelles_document import libelle

    instant = instant_de_la_pose(calepinage, document)
    if instant is None:
        return ''
    return libelle(code, langue).format(
        date=date_locale(instant), heure=heure_locale(instant))


def suffixe_de_version(calepinage, document=None):
    """« -2026-12-01-10h05m00s » pour un nom de fichier, ``''`` sans instant."""
    from core.dates import formater_local

    return formater_local(instant_de_la_pose(calepinage, document),
                          '-%Y-%m-%d-%Hh%Mm%Ss')


#: CALX366 — marqueur « prendre le résultat du calepinage » (le défaut) : un
#: ``None`` explicite est une valeur légitime, il ne peut donc pas en tenir lieu.
_RESULTAT_DU_CALEPINAGE = object()


def enregistrer_version(calepinage, *, user=None, libelle='',
                        resultat=_RESULTAT_DU_CALEPINAGE,
                        meme_empreinte_admise=False):
    """Dépose un instantané GELÉ — seulement si le DOCUMENT a changé.

    Returns:
        La ``CalepinageVersion`` créée, ou ``None`` si l'empreinte est
        identique à celle de la dernière version (rien à historiser).

    La société et l'auteur sont posés CÔTÉ SERVEUR : la société est celle du
    calepinage, jamais une valeur lue d'un corps de requête.

    CALX366 — deux mots-clés ADDITIFS, sans effet par défaut (tous les
    appelants d'avant gardent leur comportement octet pour octet) :
    ``resultat`` gèle un résultat donné plutôt que ``calepinage.resultat``, et
    ``meme_empreinte_admise`` historise même quand la géométrie n'a pas bougé.
    C'est le cas de la version née des écarts de POSE RÉELLE
    (``services/asbuilt.py::version_depuis_ecarts``) : le chantier ne change
    pas le dessin, il en constate l'écart — et cette constatation est
    précisément ce qu'on veut figer.
    """
    from ..models import CalepinageVersion

    if calepinage is None or not calepinage.pk:
        raise VersionInvalide(
            "Impossible d'historiser un calepinage qui n'est pas encore "
            "enregistré.", champ='calepinage')

    from .layout import empreinte_document

    precedente = derniere_version(calepinage)
    empreinte = calepinage.layout_hash or ''
    # ACAL39 — dédoublonnage sur l'empreinte DOCUMENT, jamais layout_hash.
    if (not meme_empreinte_admise and precedente is not None
            and empreinte_document(precedente.roof_layout)
            == empreinte_document(calepinage.roof_layout)):
        return None

    return CalepinageVersion.objects.create(
        company=calepinage.company,
        calepinage=calepinage,
        libelle=libelle or '',
        roof_layout=calepinage.roof_layout,
        layout_hash=empreinte,
        resultat=(calepinage.resultat if resultat is _RESULTAT_DU_CALEPINAGE
                  else resultat),
        cree_par=user,
    )


def _borne_de_purge(company):
    """La borne de conservation SAISIE par ``company``, ou ``None`` (= OFF).

    Une valeur absente, nulle, non entière ou ``<= 0`` vaut OFF : on ne devine
    jamais une borne, et on ne purge jamais « par défaut ».
    """
    from ..selectors import parametres_de_societe

    brut = (parametres_de_societe(company).get('presets')
            or {}).get(CLE_BORNE_PURGE)
    if isinstance(brut, bool) or not isinstance(brut, int):
        return None
    return brut if brut > 0 else None


def purger_versions(calepinage, *, garder=None):
    """Retire les versions AU-DELÀ de la borne — les plus récentes survivent.

    Args:
        calepinage: le calepinage dont l'historique est purgé.
        garder: la borne. ``None`` ⇒ on lit celle SAISIE par la société ;
            toujours ``None`` ⇒ la purge est DÉSACTIVÉE et rien n'est retiré.

    Returns:
        Le nombre de versions effectivement retirées (0 si la purge est OFF).
    """
    from ..models import CalepinageVersion

    if calepinage is None or not calepinage.pk:
        return 0
    if garder is None:
        garder = _borne_de_purge(getattr(calepinage, 'company', None))
    if garder is None:
        return 0
    if isinstance(garder, bool) or not isinstance(garder, int) or garder <= 0:
        raise VersionInvalide(
            "La borne de conservation des versions doit être un entier "
            f"strictement positif (reçu : {garder!r}).",
            champ=CLE_BORNE_PURGE)

    from django.db.models import Q

    # Les versions PIVOTS (PREFIXES_VERSIONS_PIVOTS) sont hors borne : ni
    # comptées, ni retirées.
    pivots = Q()
    for prefixe in PREFIXES_VERSIONS_PIVOTS:
        pivots |= Q(libelle__startswith=prefixe)
    purgeables = (CalepinageVersion.objects
                  .filter(calepinage=calepinage)
                  .exclude(pivots))
    survivantes = list(
        purgeables
        .order_by('-created_at', '-id')
        .values_list('pk', flat=True)[:garder])
    a_retirer = purgeables.exclude(pk__in=survivantes)
    retirees = a_retirer.count()
    if retirees:
        a_retirer.delete()
    return retirees


def restaurer_version(version, *, user=None, libelle=''):
    """CAL20 — REJOUE une version : elle est ré-enregistrée, jamais ressuscitée.

    ACAL45 — toute restauration est RÉVERSIBLE : l'état d'avant est déposé
    en version « Avant restauration de #N » ; seul le DESSIN est restauré
    (``resultat`` intact, saisies conservées) ; le rendu 3D est vidé.

    L'histoire ne se réécrit pas. Restaurer n'EFFACE rien et ne MODIFIE aucun
    instantané : l'état restauré redevient l'état COURANT du calepinage et il
    est déposé comme une version DE PLUS, en tête de l'historique. On peut donc
    revenir sur une restauration comme sur n'importe quel enregistrement.

    Le chemin d'écriture est celui de tout le monde
    (``services.layout.enregistrer_layout``) : une seule façon d'écrire une
    conception, donc une seule façon de l'historiser. Rejouer la version DÉJÀ
    courante ne crée donc rien (``inchange``).

    Returns:
        ``{'calepinage', 'version', 'layout_hash', 'inchange'}`` —
        ``version`` est la version NEUVE (``None`` si rien n'a changé).

    Raises:
        VersionInvalide: version non enregistrée, ou détachée de son
            calepinage.
    """
    from .layout import enregistrer_layout

    if version is None or not getattr(version, 'pk', None):
        raise VersionInvalide(
            "Cette version n'existe pas : impossible de la restaurer.",
            champ='version')
    calepinage = getattr(version, 'calepinage', None)
    if calepinage is None:
        raise VersionInvalide(
            "Cette version n'est rattachée à aucun calepinage.",
            champ='version')

    from django.db import transaction

    from .layout import avec_plafonds_gardes, empreinte_document

    with transaction.atomic():
        courante = (empreinte_document(calepinage.roof_layout)
                    == empreinte_document(version.roof_layout))
        # Revue lot 8 (suite ACAL1720) — la version revient avec le plafond de
        # numérotation COURANT : un numéro dépensé depuis n'est jamais redonné.
        # 2e revue : le document remplacé est relu SOUS VERROU de ligne (comme `retenir_variante`).
        from ..models import Calepinage

        remplace = (Calepinage.objects.select_for_update().filter(pk=calepinage.pk)
                    .values_list('roof_layout', flat=True).first())
        entrant = avec_plafonds_gardes(remplace, version.roof_layout)
        if courante:
            # ACAL45 — restaurer la version DÉJÀ courante : rien à faire,
            # aucun instantané, ``resultat`` et rendu intacts.
            resultat = enregistrer_layout(calepinage, entrant, user=user)
        else:
            # ACAL45 — le verrou refuse AVANT l'instantané (rien n'est écrit).
            from .verrou import verifier_ecriture_autorisee

            verifier_ecriture_autorisee(calepinage)
            # (1) l'état COURANT est déposé « Avant restauration » dans la
            # MÊME transaction, sans geler un résultat (sorties périmées).
            enregistrer_version(
                calepinage, user=user,
                libelle=LIBELLE_AVANT_RESTAURATION.format(version=version.pk),
                resultat=None, meme_empreinte_admise=True)
            # (2) SEUL le dessin revient : ``Calepinage.resultat`` (saisies
            # électriques, raccordement, schéma, dérogations, simulation)
            # n'est pas touché — la simulation devient périmée par sa
            # propre empreinte ; (3) le rendu 3D (``roof_image``) est vidé.
            resultat = enregistrer_layout(
                calepinage, entrant, user=user,
                libelle=(libelle
                         or f'Restauration de la version #{version.pk}'),
                roof_image='')
            # ACAL287 — la restauration dépose une version DE PLUS (et
            # « Avant restauration ») : la même borne s'applique.
            purger_versions(calepinage)
    if not resultat['inchange']:
        # CAL26 — l'ÉVÉNEMENT « version restaurée », en plus de son effet
        # (l'enregistrement de conception se journalise de son côté).
        from .journal import journaliser_restauration

        journaliser_restauration(calepinage, version=version, user=user)
    return resultat
