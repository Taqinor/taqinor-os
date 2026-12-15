"""Socle des commandes « à blanc » ACAL2059 / ACAL2061 / ACAL2065 (lot 25).

Chaque commande liste, SANS RIEN ÉCRIRE, les devis non signés électroniquement
dont un rendu client changerait sous une règle future, pour que le fondateur
voie la liste avant toute application (patron de ``regles_calcul_ecarts_dryrun``).

Garanties :
- tout se passe dans :func:`lecture_seule` : une transaction ``READ ONLY`` sur
  PostgreSQL (toute écriture SQL lève une erreur), annulée d'office en fin ;
- chaque rendu tourne dans son propre point de sauvegarde annulé
  (:func:`rendre_sans_ecrire`) : une erreur, dont une écriture refusée, compte
  le devis en « rendu impossible » sans arrêter la commande ;
- un devis qui porte une ``DevisSignature`` (signature électronique) n'est
  JAMAIS candidat : il est compté à part et jamais rendu ;
- la sortie ne porte ni nom de client ni texte client : identifiant interne,
  référence, société (identifiant), statut, niveau de règles, NOMS des figures
  qui changent ; ``--detail`` ajoute avant → après pour les seuls nombres
  (un texte est réduit à sa longueur).

Lecture la plus large de « change » : toute clé de la charge utile de rendu
(``build_quote_data``, un niveau de sous-dictionnaire déplié) qui diffère, hors
clés internes (préfixe ``_``, ``avertissements_internes``). Les drapeaux
``regles_*`` de la charge utile sont LUS par le rendu (facture « après »,
arrondi affiché, pastille de validité…) : un drapeau qui bouge fait « changer »
le devis, sauf si la commande en MESURE tout l'effet par une valeur rendue
comparée (``Bilan(drapeaux_mesures=…)``) ; un devis où seuls de tels drapeaux
bougent, valeurs rendues égales, est compté à part (« aucune valeur rendue ne
change »). Un comparateur peut rendre plusieurs sorties (document complet, une
page, page publique) : chaque figure porte alors les sorties où elle change, et
chaque sortie est comptée. Un rendu TÉMOIN
(même état, rendu une seconde fois) écarte les clés instables d'un rendu à
l'autre (horodatage, jeton) : elles sont nommées à part, jamais listées comme
un changement.

Réseau PVGIS : par défaut chaque rendu tourne sous ``pvgis_profils.sans_reseau()``
(limité au bloc ; ni cache partagé, ni drapeau de panne). Une donnée en cache est
lue ; une donnée absente est refusée, et le devis dont le rendu en a eu besoin est
compté à part « impossible sans PVGIS » (même si le moteur est retombé sur une
autre source : son chiffre comparé serait faux). ``--reseau`` autorise l'appel
réseau (données publiques, sans effet sur un devis) et le cache des séries
publiques peut alors se remplir.

Écriture avalée : une garde d'exécution SQL note tout INSERT / UPDATE / DELETE
tenté pendant un rendu, même refusé puis avalé par le moteur ; le devis est
alors compté « rendu incomplet », ni identique ni changé.
"""
import contextlib
import copy
import logging
from collections import Counter
from numbers import Number

from django.db import connection, transaction

logger = logging.getLogger(__name__)

#: Clés de la charge utile qui ne sont pas des figures client.
CLES_INTERNES = frozenset({'avertissements_internes'})

#: Options de rendu du document complet (comme ``regles_calcul_ecarts_dryrun``).
OPTIONS_DOCUMENT = {'pdf_mode': 'full'}


@contextlib.contextmanager
def lecture_seule():
    """Transaction en lecture seule, annulée d'office. Rend la ligne de contrôle
    imprimée en tête de sortie (``transaction_read_only = on`` sur PostgreSQL)."""
    with transaction.atomic():
        etat = "base sans mode READ ONLY : transaction annulée d'office"
        if connection.vendor == 'postgresql':
            with connection.cursor() as curseur:
                curseur.execute('SET TRANSACTION READ ONLY')
                curseur.execute('SHOW transaction_read_only')
                etat = f"transaction_read_only = {curseur.fetchone()[0]} ; transaction annulée d'office"
        try:
            yield etat
        finally:
            transaction.set_rollback(True)  # garantie : aucune écriture


