"""PRIX-CARTE (24/12/2026) — LE PLAN D'UNE TAILLE : les lignes que le devis AURA.

Invariant : le prix qu'affiche une carte est celui qu'« Appliquer » écrit. Deux
machineries répondaient
à la question : la carte RECOMPOSAIT un kit neuf (onduleur et batterie compris),
l'application ne portait que des QUANTITÉS (l'onduleur d'hier restait) et la carte
ignorait les lignes tapées par le vendeur. :func:`plan_de_taille` est désormais
la seule réponse : la carte la CHIFFRE, ``appliquer_au_devis`` l'ÉCRIT.

LE SENS RETENU : le devis reçoit le système que la carte promet (onduleur et
batterie adaptés au nouveau compte de panneaux), et la carte part des LIGNES DU
DEVIS. Une classe de matériel restée telle que la composition la pose suit la
composition de la nouvelle taille ; tout ce que le vendeur a changé reste à lui
(prix, quantité verrouillée, câble au métré saisi, matériel choisi).

PLUSIEURS VILLAS (lignes groupées) : aucune règle ne dit comment une taille se partage
entre les villas. :class:`_AtelierVillas` n'en invente pas : il refait, ligne par ligne, ce
que la resynchronisation écrit déjà sur un tel devis (l'écart porté par la plus grosse ligne
libre, le matériel de chaque villa gardé), et la carte chiffre CE devis-là.

PUR : rien n'est écrit ici. Les lignes du plan sont des copies en mémoire des
lignes vendues (clé primaire gardée) et des lignes neuves non enregistrées.
"""
import copy
import logging
from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

from core.money import quantize_mad

logger = logging.getLogger(__name__)

#: Classes dont la quantité suit le nombre de panneaux.
CLASSES_AU_COMPTE = ('structure', 'socle', 'cable_dc', 'cable_terre')
#: Accessoires qui n'existent que derrière un onduleur Huawei.
CLASSES_HUAWEI = ('smart_meter', 'wifi_dongle')

MSG_PANNEAUX_VERROUILLES = (
    'La quantité de la ligne « %s » a été saisie à la main : elle ne suit pas une '
    'taille de %s panneaux. Corrigez cette quantité sur le devis, ou revenez à une '
    'taille qui la respecte.')
MSG_BATTERIE_VERROUILLEE = (
    'La quantité de la ligne « %s » a été saisie à la main : elle ne suit pas une banque de '
    '%s modules. Corrigez cette quantité sur le devis, ou revenez à une taille qui la respecte.')
MSG_LIGNE_VERROUILLEE = (
    'La ligne « %s » porte une valeur saisie à la main que cette taille changerait : rien '
    "n'a été écrit. Rouvrez le devis, puis recalculez la taille.")
MSG_ONDULEUR_GARDE = (
    "L'onduleur « %s » %s : il est gardé, alors que %s panneaux appellent « %s ».")
RAISON_PRIX_TAPE = 'porte un prix saisi à la main'
RAISON_QUANTITE_TAPEE = 'porte une quantité saisie à la main'
RAISON_REMISE = 'porte une remise négociée'
RAISON_HORS_CATALOGUE = "n'a pas de prix au catalogue"
RAISON_PRIX_DIFFERENT = 'porte un prix différent du catalogue actuel'
MSG_VILLAS_NON_REPARTIES = (
    'Ce devis compte plusieurs villas : %s panneaux ne peuvent pas être répartis entre elles '
    'automatiquement. Corrigez le nombre de panneaux villa par villa sur le devis.')
MSG_TAILLE_INCALCULABLE = (
    "Le prix de la taille de %s panneaux n'a pas pu être calculé, et le devis ne peut donc pas "
    'la recevoir. Vérifiez que le matériel du devis est toujours au catalogue, ou choisissez '
    'une autre taille.')
MSG_TAILLE_D_AVANT = (
    "Cette taille a été calculée avant le changement du calcul des prix : le devis n'aurait pas "
    "le prix affiché. Recalculez la taille pour l'appliquer.")
MSG_MATERIEL_ADAPTE = (
    'Matériel adapté à %s panneaux : « %s » remplace « %s », au prix catalogue du jour.')
MSG_SUBSTITUTION_NEGOCIEE = (
    'La ligne « %s » %s : '
    'la remplacer par « %s » effacerait le prix convenu. Remettez la ligne '
    'au prix catalogue, ou faites la substitution à la main '
    'sur le devis.')


@dataclass
class PlanTaille:
    """Les lignes d'une taille, leur prix par option, et ce qui empêche de l'écrire."""
    nb_panneaux: int
    lignes: list
    #: ``{'sans'|'avec': CompositionLignes}`` — ce que chaque option vend.
    compositions: dict = field(default_factory=dict)
    #: ``{'sans'|'avec': total TTC}`` — la chaîne de totaux du devis.
    #: Vide quand ``blocage`` est posé : un prix que le devis refuserait n'est pas un prix.
    prix: dict = field(default_factory=dict)
    avertissements: list = field(default_factory=list)
    #: Phrase française quand le devis ne peut PAS recevoir la taille en l'état.
    blocage: str = ''
    substitutions: dict = field(default_factory=dict)
    batterie_modules: int = None


def _decimal(valeur):
    try:
        return Decimal(str(valeur if valeur is not None else 0))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal(0)


def _qte(ligne):
    return _decimal(getattr(ligne, 'quantite', 0))


def _somme(lignes):
    return sum((_qte(ligne) for ligne in lignes), Decimal(0))


