"""L'enveloppe de ``electrique.resultat_calepinage`` : ne pas refaire un calcul déjà fait, ne pas se relire sans fin.

Lot 69 (mémoire de l'onglet Fixation) — l'inventaire des sorties (``views/sorties.py``) lit le résultat publié DEUX
fois : la note de calcul (``rapport.resultat_du_rapport``) puis l'indicateur « le DXF porte les chaînes »
(``plan_cablage``, ``publication_croisee=False``). Chaque lecture recopie les blocs de simulation et recalcule câbles,
sections, bordereau et protections. :func:`une_publication_par_lecture` sert la seconde depuis la première — le MÊME
calcul, sur le MÊME objet, dans la MÊME requête. Hors du cadre, rien n'est retenu : aucun cache de module.

Lot 92 — boucle prouvée le 27/12/2026 : l'écart avec un devis brouillon juge l'onduleur vendu, dont l'empreinte relit
l'ombrage et le productible de la pose, donc ce résultat, qui relit l'écart. Sans fin : ces lectures avalent
``RecursionError`` et passent à la suivante.

Lot 93 (R1) — la page du devis juge l'onduleur vendu en relisant l'ombrage et le productible de la pose, chacun sur sa
propre lecture du calepinage : 12 à 30 calculs du même résultat pour une phrase. :func:`une_publication_par_dossier`.
"""
import contextlib
import contextvars
import copy
import functools

_PUBLICATION_PAR_LECTURE = contextvars.ContextVar('calepinage_publication_par_lecture', default=None)

#: Les calepinages (pk) dont la publication CROISÉE est en cours sur ce fil.
_CROISEE_EN_COURS = contextvars.ContextVar('calepinage_publication_croisee_en_cours', default=frozenset())


@contextlib.contextmanager
def une_publication_par_lecture():
    """Le temps du bloc, ``resultat_calepinage(calepinage)`` sans surcharge n'est calculé qu'UNE fois par calepinage ;
    à la sortie, tout est relâché.

    Une publication croisée (complète) sert aussi une lecture ``publication_croisee=False`` :
    ``electrique.affectation`` est calculée avant toute lecture croisée, donc identique. L'inverse n'est jamais servi
    (les clés croisées manqueraient). Un calcul qui lève n'est pas retenu.
    """
    memoire = {}
    jeton = _PUBLICATION_PAR_LECTURE.set(memoire)
    try:
        yield
    finally:
        _PUBLICATION_PAR_LECTURE.reset(jeton)
        memoire.clear()


_PUBLICATION_PAR_DOSSIER = contextvars.ContextVar('calepinage_publication_par_dossier', default=None)


@contextlib.contextmanager
def une_publication_par_dossier():
    """Le temps du bloc (une lecture pure), le résultat d'un même dossier n'est calculé qu'une fois, même relu de la base
    dans un autre objet : même identifiant ET mêmes champs. À la sortie du bloc le plus large, tout est relâché ; chaque
    relecture reçoit sa copie."""
    if _PUBLICATION_PAR_DOSSIER.get() is not None:
        yield
        return
    jeton = _PUBLICATION_PAR_DOSSIER.set([])
    try:
        yield
    finally:
        _PUBLICATION_PAR_DOSSIER.reset(jeton)


#: Les contextes qui abrègent ou changent la publication (nom de la variable, valeur au repos) : un calcul fait dans
#: l'un d'eux ne sert que sous le même.
CONTEXTES_DE_LECTURE = {
    'productible_pose_seul': False, 'production_nulle_en_cours': frozenset(), 'calepinage_lecture_de_liste': False,
    'onduleur_en_decision': False, 'propose_en_lecture': False, 'calepinage_chaleur_en_clair': True,
    'electrical_service_variante_imposee': None, 'productible_pose_en_liste': False,
}


def _etat_du_dossier(calepinage):
    """Ce qui distingue deux lectures : les champs chargés et les :data:`CONTEXTES_DE_LECTURE`."""
    champs = {f.attname: calepinage.__dict__[f.attname] for f in calepinage._meta.concrete_fields
              if f.attname in calepinage.__dict__}
    poses = {variable.name: valeur for variable, valeur in contextvars.copy_context().items()}
    return champs, {nom: poses.get(nom, repos) for nom, repos in CONTEXTES_DE_LECTURE.items()}


def _par_dossier(calculer, *args, **options):
    """Le calcul, servi une fois par dossier sous :func:`une_publication_par_dossier`. Une publication complète sert une
    lecture ``publication_croisee=False``, jamais l'inverse ; un calcul qui lève n'est pas retenu."""
    memoire = _PUBLICATION_PAR_DOSSIER.get()
    croisee = bool(options.get('publication_croisee', True))
    if (memoire is None or len(args) != 1 or not hasattr(args[0], '_meta')
            or any(v is not None for k, v in options.items() if k != 'publication_croisee')):
        return calculer(*args, **options)
    etat = _etat_du_dossier(args[0])
    for lu, complete, servi in memoire:
        if (complete or not croisee) and lu == etat:
            return copy.deepcopy(servi)
    servi = calculer(*args, **options)
    memoire.append((copy.deepcopy(etat), croisee, copy.deepcopy(servi)))
    return servi


def _memorisee(calculer, *args, **options):
    """Le calcul, servi une fois par calepinage sous :func:`une_publication_par_lecture`."""
    memoire = _PUBLICATION_PAR_LECTURE.get()
    croisee = options.get('publication_croisee', True)
    surcharges = [v for k, v in options.items() if k != 'publication_croisee']
    if memoire is None or len(args) != 1 or any(v is not None for v in surcharges):
        return _par_dossier(calculer, *args, **options)
    calepinage = args[0]
    retenu = memoire.get(id(calepinage))
    if retenu is not None and retenu[0] is calepinage and (retenu[1] or not croisee):
        return retenu[2]
    servi = _par_dossier(calculer, *args, **options)
    memoire[id(calepinage)] = (calepinage, bool(croisee), servi)
    return servi


def une_publication_unique(modele, calculer):
    """``calculer`` (signature et texte de ``modele``), une seule publication croisée à la fois par calepinage : la
    relecture du MÊME calepinage pendant la sienne se fait sans les ``electrique.LECTURES_CROISEES`` (aucune clé que
    lisent l'ombrage, le productible ou les verdicts électriques n'en dépend, ACAL2085)."""
    @functools.wraps(modele)
    def resultat_calepinage(*args, **options):
        cle = getattr(args[0] if args else options.get('calepinage'), 'pk', None)
        en_cours = _CROISEE_EN_COURS.get()
        if cle is None or not options.get('publication_croisee', True):
            return _memorisee(calculer, *args, **options)
        if cle in en_cours:
            return _memorisee(calculer, *args, **{**options, 'publication_croisee': False})
        jeton = _CROISEE_EN_COURS.set(en_cours | {cle})
        try:
            return _memorisee(calculer, *args, **options)
        finally:
            _CROISEE_EN_COURS.reset(jeton)
    return resultat_calepinage