_VERBES_ECRITURE = ('INSERT', 'UPDATE', 'DELETE')


def _guetter_ecritures(ecritures):
    """Garde d'exécution SQL : note chaque ordre INSERT / UPDATE / DELETE TENTÉ,
    même si la transaction en lecture seule le refuse et que le moteur avale
    l'erreur (cas réel : ``TariffSettings.get`` = ``get_or_create`` d'une société
    sans réglage). Ne garde que le verbe : jamais la requête ni ses paramètres."""
    def garde(execute, sql, params, many, context):
        verbe = str(sql).lstrip()[:6].upper()
        if verbe in _VERBES_ECRITURE:
            ecritures.append(verbe)
        return execute(sql, params, many, context)
    return garde


def rendre_sans_ecrire(fonction, ecritures=None):
    """``fonction()`` dans un point de sauvegarde annulé d'office : une erreur
    (dont une écriture refusée par ``READ ONLY``) remonte à l'appelant sans
    casser la transaction englobante. ``ecritures`` (liste) reçoit le verbe de
    chaque écriture tentée, avalée ou non."""
    garde = _guetter_ecritures(ecritures if ecritures is not None else [])
    with transaction.atomic(), connection.execute_wrapper(garde):
        try:
            return fonction()
        finally:
            transaction.set_rollback(True)


def ecart_pourcentage(avant, apres):
    """``« (écart +33,3 %) »`` pour deux nombres ; avant nul : le dit, sans division ;
    sinon chaîne vide (texte, liste)."""
    def nombre(v):
        return isinstance(v, Number) and not isinstance(v, bool)
    if not (nombre(avant) and nombre(apres)):
        return ''
    if avant == 0:
        return ' (avant nul : écart en % non calculable)'
    pct = (float(apres) - float(avant)) / abs(float(avant)) * 100
    return f' (écart {pct:+.1f} %)'.replace('.', ',')


def ajouter_options(parser):
    parser.add_argument('--dry-run', action='store_true', default=True,
                        help="accepté, sans effet : la commande est à blanc de toute façon (rien n'est écrit)")
    parser.add_argument('--company', type=int, default=None, help='identifiant de la société')
    parser.add_argument('--ids', default='', help='identifiants internes de devis, séparés par des virgules')
    parser.add_argument('--limit', type=int, default=None, help='nombre maximal de candidats rendus')
    parser.add_argument('--reseau', action='store_true',
                        help="autorise l'appel réseau à PVGIS (interdit par défaut : seul le cache est lu)")
    parser.add_argument('--detail', action='store_true',
                        help="conservé : avant -> après et écart en % sont désormais toujours imprimés")


def devis_du_perimetre(opts):
    """Devis du périmètre demandé, annotés ``signe_electroniquement``, par identifiant."""
    from django.core.management.base import CommandError
    from django.db.models import Exists, OuterRef

    from apps.ventes.models import Devis, DevisSignature

    qs = Devis.objects.select_related('client', 'company').annotate(
        signe_electroniquement=Exists(DevisSignature.objects.filter(devis=OuterRef('pk'))))
    if opts.get('company') is not None:
        societes = Devis._meta.get_field('company').related_model.objects
        if not societes.filter(pk=opts['company']).exists():
            raise CommandError(f"société (--company) : aucune société ne porte l'identifiant {opts['company']} ; "
                               'rien n\'est listé')
        qs = qs.filter(company_id=opts['company'])
    ids = []
    for x in str(opts.get('ids') or '').replace(' ', '').split(','):
        if not x:
            continue
        if not (x.isascii() and x.isdigit()):
            raise CommandError(f"identifiants de devis (--ids) : « {x} » n'est pas un nombre ; "
                               'donnez des identifiants internes séparés par des virgules (ex. 12,34)')
        ids.append(int(x))
    if ids:
        qs = qs.filter(pk__in=ids)
    return qs.order_by('pk')