def _pid(ligne):
    return getattr(getattr(ligne, 'produit', None), 'pk', None)


def _signature(lignes):
    """Le matériel d'un groupe : ce qui est vendu et en quelle quantité, prix exclu."""
    return Counter((_pid(ligne), _qte(ligne).normalize()) for ligne in lignes)


def _villa(ligne):
    """Le numéro de villa de la ligne ; 0 pour une ligne commune."""
    return getattr(ligne, 'groupe_index', None) or 0


def _noms(lignes):
    return ' + '.join(dict.fromkeys(ligne.designation or '' for ligne in lignes))


def _famille(role):
    role = role or ''
    for famille in ('structure', 'onduleur'):
        if role.startswith(famille):
            return famille
    return role


def _raison_du_prix(ligne):
    """Pourquoi le prix de la ligne appartient au VENDEUR ; vide s'il vient du catalogue.

    Une ligne posée par la composition (``ligne_composee``) reçoit la marque ``prix_manuel``
    dès que quelqu'un tape son prix. Sans cette marque, un prix différent de celui du
    catalogue dit seulement que le CATALOGUE a bougé depuis : rien n'a été négocié. Une ligne
    dont la provenance n'est pas connue garde le bénéfice du doute, et la phrase le dit.
    """
    if getattr(ligne, 'prix_manuel', False):
        return RAISON_PRIX_TAPE
    prix = getattr(getattr(ligne, 'produit', None), 'prix_vente', None)
    if prix is None:
        return RAISON_HORS_CATALOGUE
    if getattr(ligne, 'ligne_composee', None) or (
            quantize_mad(_decimal(ligne.prix_unitaire)) == quantize_mad(_decimal(prix))):
        return ''
    return RAISON_PRIX_DIFFERENT


def _au_catalogue(ligne):
    """Le produit de la ligne peut-il encore être composé : ni archivé, ni sans prix de vente."""
    produit = getattr(ligne, 'produit', None)
    return bool(getattr(produit, 'prix_vente', None)) and not getattr(produit, 'is_archived', False)


def _raison_de_garder(ligne):
    return (RAISON_QUANTITE_TAPEE if getattr(ligne, 'quantite_manuelle', False)
            else _raison_du_prix(ligne))


class _Cible:
    """Une composition de catalogue, lue par famille de matériel."""

    def __init__(self, composition):
        self.composition = composition
        self.familles = {}
        for role, ligne in zip(composition.roles, composition):
            self.familles.setdefault(_famille(role), []).append(ligne)

    def lignes(self, famille):
        return self.familles.get(famille, [])


class _Atelier:
    """L'état mutable d'UN calcul de plan : les lignes en mémoire et leurs lectures."""

    def __init__(self, contexte, nb_panneaux, config, vendues):
        from apps.ventes.utils.options import has_two_options

        self.contexte = contexte
        self.devis = contexte.devis
        self.nb = int(nb_panneaux)
        self.config = config or {}
        self.lignes = [copy.copy(ligne) for ligne in vendues]
        self.deux = bool(has_two_options(self.devis))
        #: Batterie à côté d'un onduleur réseau : le kit de la taille se compose SANS batterie.
        self.batterie_sur_reseau = False
        self.options = (('sans', 'avec') if self.deux
                        else ('avec',) if self._avec_seule() else ('sans',))
        self.avant = {v: _somme(self.famille('panneau', v)) for v in self.options}
        self.plan = PlanTaille(nb_panneaux=self.nb, lignes=self.lignes)
        self.reference, self.cible = {}, {}
        #: Options dont l'onduleur du devis est resté en place.
        self.onduleur_garde = set()

    def _avec_seule(self):
        """L'étiquette du document (``quote_engine.builder``) : une batterie VENDUE fait un
        devis « avec », y compris à côté d'un onduleur réseau (AMOT8, règles corrigées)."""
        from apps.ventes.utils.options import familles_des_lignes, familles_servables
        familles = familles_des_lignes(self.lignes)
        sans_ok, avec_ok = familles_servables(**familles)
        self.batterie_sur_reseau = bool(
            familles['has_batterie'] and sans_ok and not avec_ok
            and getattr(self.contexte, 'corrige', True))
        return bool(familles['has_batterie'] and (avec_ok or self.batterie_sur_reseau))

    # ── Lectures ────────────────────────────────────────────────────────────
    def role(self, ligne):
        from apps.ventes.domain.composition import _classe_kit_de_ligne
        from apps.ventes.offres_tailles import _role_de_la_ligne
        return (_role_de_la_ligne(ligne.designation or '', ligne, self.devis)
                or _classe_kit_de_ligne(ligne))

    def vue(self, option=None):
        """Les lignes que vend ``option`` (toutes sur un devis à une option)."""
        if option is None or not self.deux:
            return list(self.lignes)
        from apps.ventes.utils.options import AVEC_BATTERIE, SANS_BATTERIE, filter_lines_for_option
        return filter_lines_for_option(
            self.lignes, SANS_BATTERIE if option == 'sans' else AVEC_BATTERIE, devis=self.devis)

    def famille(self, famille, option=None):
        return [ligne for ligne in self.vue(option) if _famille(self.role(ligne)) == famille]

    @property
    def compte_change(self):
        return any(avant != self.nb for avant in self.avant.values())

    def etapes(self):
        """Porte les lignes à la taille ; ``False`` si aucune composition n'existe pour elle."""
        from apps.ventes.offres_tailles import _resoudre_substitutions
        if not self.composer():
            return False
        produits = _resoudre_substitutions(
            self.config.get('equipements'),
            company=(getattr(self.contexte, 'entrees', None) or {}).get('company'))
        self.panneaux()
        self.onduleurs()
        self.batteries()
        self.substitutions(produits)
        self.quantites_au_compte()
        self.reste_du_kit()
        self.forfaits()
        self.chiffrer()
        return True

    def composer(self):
        """La composition d'AUJOURD'HUI (repère) et celle de la taille ; ``False`` si l'une manque."""
        kwh = getattr(self.contexte, 'module_batterie_kwh', None)
        modules = self.config.get('batterie_nb_modules')
        voulue = float(modules) * float(kwh) if modules and kwh else None
        for option in self.options:
            avec = option == 'avec' and not self.batterie_sur_reseau
            repere = _composition(self.contexte, int(self.avant[option]), avec, None)
            taille = _composition(self.contexte, self.nb, avec, voulue if avec else None)
            if not repere or not taille:
                return False
            self.reference[option], self.cible[option] = _Cible(repere), _Cible(taille)
        return True

    def standard(self, famille):
        """Le devis porte-t-il, pour cette famille, exactement ce que la composition pose ?"""
        return all(
            _signature(self.famille(famille, v)) == _signature(self.reference[v].lignes(famille))
            and not any(getattr(li, 'quantite_manuelle', False) for li in self.famille(famille, v))
            for v in self.options)

    # ── Écritures en mémoire ────────────────────────────────────────────────
    def _retirer(self, ligne):
        self.lignes[:] = [autre for autre in self.lignes if autre is not ligne]

    def ajouter(self, kit, variante=''):
        from apps.ventes.domain.lignes import _champs_a_la_creation
        from apps.ventes.models import LigneDevis
        self.lignes.append(LigneDevis(devis=self.devis, **_champs_a_la_creation(self.devis, dict(
            produit=kit.produit, designation=kit.designation, quantite=_decimal(kit.quantite),
            prix_unitaire=_decimal(kit.prix_unitaire), variante=variante, ligne_composee=True))))

    def _changer_produit(self, ligne, produit, designation, prix):
        """La ligne vend ``produit`` : nom, prix, taux et rôle suivent ; sa remise reste."""
        from apps.ventes.domain.lignes import _role_a_la_creation, poser_prix_unitaire
        ligne.produit = produit
        ligne.designation = designation or ligne.designation
        poser_prix_unitaire(ligne, None if prix is None else _decimal(prix))
        tva = getattr(produit, 'tva', None)
        if tva is not None:
            ligne.taux_tva = _decimal(tva)
        ligne.role_devis = _role_a_la_creation(
            {'produit': produit, 'designation': ligne.designation}, self.devis)

    def remplacer(self, actuelles, voulues):
        """Porte ``actuelles`` au matériel ``voulues`` (``[(LigneKit, variante|None)]``).

        Un produit déjà au devis garde sa ligne, donc son PRIX. ``variante=None`` : la ligne
        reprise garde la sienne, une ligne neuve naît commune.
        """
        restantes = list(actuelles)
        reste = []
        for kit, variante in voulues:
            memes = [li for li in restantes if _pid(li) == _pid(kit)]
            ligne = next((li for li in memes if li.variante == variante), memes[0] if memes else None)
            if ligne is None:
                reste.append((kit, variante))
                continue
            self._poser(ligne, kit, variante)
            restantes = [li for li in restantes if li is not ligne]
        for kit, variante in reste:
            if not restantes:
                self.ajouter(kit, variante or '')
                continue
            ligne = next((li for li in restantes if li.variante == variante), restantes[0])
            self._changer_produit(ligne, kit.produit, kit.designation, kit.prix_unitaire)
            self._poser(ligne, kit, variante)
            restantes = [li for li in restantes if li is not ligne]
        for ligne in restantes:
            self._retirer(ligne)

    @staticmethod
    def _poser(ligne, kit, variante):
        from apps.ventes.domain.lignes import poser_quantite
        poser_quantite(ligne, _decimal(kit.quantite))
        if variante is not None:
            ligne.variante = variante

    def _voulues(self, famille):
        """Le matériel de la taille : commun aux deux options, sinon réservé à la sienne."""
        if not self.deux:
            return [(kit, None) for kit in self.cible[self.options[0]].lignes(famille)]
        sans, avec = (self.cible[v].lignes(famille) for v in self.options)
        if _signature(sans) == _signature(avec):
            return [(kit, '') for kit in sans]
        return [(kit, 'sans') for kit in sans] + [(kit, 'avec') for kit in avec]

    def _bloquer(self, message, lignes):
        """La taille est REFUSÉE : ni prix, ni écriture (:func:`ecrire_plan`). Les copies de
        ``lignes`` ne servent plus qu'à décrire la taille demandée, leur verrou reste au devis."""
        self.plan.blocage = self.plan.blocage or message
        for ligne in lignes:
            ligne.quantite_manuelle = False

    def _ajuster(self, groupe, total):
        """Porte la somme de ``groupe`` à ``total`` par ses lignes libres, la plus grosse d'abord."""
        from apps.ventes.domain.lignes import poser_quantite
        libres = sorted((li for li in groupe if not getattr(li, 'quantite_manuelle', False)),
                        key=_qte, reverse=True)
        ecart = _decimal(total) - _somme(groupe)
        for ligne in libres:
            if ecart == 0:
                break
            nouvelle = max(Decimal(0), _qte(ligne) + ecart)
            ecart -= nouvelle - _qte(ligne)
            poser_quantite(ligne, nouvelle)
            if nouvelle == 0:
                self._retirer(ligne)
        return ecart == 0

    def porter(self, famille, cibles, parmi=None):
        """Porte chaque option à ``cibles[option]`` : la ligne commune pour qui n'a pas la
        sienne, puis les lignes propres. ``False`` si une quantité verrouillée l'interdit.
        ``parmi(ligne)`` : les seules lignes de la famille que ce compte concerne."""
        groupes = {v: list(filter(parmi, self.famille(famille, v))) if parmi else self.famille(famille, v)
                   for v in self.options}
        if not self.deux:
            v = self.options[0]
            return self._ajuster(groupes[v], cibles[v])
        ids = {v: {id(li) for li in groupes[v]} for v in self.options}
        commun = [li for li in groupes['sans'] if id(li) in ids['avec']]
        propres = {v: [li for li in groupes[v] if id(li) not in {id(c) for c in commun}]
                   for v in self.options}
        sans_la_sienne = [v for v in self.options if not propres[v] and groupes[v]]
        if commun and sans_la_sienne:
            self._ajuster(commun, max(cibles[v] for v in sans_la_sienne))
        partage = _somme(commun)
        for v in self.options:
            if propres[v]:
                self._ajuster(propres[v], max(Decimal(0), _decimal(cibles[v]) - partage))
        return all(_somme(self.famille(famille, v)) == _decimal(cibles[v]) for v in self.options)

    # ── Les étapes ──────────────────────────────────────────────────────────
    def panneaux(self):
        cibles = {v: self.nb for v in self.options}
        verrou = next((li for li in self.famille('panneau')
                       if getattr(li, 'quantite_manuelle', False)), None)
        if self.porter('panneau', cibles):
            return
        if verrou is not None:
            self._bloquer(MSG_PANNEAUX_VERROUILLES % (verrou.designation, self.nb), self.famille('panneau'))
        self.porter('panneau', cibles)

    def onduleurs(self):
        for v in self.options:
            actuels = self.famille('onduleur', v)
            repere, voulus = (c[v].lignes('onduleur') for c in (self.reference, self.cible))
            hybride = actuels and all(self.role(li) == 'onduleur_hybride' for li in actuels)
            if v == 'sans' and hybride and not self.deux:
                # « Hybride, batterie plus tard » : l'onduleur se choisit parmi les hybrides.
                repere, voulus = (
                    _Cible(kit).lignes('onduleur') if kit else [] for kit in (
                        _composition(self.contexte, n, True, None) for n in (int(self.avant[v]), self.nb)))
            if not actuels or not voulus or _signature(actuels) == _signature(voulus):
                continue
            if not self.compte_change and not all(_au_catalogue(li) for li in actuels):
                # Même compte : un onduleur sorti du catalogue reste celui que le devis vend.
                self.onduleur_garde.add(v)
                continue
            raison = next(filter(None, map(_raison_de_garder, actuels)), '')
            if raison:
                self.onduleur_garde.add(v)
                if _puissance(actuels) is None or _puissance(actuels) < (_puissance(voulus) or 0):
                    self.plan.avertissements.append(
                        MSG_ONDULEUR_GARDE % (_noms(actuels), raison, self.nb, _noms(voulus)))
                continue
            if _signature(actuels) != _signature(repere):
                puissance = _puissance(actuels)
                if puissance is None or puissance >= (_puissance(voulus) or 0):
                    self.onduleur_garde.add(v)
                    continue
            self._dire(actuels, voulus)
            self.remplacer(actuels, [
                (kit, None if any(li.variante == '' for li in actuels) or not self.deux else v)
                for kit in voulus])

    def _dire(self, actuels, voulus):
        if {_pid(li) for li in actuels} != {_pid(li) for li in voulus}:
            self.plan.avertissements.append(
                MSG_MATERIEL_ADAPTE % (self.nb, _noms(voulus), _noms(actuels)))

    def batteries(self):
        from apps.ventes.domain.catalogue import _batterie_compatible, _plage_batterie_de_l_onduleur
        if 'avec' not in self.options:
            return
        actuelles = [li for li in self.famille('batterie', 'avec') if li.produit is not None]
        if not actuelles:
            return
        voulues = self.cible['avec'].lignes('batterie')
        modules = int(self.config.get('batterie_nb_modules') or 0)
        saisie = any(_raison_de_garder(li) for li in actuelles)
        remplacer = False
        if voulues and not saisie:
            onduleur = next(iter(self.famille('onduleur', 'avec')), None)
            plage = _plage_batterie_de_l_onduleur(getattr(onduleur, 'produit', None))
            remplacer = ('avec' not in self.onduleur_garde and plage is not None
                         and not all(_batterie_compatible(li.produit, plage) for li in actuelles))
            if not modules:
                remplacer = remplacer or (
                    _signature(actuelles) == _signature(self.reference['avec'].lignes('batterie')))
        if remplacer:
            self._dire(actuelles, voulues)
            self.remplacer(actuelles, [
                (kit, None if any(li.variante == '' for li in actuelles) or not self.deux else 'avec')
                for kit in voulues])
        elif modules:
            self._porter_la_banque(actuelles, modules)
        if modules:
            self.plan.batterie_modules = modules

    def _porter_la_banque(self, actuelles, modules):
        """La plus grosse ligne batterie vend ``modules`` ; une quantité tapée refuse la taille."""
        from apps.ventes.domain.lignes import poser_quantite
        dominante = max(actuelles, key=_qte)
        if not poser_quantite(dominante, Decimal(modules)):
            self._bloquer(MSG_BATTERIE_VERROUILLEE % (dominante.designation, modules), [dominante])
            poser_quantite(dominante, Decimal(modules))

    def substitutions(self, produits):
        for role, produit in produits.items():
            for ligne in [li for li in self.lignes if self.role(li) == role]:
                raison = _raison_du_prix(ligne) or (RAISON_REMISE if _decimal(ligne.remise) else '')
                if raison and _pid(ligne) == produit.pk:
                    continue  # la ligne vend déjà ce produit : elle garde le prix convenu
                if raison:
                    self.plan.blocage = self.plan.blocage or MSG_SUBSTITUTION_NEGOCIEE % (
                        ligne.designation or 'sans nom', raison, getattr(produit, 'nom', '') or 'ce produit')
                self._changer_produit(ligne, produit, getattr(produit, 'nom', ''),
                                      getattr(produit, 'prix_vente', None))
                self.plan.substitutions[role] = ligne.designation

    def quantites_au_compte(self):
        from apps.ventes.domain.catalogue import _est_au_metre
        for famille in CLASSES_AU_COMPTE:
            if not self.famille(famille):
                continue
            if self.standard(famille):
                self.remplacer(self.famille(famille), self._voulues(famille))
            elif self.compte_change:
                # Un métrage ne se pose que sur un câble vendu au mètre, jamais sur un rouleau.
                self.porter(famille, {v: _somme(self.cible[v].lignes(famille)) or self._regle(
                                famille, self.nb, self.vue(v))
                                      for v in self.options},
                            parmi=(lambda li: _est_au_metre(li.designation or ''))
                            if famille.startswith('cable') else None)

    def kwc_et_paliers(self, nb):
        from apps.ventes.domain.catalogue import _arrondi_js
        kwc = round(nb * float(self.contexte.panel_watt) / 1000.0, 3)
        return kwc, max(1, _arrondi_js(kwc / 5))

    def _regle(self, famille, nb, lignes):
        """La quantité que la composition pose pour ``nb`` panneaux vendus avec ``lignes`` : quand le
        catalogue ne pose plus la famille (produit archivé ou sans prix), et villa par villa."""
        from apps.ventes.domain.cable_dc import _metre, _suit_les_paires, pose_du_cable
        from apps.ventes.domain.catalogue import metre_cable_dc, metre_cable_terre
        from apps.ventes.domain.composition import quantites_derivees_du_compte
        derivees = quantites_derivees_du_compte(nb)
        if famille in derivees:
            return derivees[famille]
        kwc, paliers = self.kwc_et_paliers(nb)
        if famille == 'cable_terre':
            return metre_cable_terre(paliers)
        if not _suit_les_paires(self.devis):
            return metre_cable_dc(paliers)
        return _metre([li for li in lignes if li.produit is not None], nb, kwc,
                      (pose_du_cable(self.devis) or {}).get('longueur_dc_m'))

    def reste_du_kit(self):
        """Forfaits et accessoires : la composition de la taille là où le devis la suivait,
        les classes manquantes ajoutées (sauf retirées à la main), le reste intact."""
        from apps.ventes.domain.composition import CLASSES_KIT_COMPLETABLES
        from apps.ventes.domain.lignes import classes_kit_retirees
        retirees = set(classes_kit_retirees(self.devis))
        for famille in CLASSES_KIT_COMPLETABLES:
            if famille in retirees:
                continue
            if famille not in CLASSES_AU_COMPTE and self.standard(famille) and not (
                    famille in CLASSES_HUAWEI and self.onduleur_garde):
                self.remplacer(self.famille(famille), self._voulues(famille))
                continue
            manque = [v for v in self.options if not self.famille(famille, v)
                      and self.cible[v].lignes(famille)
                      and not (famille in CLASSES_HUAWEI and v in self.onduleur_garde)]
            if not manque:
                continue
            commun = not self.deux or len(manque) == 2 and (
                _signature(self.cible['sans'].lignes(famille))
                == _signature(self.cible['avec'].lignes(famille)))
            for v in manque[:1] if commun else manque:
                for kit in self.cible[v].lignes(famille):
                    self.ajouter(kit, '' if commun else v)

    def forfaits(self):
        """Les forfaits tarifés au panneau, au barème du nouveau compte (gelé sur un envoyé)."""
        from apps.ventes.domain.envoi import baremes_forfaits_geles
        from apps.ventes.domain.lignes import _comptes_panneaux, _retarifs, poser_prix_unitaire
        geles = {}
        if getattr(self.devis, 'statut', None) not in (None, '', 'brouillon'):
            if not self.compte_change:
                return
            geles = baremes_forfaits_geles(self.devis)
        messages = []
        for ligne, attendu in list(_retarifs(
                self.lignes, _comptes_panneaux(self.lignes, self.devis), geles, messages)):
            poser_prix_unitaire(ligne, attendu)
        self.plan.avertissements.extend(messages)

    def chiffrer(self):
        """Par option : le total du devis (une villa, comme la carte) et sa composition."""
        from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
        from apps.ventes.domain.composition import CompositionLignes, LigneKit
        from apps.ventes.domain.noyau_totaux import _canonical_totaux
        for option in self.options:
            vue = self.vue(option)
            self.plan.prix[option] = _canonical_totaux(
                vue, remise_globale_pct=getattr(self.devis, 'remise_globale', 0) or 0,
                fallback_taux=self.devis.taux_tva, arrondi_pas=PAS_ARRONDI_DEVIS,
                arrondi_montee=centaine_remontee(self.devis))['ttc']
            au_catalogue = [li for li in vue if li.produit is not None]
            composition = CompositionLignes(
                LigneKit(li.produit, li.designation, li.quantite, li.prix_unitaire, li.variante or '')
                for li in au_catalogue)
            if option in self.cible:
                composition.__dict__.update(self.cible[option].composition.__dict__)
            composition.roles = [self.role(li) for li in au_catalogue]
            self.plan.compositions[option] = composition