def construire(devis, options=None):
    """La charge utile du document, par le chemin de production."""
    from apps.ventes.quote_engine.builder import build_quote_data
    return build_quote_data(devis, dict(options or OPTIONS_DOCUMENT))


def _aplatir(data):
    out = {}
    for cle, valeur in (data or {}).items():
        if str(cle).startswith('_') or cle in CLES_INTERNES:
            continue
        if isinstance(valeur, dict):
            for sous, v in valeur.items():
                out[f'{cle}.{sous}'] = v
        else:
            out[cle] = valeur
    return out


#: Préfixe des drapeaux internes de niveau de règles (``regles_pose_reelle``,
#: ``regles_*_historique``, ``regles_calcul_origine``…) : ils pilotent le rendu,
#: ce ne sont pas des chiffres servis au client.
PREFIXE_DRAPEAUX_REGLES = 'regles_'


def est_drapeau_regles(figure):
    """Vrai pour un drapeau interne ``regles_*`` de la charge utile (clé de premier niveau)."""
    return str(figure).split('.', 1)[0].startswith(PREFIXE_DRAPEAUX_REGLES)


def _nom_figure(figure, sorties, toutes):
    """``« roi_a »`` si la figure change dans toutes les sorties comparées,
    sinon ``« roi_a [seulement : une page] »``."""
    if not toutes or not sorties or set(sorties) >= set(toutes):
        return figure
    return f'{figure} [seulement : {", ".join(s for s in toutes if s in sorties)}]'


def figures_qui_changent(avant, temoin, apres):
    """``({figure: (avant, après)}, {figures instables})`` — une figure instable
    (différente entre ``avant`` et ``temoin``, rendus du même état) n'est jamais
    comptée comme un changement."""
    a, t, b = _aplatir(avant), _aplatir(temoin), _aplatir(apres)
    instables = {k for k in set(a) | set(t) if a.get(k) != t.get(k)}
    change = {k: (a.get(k), b.get(k)) for k in sorted(set(a) | set(b))
              if k not in instables and a.get(k) != b.get(k)}
    return change, instables


@contextlib.contextmanager
def etat_en_memoire(devis, **valeurs):
    """Pose ``valeurs`` sur l'instance, en mémoire seulement, et restaure tout
    (``regles_calcul``, ``statut``, ``etude_params``) en sortie."""
    stocke = {c: copy.deepcopy(getattr(devis, c)) for c in ('regles_calcul', 'statut', 'etude_params')}
    stocke.update({c: copy.deepcopy(getattr(devis, c)) for c in valeurs if c not in stocke})
    try:
        for cle, valeur in valeurs.items():
            setattr(devis, cle, valeur)
        yield devis
    finally:
        for cle, valeur in stocke.items():
            setattr(devis, cle, valeur)


def valeur_sure(valeur):
    """Une valeur imprimable sans donnée client : nombres tels quels, texte réduit à sa longueur."""
    if valeur is None or isinstance(valeur, (bool, Number)):
        return repr(valeur)
    if isinstance(valeur, (list, tuple)) and all(isinstance(x, Number) and not isinstance(x, bool) for x in valeur):
        return repr(list(valeur))
    if isinstance(valeur, str):
        return f'<texte {len(valeur)} car.>'
    taille = f' {len(valeur)}' if hasattr(valeur, '__len__') else ''
    return f'<{type(valeur).__name__}{taille}>'


def _repartition(lignes):
    """``« accepte 3, envoye 2 » ; « niveau 1 : 4, niveau 12 : 1 »``."""
    statuts = Counter(s for s, _ in lignes)
    niveaux = Counter(n for _, n in lignes)
    par_statut = ', '.join(f'{s} {statuts[s]}' for s in sorted(statuts)) or '-'
    par_niveau = ', '.join(f'niveau {n} : {niveaux[n]}' for n in sorted(niveaux, key=lambda x: (x is None, x))) or '-'
    return par_statut, par_niveau