class _AtelierVillas(_Atelier):
    """Un devis à lignes groupées : les règles de ``resynchronisation.reconcilier``, en mémoire.

    Ni onduleur ni batterie recomposés, ni kit complété (chaque villa a le sien) : seules les
    quantités qui suivent les panneaux bougent. L'écart de panneaux va à la plus grosse ligne
    libre ; structures, socles et câbles suivent les panneaux de LEUR villa.
    """

    def composer(self):
        self.panneaux_avant = self._par_villa()
        return True

    def _par_villa(self):
        """``{option: Counter({villa: panneaux})}`` ; villa 0 : les lignes communes."""
        rendu = {}
        for option in self.options:
            rendu[option] = Counter()
            for ligne in self.famille('panneau', option):
                rendu[option][_villa(ligne)] += _qte(ligne)
        return rendu

    def panneaux(self):
        from apps.ventes.domain.lignes import poser_quantite
        verrou = None
        for option in self.options:
            vue = self.famille('panneau', option)
            ecart = self.nb - _somme(vue)
            if not ecart:
                continue
            autres = [v for v in self.options if v != option]
            propres = [li for li in vue if li.variante == option] if self._varies() else vue
            if not propres and all(_somme(self.famille('panneau', v)) == _somme(vue) for v in autres):
                propres = vue
            libres = [li for li in propres if not getattr(li, 'quantite_manuelle', False)]
            if libres:
                dominante = max(libres, key=_qte)
                if _qte(dominante) + ecart > 0:  # jamais une villa à 0 panneau : refus ci-dessous
                    poser_quantite(dominante, _qte(dominante) + ecart)
            elif propres:
                verrou = verrou or propres[0]
        if any(_somme(self.famille('panneau', v)) != self.nb for v in self.options):
            self.plan.blocage = (MSG_PANNEAUX_VERROUILLES % (verrou.designation, self.nb) if verrou
                                 else MSG_VILLAS_NON_REPARTIES % self.nb)

    def _varies(self):
        """Les deux options ont-elles leur propre champ de panneaux ?"""
        return any(li.variante for li in self.famille('panneau'))

    def onduleurs(self):
        """Chaque villa garde son onduleur."""

    def batteries(self):
        modules = int(self.config.get('batterie_nb_modules') or 0)
        actuelles = [li for li in self.famille('batterie', 'avec') if li.produit is not None]
        if modules and actuelles:
            self._porter_la_banque(actuelles, modules)
            self.plan.batterie_modules = modules

    def quantites_au_compte(self):
        """La règle d'une villa seule (:meth:`_regle`, :meth:`porter`), villa par villa : seule celle
        dont le compte de panneaux a changé bouge. Une villa sans ligne à elle compte sur les lignes
        communes, sinon sur la plus grosse ligne : tous les panneaux du devis restent comptés."""
        apres = self._par_villa()
        for famille in CLASSES_AU_COMPTE:
            avant_v, apres_v, portees = {}, {}, {}
            for option in self.options:
                lignes = [li for li in self.famille(famille, option) if self._suit_le_compte(li, famille)]
                if not lignes:
                    continue
                villas = {_villa(li) for li in lignes}
                defaut = 0 if 0 in villas else _villa(max(lignes, key=_qte))
                portees[option] = {v: v if v in villas else defaut
                                   for v in {0, *(_villa(li) for li in self.vue(option))}}
                for comptes, rendu in ((self.panneaux_avant, avant_v), (apres, apres_v)):
                    rendu[option] = Counter()
                    for villa, nb in comptes[option].items():
                        rendu[option][portees[option].get(villa, defaut)] += int(nb)
            for villa in sorted({v for comptes in apres_v.values() for v in comptes}):
                if any(avant_v[o][villa] != apres_v[o][villa] for o in apres_v):
                    self.porter(
                        famille, {o: self._regle_de_la_villa(famille, o, villa, apres_v, portees)
                                  for o in self.options},
                        parmi=lambda li, famille=famille, villa=villa: (
                            self._suit_le_compte(li, famille) and _villa(li) == villa))

    def _regle_de_la_villa(self, famille, option, villa, comptes, portees):
        """La quantité des lignes de ``villa`` : ses panneaux, ses onduleurs et ceux des lignes communes."""
        nb = comptes.get(option, {}).get(villa, 0)
        return self._regle(famille, nb, [
            li for li in self.vue(option)
            if not _villa(li) or portees[option][_villa(li)] == villa]) if nb else 0

    @staticmethod
    def _suit_le_compte(ligne, famille):
        """Une ligne du catalogue ; un métrage ne se pose que sur un câble vendu au mètre."""
        from apps.ventes.domain.catalogue import _est_au_metre
        return ligne.produit is not None and (
            not famille.startswith('cable') or _est_au_metre(ligne.designation or ''))

    def reste_du_kit(self):
        """Rien : aucune composition ne dit ce qui manque à une villa."""


def _composition(contexte, nb, avec_batterie, cible_kwh):
    """``contexte.composer`` mémoïsé : trois cartes partagent la même composition repère."""
    memo = contexte.__dict__.setdefault('_compositions_plan', {})
    cle = (nb, avec_batterie, cible_kwh)
    if cle not in memo:
        memo[cle] = contexte.composer(nb, avec_batterie=avec_batterie, cible_kwh=cible_kwh)
    return memo[cle]


def _puissance(lignes):
    """La puissance totale (kW) d'onduleurs, ou ``None`` si un nom ne la dit pas."""
    from apps.ventes.domain.catalogue import _parse_kw
    total = Decimal(0)
    for ligne in lignes:
        kw = _parse_kw(ligne.designation or '')
        if not kw:
            return None
        total += _decimal(kw) * _qte(ligne)
    return total


def _planifiable(contexte):
    """Un contexte réel sur un devis dont une taille se déduit."""
    devis = getattr(contexte, 'devis', None)
    return (getattr(devis, 'pk', None) is not None and callable(getattr(contexte, 'composer', None))
            and _se_recompose(devis))


def _se_recompose(devis):
    """Un devis résidentiel composé : le seul dont une taille se déduit."""
    from apps.ventes.domain.resynchronisation import _kit_hors_composition_residentielle
    mode = (getattr(devis, 'mode_installation', '') or '').strip().lower()
    return not _kit_hors_composition_residentielle(devis, mode == 'agricole', False)