def _cle(devis):
    return (devis.statut, devis.regles_calcul)


def _entete_sans_montant(devis):
    """Identifiant interne, référence (relue à l'écran par le fondateur), statut et
    ancien niveau seulement (D-ACAL-243 : ni montant, ni société, ni nom de client)."""
    return f'devis {devis.pk} (réf. {devis.reference}, {devis.statut}, niveau {devis.regles_calcul})'


def _entete(devis):
    return (f'devis {devis.pk} (réf. {devis.reference}, société {devis.company_id}, '
            f'{devis.statut}, niveau {devis.regles_calcul})')


class Bilan:
    """Accumule les comptes et la liste, puis les imprime dans la forme commune."""

    def __init__(self, titre, libelle_hors_tache='hors de la tâche', libelle_hors_statut=None,
                 drapeaux_mesures=frozenset(), sorties=None):
        self.titre = titre
        #: Drapeaux ``regles_*`` dont TOUT l'effet rendu est mesuré par le comparateur
        #: (une valeur rendue comparée) : eux seuls ne font pas « changer » un devis.
        self.drapeaux_mesures = frozenset(drapeaux_mesures)
        #: Libellés des sorties rendues par le comparateur (``None`` : une seule).
        self.sorties = tuple(sorties) if sorties else None
        self.sorties_change = {}  # pk -> {figure: {sorties où elle change}}
        self.libelle_hors_tache = libelle_hors_tache
        #: ``None`` : aucun filtre de statut (groupe jamais imprimé).
        self.libelle_hors_statut = libelle_hors_statut
        self.hors_statut = []  # concernés, non signés, mais d'un statut non visé
        self.perimetre = 0
        self.hors_tache = 0
        self.signes = []
        self.candidats = []
        self.non_rendus = []
        self.identiques = []
        self.changent = []  # (devis, {figure: (avant, après)})
        self.impossibles = []  # (devis, type d'erreur)
        self.sans_pvgis = []  # devis dont le rendu aurait eu besoin du réseau PVGIS
        self.incomplets = []  # (devis, nombre d'écritures tentées et avalées)
        self.drapeaux_seuls = []  # (devis, {drapeaux à effet mesuré}) : aucune valeur rendue ne change
        self.drapeaux_lus = Counter()  # drapeaux à effet non mesuré qui font « changer » (nombre de devis)
        self.instables = Counter()

    def trier(self, devis, concerne, statut_vise=True):
        """Range un devis du périmètre : hors tâche, signé (intouché), d'un
        statut non visé (jamais candidat) ou candidat."""
        self.perimetre += 1
        if not concerne:
            self.hors_tache += 1
        elif devis.signe_electroniquement:
            self.signes.append(devis)
        elif not statut_vise:
            self.hors_statut.append(devis)
        else:
            self.candidats.append(devis)

    def comparer(self, comparateur, limit=None, reseau=False):
        """Rend chaque candidat (au plus ``limit``) par ``comparateur(devis)`` →
        ``({figure: (avant, après)}, instables[, {figure: {sorties}}])`` ; une
        erreur compte à part.
        Sauf ``reseau``, le rendu tourne sans réseau PVGIS : un devis qui en
        aurait eu besoin est compté « impossible sans PVGIS », jamais comparé."""
        from apps.parametres.pvgis_profils import sans_reseau
        a_rendre = self.candidats if limit is None else self.candidats[:max(limit, 0)]
        self.non_rendus = self.candidats[len(a_rendre):]
        for devis in a_rendre:
            ecritures = []
            erreur = None
            with contextlib.ExitStack() as pile:
                refus = [] if reseau else pile.enter_context(sans_reseau())
                try:
                    resultat = rendre_sans_ecrire(lambda d=devis: comparateur(d), ecritures)
                except Exception as exc:  # noqa: BLE001 — devis illisible compté à part (D-ENF22-BLE001)
                    logger.warning('%s : rendu impossible pour le devis %s', self.titre, devis.pk, exc_info=True)
                    erreur = exc
            if refus:  # le moteur a demandé le réseau : son chiffre (ou sa chute sur une autre source) est faux
                self.sans_pvgis.append(devis)
                continue
            if erreur is not None:
                self.impossibles.append((devis, type(erreur).__name__))
                continue
            change, instables = resultat[0], resultat[1]
            self.instables.update(instables)
            # B1 : un drapeau regles_* est lu par le rendu ; seul celui dont l'effet est
            # mesuré (valeur rendue comparée) est écarté, les autres font « changer ».
            mesures = {k for k in change if est_drapeau_regles(k)
                       and k.split('.', 1)[0] in self.drapeaux_mesures}
            change = {k: v for k, v in change.items() if k not in mesures}
            if ecritures:  # le moteur a avalé une écriture refusée : rendu non fiable, compté à part
                self.incomplets.append((devis, len(ecritures)))
            elif not change and mesures:  # rendu et comparé : aucune valeur rendue ne bouge
                self.drapeaux_seuls.append((devis, mesures))
            elif change:
                self.changent.append((devis, change))
                self.drapeaux_lus.update(k for k in change if est_drapeau_regles(k))
                if len(resultat) > 2:
                    self.sorties_change[devis.pk] = {k: resultat[2].get(k, set()) for k in change}
            else:
                self.identiques.append(devis)

    def imprimer(self, ecrire, etat, detail=False, liste=None, montants=True, pied=()):
        """``liste`` : devis à lister (par défaut ceux dont une figure change, puis
        ceux au rendu incomplet : leur chiffre n'est pas fiable, le fondateur doit
        les voir) ; chacun porte les figures qui changent (ou son motif).
        ``montants=False`` (D-ACAL-243) : par devis, identifiant interne, référence,
        statut, ancien niveau et NOMS des figures seulement — ni valeur avant /
        après, ni écart, ni société, ni nom de client.
        ``pied`` : lignes écrites juste avant le verdict final sur la LISTE."""
        entete = _entete if montants else _entete_sans_montant
        ecrire(self.titre)
        ecrire(f'lecture seule : {etat}')
        ecrire(f'périmètre : {self.perimetre} devis ; {self.libelle_hors_tache} : {self.hors_tache}')
        groupes = [('signés électroniquement, jamais candidats (intouchés)', self.signes)]
        if self.libelle_hors_statut:
            groupes.append((self.libelle_hors_statut, self.hors_statut))
        groupes.append(('candidats non signés', self.candidats))
        for libelle, groupe in groupes:
            par_statut, par_niveau = _repartition([_cle(d) for d in groupe])
            ecrire(f'{libelle} : {len(groupe)}')
            ecrire(f'  par statut : {par_statut}')
            ecrire(f'  par niveau de règles : {par_niveau}')
        rendus = len(self.candidats) - len(self.non_rendus)
        ecrire(f'rendus comparés : {rendus} ; identiques : {len(self.identiques)} ; '
               f'changent : {len(self.changent)} ; rendu impossible : {len(self.impossibles)} ; '
               f'impossible sans PVGIS : {len(self.sans_pvgis)} ; '
               f'rendu incomplet (écriture avalée) : {len(self.incomplets)}'
               + (f' ; non rendus (--limit) : {len(self.non_rendus)}' if self.non_rendus else ''))
        if self.sorties:
            def _par_sortie(s):
                return sum(1 for d, _ in self.changent
                           if any(s in v for v in self.sorties_change.get(d.pk, {}).values()))
            ecrire('changent par sortie : ' + ', '.join(f'{s} {_par_sortie(s)}' for s in self.sorties))
        lus = sum(1 for _, change in self.changent if any(est_drapeau_regles(k) for k in change))
        ecrire(f'drapeaux internes regles_* lus au rendu, effet non mesuré (devis comptés « changent ») : {lus}'
               + (' (' + ', '.join(f'{f} {n}' for f, n in sorted(self.drapeaux_lus.items())) + ')'
                  if self.drapeaux_lus else ''))
        drapeaux = Counter(f for _, noms in self.drapeaux_seuls for f in noms)
        ecrire(f'seuls des drapeaux internes regles_* à effet mesuré bougent, aucune valeur rendue ne change : '
               f'{len(self.drapeaux_seuls)}'
               + (' (' + ', '.join(f'{f} {n}' for f, n in sorted(drapeaux.items())) + ')' if drapeaux else ''))
        par_statut, par_niveau = _repartition([_cle(d) for d, _ in self.changent])
        ecrire(f'  changent par statut : {par_statut}')
        ecrire(f'  changent par niveau de règles : {par_niveau}')
        figures = Counter(f for _, change in self.changent for f in change)
        ecrire('  figures qui bougent (nombre de devis) : '
               + (', '.join(f'{f} {n}' for f, n in figures.most_common()) or '-'))
        changes = {d.pk: change for d, change in self.changent}
        if liste is None:
            liste = [d for d, _ in self.changent] + [d for d, _ in self.incomplets]
        listes = [(d, changes.get(d.pk, {})) for d in liste]
        impossibles = {d.pk for d, _ in self.impossibles}
        incomplets = {d.pk for d, _ in self.incomplets}
        non_rendus = {d.pk for d in self.non_rendus}
        sans_pvgis = {d.pk for d in self.sans_pvgis}
        drapeaux_seuls = {d.pk for d, _ in self.drapeaux_seuls}
        ecrire('LISTE (identifiant interne, puis les figures qui changent) :')
        for devis, change in listes:
            sorties = self.sorties_change.get(devis.pk, {})
            noms = ', '.join(_nom_figure(f, sorties.get(f), self.sorties) for f in change) or (
                'impossible sans PVGIS' if devis.pk in sans_pvgis
                else 'rendu impossible' if devis.pk in impossibles
                else 'rendu incomplet' if devis.pk in incomplets
                else 'non rendu (--limit)' if devis.pk in non_rendus
                else 'aucune valeur rendue ne change (seul un drapeau interne regles_* à '
                     'effet mesuré bouge)'
                if devis.pk in drapeaux_seuls
                else 'aucune figure client')
            ecrire(f'  {entete(devis)} : {noms}')
            for figure, (avant, apres) in (change.items() if montants else ()):  # avant, après, écart en %
                ecrire(f'      {figure} : {valeur_sure(avant)} -> {valeur_sure(apres)}'
                       f'{ecart_pourcentage(avant, apres)}')
        ecrire(f'impossible sans PVGIS (donnée absente du cache ; --reseau pour l\'autoriser) : {len(self.sans_pvgis)}')
        for devis in self.sans_pvgis:
            ecrire(f'  {entete(devis)}')
        ecrire(f'rendu impossible : {len(self.impossibles)}')
        for devis, erreur in self.impossibles:
            ecrire(f'  {entete(devis)} : {erreur}')
        ecrire(f'rendu incomplet (le moteur a tenté une écriture, refusée puis avalée ; ni identique ni changé) : '
               f'{len(self.incomplets)}')
        for devis, nombre in self.incomplets:
            ecrire(f'  {entete(devis)} : {nombre} écriture(s) tentée(s)')
        if self.instables:
            ecrire('figures instables d\'un rendu à l\'autre, écartées (nombre de devis) : '
                   + ', '.join(f'{f} {n}' for f, n in self.instables.most_common()))
        # Un devis non évalué n'a pas été comparé : une liste vide ne prouve alors rien.
        non_evalues = len(self.sans_pvgis) + len(self.impossibles) + len(self.incomplets) + len(self.non_rendus)
        for ligne in pied:
            ecrire(ligne)
        if not listes and non_evalues:
            ecrire(f'LISTE NON CONCLUANTE : aucun devis listé, mais {non_evalues} devis non évalué(s) ; '
                   'la liste n\'est pas concluante')
            return
        if non_evalues:
            ecrire('devis non évalués (impossible sans PVGIS, rendu impossible, rendu incomplet, non rendus) : '
                   f'{non_evalues} ; la liste n\'est pas concluante pour eux')
        ecrire('LISTE VIDE' if not listes else f'LISTE NON VIDE : {len(listes)}')