def plan_de_taille(contexte, nb_panneaux, config=None):
    """LE plan de la taille ``nb_panneaux`` (:class:`PlanTaille`), ou ``None``.

    ``None`` : ce devis ne se recompose pas (hors résidentiel, sans panneau) — l'appelant
    garde alors son comportement d'avant. Un calcul qui échoue, lui, rend un plan BLOQUÉ :
    ni la carte ni l'application ne retombent sur un autre chiffre.
    ``config`` : ``{'batterie_nb_modules', 'equipements'}`` de la taille ajustée.
    """
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues

    try:
        if not _planifiable(contexte):
            return None
        vendues = lignes_vendues(contexte.devis)
        villas = any((getattr(ligne, 'groupe_index', None) or 0) >= 1 for ligne in vendues)
        atelier = (_AtelierVillas if villas else _Atelier)(contexte, nb_panneaux, config, vendues)
        if not any(atelier.avant.values()):
            return None
        if all(atelier.avant.values()) and atelier.etapes():
            if atelier.plan.blocage:
                atelier.plan.prix.clear()
            return atelier.plan
        logger.warning('plan de taille : aucune composition pour %s panneaux', nb_panneaux)
    except Exception:  # noqa: BLE001 — la taille est refusée avec sa raison (D-ENF22-BLE001)
        logger.warning('plan de taille impossible à %s panneaux', nb_panneaux, exc_info=True)
    return PlanTaille(nb_panneaux=int(nb_panneaux), lignes=[],
                      blocage=MSG_TAILLE_INCALCULABLE % nb_panneaux)


def plan_de_la_carte(contexte, nb_panneaux, config=None):
    """Le plan qui CHIFFRE une carte, ou ``None`` : la carte d'avant (devis envoyé, accepté ou
    signé avant la mise en service — ses cartes gardent les prix que le client a reçus)."""
    from apps.ventes.domain.regles_calcul import cartes_sur_les_lignes
    if not cartes_sur_les_lignes(getattr(contexte, 'devis', None), config):
        return None
    return plan_de_taille(contexte, nb_panneaux, config)


def _d_avant(devis, config):
    """La taille est-elle « d'avant » : règle EN SERVICE, et ``devis`` garde les cartes que son client a reçues ?"""
    from apps.ventes.domain import regles_calcul
    return (not regles_calcul.cartes_sur_les_lignes(devis, config)
            and regles_calcul.instant_cartes_sur_les_lignes() is not None)


def ecrit_le_plan(devis, config):
    """« Appliquer » écrit-il le plan ? Non quand la règle n'est PAS ENCORE en service et le devis déjà parti :
    l'écriture reste celle d'avant — recalculer la taille n'y changerait rien, il n'y a donc rien à refuser."""
    from apps.ventes.domain import regles_calcul
    return (regles_calcul.cartes_sur_les_lignes(devis, config)
            or regles_calcul.instant_cartes_sur_les_lignes() is not None)


def refus_du_plan(devis, plan, config):
    """La phrase qui interdit d'écrire ce plan, ou ``None``. Une taille D'AVANT la mise en service d'abord :
    sa carte garde le prix que le client a reçu, le plan écrirait un autre total."""
    if plan is None:
        return None
    return MSG_TAILLE_D_AVANT if _d_avant(devis, config) else plan.blocage


def dire_les_tailles_d_avant(devis, bloc):
    """Le bloc du VENDEUR : ``a_recalculer`` sur chaque taille d'avant — la phrase de :func:`refus_du_plan` et la
    configuration à réenregistrer telle quelle (matériel choisi compris) pour la recalculer. Rien sur un devis
    qui ne reçoit plus de taille (accepté, signé) : il n'y a rien à recalculer."""
    from apps.ventes.domain.cable_dc import refus_du_geste_taille
    from apps.ventes.offres_tailles import lire_config_stockee
    if not bloc or not _se_recompose(devis) or refus_du_geste_taille(devis):
        return bloc
    stockees = lire_config_stockee(devis)
    for offre in bloc.get('offres') or []:
        config = (stockees.get(offre.get('cle')) or {}).get('config')
        if not offre.get('est_le_devis') and _d_avant(devis, config):
            offre['a_recalculer'] = {
                'raison': MSG_TAILLE_D_AVANT,
                'config': config or {'nb_panneaux': offre['config']['nb_panneaux']}}
    return bloc


def cartes_sans_composition(contexte, nb_panneaux, config, plan, avec_servable):
    """Les cartes d'une taille sans matériel connu : aucune, ou — calcul en échec — sa taille,
    sa raison et la banque réglée, pour que le vendeur puisse la corriger ou la régénérer."""
    from apps.ventes.utils.options import has_two_options
    cartes = {'sans': None, 'avec': None}
    if plan is None or not plan.blocage:
        return cartes
    options = ['avec'] if avec_servable else ['sans']
    if avec_servable and has_two_options(contexte.devis):
        options.insert(0, 'sans')
    for option in options:
        cartes[option] = avec_la_raison({
            'nb_panneaux': int(nb_panneaux),
            'puissance_kwc': round(nb_panneaux * contexte.panel_watt / 1000.0, 3)}, plan)
    modules, kwh = (config or {}).get('batterie_nb_modules'), contexte.module_batterie_kwh
    if avec_servable and modules and kwh:
        cartes['avec']['batterie'] = {'nb_modules': int(modules), 'module_kwh': round(float(kwh), 2)}
    return cartes


def avec_la_raison(carte, plan):
    """La carte d'un plan bloqué dit au vendeur POURQUOI elle n'a pas de prix."""
    if plan is not None and plan.blocage:
        carte['prix_indisponible'] = plan.blocage
    return carte


def sans_motif_vendeur(bloc):
    """Le bloc du client : la phrase s'adresse au vendeur, la page a déjà la sienne."""
    for offre in bloc.get('offres') or []:
        for option in ('sans', 'avec'):
            (offre.get(option) or {}).pop('prix_indisponible', None)
    return bloc


def compositions_de_la_carte(contexte, nb_panneaux, config, plan, avec_servable):
    """``(sans, avec)`` : celles du plan, à défaut le kit neuf des cartes déjà reçues."""
    if plan is not None:
        return plan.compositions.get('sans'), plan.compositions.get('avec') if avec_servable else None
    modules, kwh = (config or {}).get('batterie_nb_modules'), contexte.module_batterie_kwh
    cible = float(modules) * float(kwh) if modules and kwh else None
    return (contexte.composer(nb_panneaux, avec_batterie=False),
            contexte.composer(nb_panneaux, avec_batterie=True, cible_kwh=cible) if avec_servable else None)


# ── L'écriture du plan ───────────────────────────────────────────────────────
_CHAMPS_PORTES = ('produit_id', 'designation', 'quantite', 'prix_unitaire', 'taux_tva',
                  'role_devis', 'variante')


def _refuser_ce_que_le_devis_interdit(plan, en_base, vendues):
    """La dernière barrière : un plan bloqué, ou qui change une valeur VERROUILLÉE EN BASE (quantité
    ou prix tapés, lus au moment d'écrire), n'écrit rien."""
    from apps.ventes.offres_tailles import ApplicationImpossible
    if plan.blocage:
        raise ApplicationImpossible(plan.blocage)
    voulues = {ligne.pk: ligne for ligne in plan.lignes}
    for pk, actuelle in en_base.items():
        voulue = voulues.get(pk)
        if voulue is None:
            touche = actuelle.quantite_manuelle and pk in vendues
        else:
            touche = (actuelle.quantite_manuelle and voulue.quantite != actuelle.quantite
                      or actuelle.prix_manuel and voulue.prix_unitaire != actuelle.prix_unitaire)
        if touche:
            raise ApplicationImpossible(MSG_LIGNE_VERROUILLEE % (actuelle.designation or 'sans nom'))


def ecrire_plan(devis, plan, pks_avant):
    """Porte les lignes du devis à celles du plan. Rend ``(modifiées, ajoutées)``.

    Idempotent : rejoué après la resynchronisation (qui suit le calepinage, l'étude et les
    gardes), il remet les lignes au plan que la carte a chiffré. ``pks_avant`` : les lignes
    d'avant le geste ; une ligne optionnelle ou une note, hors du plan, n'est jamais touchée.
    ``ApplicationImpossible`` avant toute écriture si le devis l'interdit.
    """
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.domain.lignes import CHAMPS_LIGNE, creer_ligne
    from apps.ventes.domain.resynchronisation import _ordre_suivant
    from apps.ventes.models import LigneDevis

    en_base = {ligne.pk: ligne for ligne in LigneDevis.objects.filter(devis=devis)}
    gardees = {ligne.pk for ligne in plan.lignes}
    vendues = {ligne.pk for ligne in lignes_vendues(devis)}
    _refuser_ce_que_le_devis_interdit(plan, en_base, vendues)
    for pk, ligne in en_base.items():
        if pk not in gardees and (pk in vendues or pk not in pks_avant):
            ligne.delete()
    modifiees = ajoutees = 0
    for ligne in plan.lignes:
        actuelle = en_base.get(ligne.pk)
        if actuelle is None:
            champs = {champ: getattr(ligne, champ) for champ in CHAMPS_LIGNE
                      if champ not in ('produit_id', 'lot_id')}
            champs['ordre'] = _ordre_suivant(devis)
            ligne.pk = creer_ligne(devis, **champs).pk
            ajoutees += 1
        elif any(getattr(actuelle, champ) != getattr(ligne, champ) for champ in _CHAMPS_PORTES):
            ligne.save(update_fields=[champ.replace('_id', '') for champ in _CHAMPS_PORTES])
            modifiees += 1
    devis.refresh_from_db()
    return modifiees, ajoutees
