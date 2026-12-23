"""ACAL1951-ACAL1956 — le calepinage d'un devis LIT la conception que ce devis a
retenue (demande du fondateur : « one engine, the CRM one »).

La conception vient d'UN sélecteur de ventes (``apps.ventes.selectors_calepinage.
conception_retenue_du_devis``, ACAL1950, contrat
``contract_samples/calepinage_conception_retenue.json``) : option retenue, module
et quantité, onduleurs, chaînes, production annuelle. Ce module n'en recalcule
rien et n'écrit rien sur le devis ; il ne range qu'une seule chose, dans le
``resultat`` du calepinage (écrivain unique ``services.resultat.
modifier_resultat``) : l'option que le dernier enregistrement du dessin visait.
"""
from __future__ import annotations

from . import pret_a_envoyer as _pret_a_envoyer  # H5 — une_fois_par_lecture

#: ACAL1951 — clé de ``Calepinage.resultat`` : ``{devis, option}`` que le dernier
#: enregistrement du dessin visait (absente sans devis lié).
CLE_OPTION_DESSINEE = 'option_dessinee'


#: Mémoire de la conception lue, posée sur l'INSTANCE du calepinage (une requête) :
#: ``(devis_id, conception)`` — un re-lien change ``devis_id``, donc relit.
_MEMOIRE = '_acal1950_conception_retenue'


def devis_precharge(calepinage):
    """Le devis lié qu'une LISTE a déjà chargé avec ses lignes (``select_related('devis')`` +
    ``prefetch_related('devis__lignes__produit')``), borné à la société du calepinage, ou ``None`` :
    l'appelant fait alors sa lecture habituelle. Aucune requête."""
    devis = getattr(getattr(calepinage, '_state', None), 'fields_cache', {}).get('devis')
    if (devis is None or devis.pk != calepinage.devis_id or devis.company_id != calepinage.company_id
            or 'lignes' not in getattr(devis, '_prefetched_objects_cache', {})):
        return None
    return devis


@_pret_a_envoyer.une_fois_par_lecture('conception_retenue')
def conception_du_devis_lie(calepinage, devis=None):
    """ACAL1950 — la conception retenue du devis lié (``devis`` déjà lu par
    l'appelant, sinon lu ici, borné à la société), ou ``None`` sans devis lié.
    Lue UNE fois par instance (budget de requêtes des écrans)."""
    from .equipements import conception_retenue, conception_retenue_par_id, conception_retenue_prechargee

    if devis is not None:
        return conception_retenue(devis)
    devis_id = getattr(calepinage, 'devis_id', None)
    memoire = getattr(calepinage, _MEMOIRE, None)
    if memoire is not None and memoire[0] == devis_id:
        return memoire[1]
    charge = devis_precharge(calepinage) if devis_id else None
    if charge is not None:
        valeur = conception_retenue_prechargee(charge)
    else:
        valeur = (conception_retenue_par_id(devis_id, getattr(calepinage, 'company', None))
                  if devis_id else None)
    try:
        setattr(calepinage, _MEMOIRE, (devis_id, valeur))
    except AttributeError:  # double de test sans attributs libres : relu à chaque appel
        pass
    return valeur


#: Coût des requêtes (lot 4) — vrai pendant une LISTE (file « à traiter ») : la conception est
#: lue telle que rangée, sans rien du moteur (péremption, relance), et le devis reçu comparé
#: est le seul devis lié (aucun repli sur le lead) — la liste n'en lit que ses signaux.
_EN_LISTE = __import__('contextvars').ContextVar('calepinage_lecture_de_liste', default=False)
#: Lot 69 (liste sans aperçu) — vrai pendant le JUGEMENT « simulation à jour » d'une ligne de la liste des
#: calepinages (``lecture_liste._simulation_a_jour``) : la conception est lue sans relance en file, sans
#: péremption recalculée ni payback (le jugement ne lit que ``etat``, ``valeurs``, ``option_retenue``) ; le
#: devis reçu reste celui de la lecture entière (contrairement à :data:`_EN_LISTE`) : verdict inchangé.
_JUGEMENT_DE_LISTE = __import__('contextvars').ContextVar('calepinage_jugement_de_liste', default=False)


def _bloc_vrai(variable):
    import contextlib

    @contextlib.contextmanager
    def _bloc():
        jeton = variable.set(True)
        try:
            yield
        finally:
            variable.reset(jeton)
    return _bloc()


def lecture_de_liste():
    """Le bloc ``with`` d'une LISTE de calepinages (voir :data:`_EN_LISTE`)."""
    return _bloc_vrai(_EN_LISTE)


def jugement_de_liste():
    """Le bloc ``with`` du jugement « simulation à jour » d'une ligne de liste (:data:`_JUGEMENT_DE_LISTE`)."""
    return _bloc_vrai(_JUGEMENT_DE_LISTE)


def en_jugement_de_liste():
    """Vrai sous :func:`jugement_de_liste` (la liste des calepinages, jamais la fiche ni l'atelier)."""
    return _JUGEMENT_DE_LISTE.get()


#: ACAL2012 — mémoire de la conception COURANTE lue, posée sur l'instance (une requête).
_MEMOIRE_CONCEPTION = '_acal2012_conception_courante'
#: ACAL2012 — le refus NOMMÉ d'un porteur sans version rangée : jamais une taille inventée.
CODE_CONCEPTION_ABSENTE = 'conception_absente'
REFUS_CONCEPTION_ABSENTE = ("Conception du lead pas encore calculée par le moteur : elle se calcule dès qu'une "
                            "entrée de la fiche (facture, ville, taille souhaitée…) est enregistrée.")
#: Relecture E5 B1 — aucune version rangée, son premier calcul est en file : l'atelier attend et relit.
CODE_CONCEPTION_EN_COURS = 'conception_en_cours'
#: Lot 22 (R51) — aucun délai chiffré : la conception peut prendre des minutes derrière la file.
REFUS_CONCEPTION_EN_COURS = "Calcul de la conception du lead en cours."
#: Refus gardé tel quel (ACAL194) : le champ d'un lead agricole découle de sa pompe, pas d'une facture.
REFUS_AGRICOLE = "Lead agricole : le pompage se chiffre depuis l'écran devis agricole."


def conception_du_calepinage(calepinage):
    """ACAL2012 (D-ACAL-97) — LA conception COURANTE qui sert le calepinage : celle
    de son lead, sinon celle du calepinage lui-même (porteur sans lead, Q3), lue par
    la porte de lecture de ventes (``apps.ventes.services.conception_ou_calcul`` →
    ``conception_courante``, contrat ``conception_lead.json``) ; ``None`` sans version
    rangée (son premier calcul est alors mis en file : ``calcul_en_cours``) ou pour un
    dossier d'appel d'offres (hors moteur). Lue UNE fois par instance ; rien n'est écrit."""
    return _lire_conception(calepinage)[0]


def conception_pour_un_dessin(calepinage):
    """P94-02 — la même conception, telle que rangée, pour un dessin ou un bordereau : ce que cette instance a déjà
    lu en entier n'est pas relu ; sinon une lecture de LISTE (ni relance en file, ni péremption)."""
    memoire = getattr(calepinage, _MEMOIRE_CONCEPTION, None)
    entiere = (getattr(calepinage, 'lead_id', None), getattr(calepinage, 'pk', None), False, False)
    if isinstance(memoire, tuple) and memoire[0] == entiere:
        return memoire[1][0]
    with lecture_de_liste():
        return conception_du_calepinage(calepinage)


def refus_de_la_conception(calepinage):
    """Lot 42 (R42-1) — ``conception_refusee`` de ``GET resultat/`` : ``{champ, motif[, nature]}`` quand la
    conception COURANTE du porteur est refusée par le moteur, ``None`` sinon. État PERSISTANT, lu
    sur la version rangée (celle que :func:`conception_du_calepinage` a déjà lue : aucune requête de
    plus) — même forme et même phrase que le job « Simuler » (``tasks._publier_succes``)."""
    from ..tasks import conception_refusee_servie

    conception = conception_du_calepinage(calepinage) or {}
    refus = conception.get('refus') if conception.get('etat') == 'refus' else None
    if not isinstance(refus, dict) or not refus.get('message'):
        return None
    # F28-4 — sans lead, le refus de lieu est le fonctionnement normal : une information, jamais une alerte.
    return conception_refusee_servie(refus, refus['message'], sans_lead=not calepinage.lead_id)


def _calcul_en_cours(calepinage):
    """Relecture E5 B1 — vrai quand le lead n'a encore aucune conception rangée et que
    son premier calcul vient d'être mis en file (ou l'était déjà) : l'atelier attend."""
    return _lire_conception(calepinage)[1]


def _lire_conception(calepinage):
    from django.db.models import Model

    from .equipements import conception_ou_calcul  # la porte de ventes, par un importateur existant

    company = getattr(calepinage, 'company', None)
    # Une société qui n'est pas une ligne enregistrée (double de calcul pur) ne se lit pas en base.
    if not isinstance(company, Model) or not company.pk or getattr(calepinage, 'appel_offre_id', None):
        return None, False
    lead_id, en_liste, jugement = getattr(calepinage, 'lead_id', None), _EN_LISTE.get(), _JUGEMENT_DE_LISTE.get()
    cle = (lead_id, getattr(calepinage, 'pk', None), en_liste, jugement)
    memoire = getattr(calepinage, _MEMOIRE_CONCEPTION, None)
    if memoire is not None and memoire[0] == cle:
        return memoire[1]
    from .produits_de_page import SANS_VERSION, conception_de_la_page  # lot 69 : une requête par page

    lue = None if en_liste or not lead_id else conception_de_la_page(company, lead_id, sans_moteur=jugement)
    sans_moteur = en_liste or jugement  # jugement de liste : jamais de relance en file (une lecture reste une lecture)
    valeur = ((None, False) if lue is SANS_VERSION
              else (lue, False) if lue is not None
              else conception_ou_calcul(company, lead_id, en_liste=sans_moteur) if lead_id
              else conception_ou_calcul(company, calepinage_id=cle[1], en_liste=sans_moteur) if cle[1]
              else (None, False))
    try:
        setattr(calepinage, _MEMOIRE_CONCEPTION, (cle, valeur))
    except AttributeError:  # double de test sans attributs libres : relu à chaque appel
        pass
    return valeur


def _source_de_la_taille(calepinage):
    """``'lead'`` quand la taille souhaitée du lead fait la taille (souveraine), sinon ``'factures'`` ;
    relecture E5 m2 — ``'conception'`` pour un calepinage SANS lead (sa propre conception, aucune facture)."""
    from apps.crm.selectors import get_company_lead

    if not getattr(calepinage, 'lead_id', None):
        return 'conception'
    lead = get_company_lead(calepinage.company, calepinage.lead_id, avec_corbeille=True)
    try:
        return 'lead' if float(getattr(lead, 'taille_souhaitee_kwc', None) or 0) > 0 else 'factures'
    except (TypeError, ValueError):
        return 'factures'


#: Lot 43 — l'étape de l'atelier où l'on change le matériel (étape Électrique) : la destination d'un refus de matériel.
DESTINATION_MATERIEL_ELECTRIQUE = 'materiel_electrique'
#: Champs de refus de la conception qui nomment le panneau ou l'onduleur (``ventes/conception/societe.py``).
CHAMPS_REFUS_MATERIEL = frozenset({'panneau_produit_id', 'module_produit', 'onduleur_produit_id', 'onduleur_produit'})


def _refus(message, code, source='factures', destination=None):
    return {'panneaux': None, 'kwc': None, 'panel_watt': None, 'source': source, 'refus': message,
            'motif_code': code, 'destination': destination, 'option': None, 'version': None, 'raison': None}


def attend_son_premier_calcul(calepinage):
    """Relecture E5 B1 — l'atelier ATTEND (« calcul en cours ») : le premier calcul de la conception est
    en file ET le lead a de quoi être dimensionné. Un lead sans facture ni taille n'attend rien : aucun
    calcul ne lui donnera de taille, le refus nomme ce qu'il faut saisir (question de taille, ACAL922)."""
    from .devis import lead_sans_facture_ni_taille

    return _calcul_en_cours(calepinage) and not lead_sans_facture_ni_taille(calepinage)


#: Mémoire du watt lu sur la fiche du module de la conception : ``(produit_id, watt)``, sur l'INSTANCE (une requête).
_MEMOIRE_WATT = '_lot22_watt_du_module_de_la_conception'


def option_retenue(conception):
    """Lot 69 — LA lecture de l'option retenue d'une conception (ou d'une version rangée, même forme) :
    ``(option, valeurs de cette option)``, ``(None, {})`` sans conception. Les autres lectures l'appellent
    (taille des factures, cible, bloc ``conception``, batterie du schéma unifilaire)."""
    option = (conception or {}).get('option_retenue')
    return option, ((conception or {}).get('valeurs') or {}).get(option) or {}


def _watt_du_module_de_la_conception(calepinage, valeurs):
    """Lot 22 (R51 D1) — la puissance RÉELLE du module de la conception : la fiche technique de son produit
    (``module_produit``, lue par le sélecteur du stock, borné à la société), sinon le watt écrit dans la désignation de
    sa ligne module (``module``, la regex unique ``core.product_roles.WATT_RE``) ; ``None`` quand ni l'un ni l'autre
    ne le dit. JAMAIS kWc ÷ panneaux : le kWc est rangé ARRONDI (3 × 715 W = 2,145 → 2,15 → « 717 W »), donc ce
    quotient invente un module qui n'existe pas. Même ordre que le moteur (fiche, puis désignation)."""
    from core.product_roles import WATT_RE

    produit_id = (valeurs.get('module_produit') or {}).get('valeur')
    company = getattr(calepinage, 'company', None)
    if isinstance(produit_id, int) and not isinstance(produit_id, bool) and getattr(company, 'pk', None):
        memoire = getattr(calepinage, _MEMOIRE_WATT, None)  # une lecture du produit par instance (budget de requêtes)
        if memoire is not None and memoire[0] == produit_id:
            watt = memoire[1]
        else:
            from apps.stock.selectors import dimensions_de_pose, get_produit_scoped

            produit = get_produit_scoped(company, produit_id)
            watt = (dimensions_de_pose(produit) if produit is not None else {}).get('puissance_wc')
            try:
                setattr(calepinage, _MEMOIRE_WATT, (produit_id, watt))
            except AttributeError:  # double de test sans attributs libres : relu à chaque appel
                pass
        if watt is not None and float(watt) > 0:
            return int(watt) if float(watt).is_integer() else float(watt)
    designation = (valeurs.get('module') or {}).get('valeur')
    trouve = WATT_RE.search(designation) if isinstance(designation, str) else None
    return int(trouve.group(1)) if trouve else None


def _pose_imposee(conception, valeurs):
    """Vrai quand le compte de l'option retenue est celui d'une pose enregistrée : ajustée à la main (source
    ``impose``) ou complète (source ``pose``, décision du 18/12/2026), avec ``entrees_utilisees.pose``."""
    return ((valeurs.get('nb_panneaux') or {}).get('source') in ('impose', 'pose')
            and bool((conception.get('entrees_utilisees') or {}).get('pose')))


#: Lot 22 (reprise ACAL1900) — pose imposée, lead sans facture ni taille souhaitée : la conception suit la pose
#: (D-ACAL-97), mais aucune facture ne dit la taille. Le motif est ``facture_absente`` (question de taille, ACAL922).
REFUS_POSE_SANS_FACTURE = ("Aucune facture d'électricité sur la fiche du lead : les panneaux posés ne disent pas "
                           "la taille dont il a besoin. Renseignez la facture d'électricité d'hiver (ou la taille "
                           "souhaitée en kWc) sur la fiche du lead.")
#: Pose imposée, le lead a une facture, mais la conception rangée ne dit pas la taille des factures.
CODE_FACTURES_NON_DIMENSIONNEES = 'factures_non_dimensionnees'
REFUS_FACTURES_NON_DIMENSIONNEES = ("La conception du lead suit les panneaux posés et ne dit pas la taille que ses "
                                    "factures demandent : aucune cible n'est tirée des factures.")


def taille_des_factures(calepinage, conception, watt=None):
    """ACAL1900 (rejeu R75) — ``(panneaux, kwc)`` de l'option retenue que l'atelier sert comme CIBLE : la taille
    des factures, jamais la pose. Une pose enregistrée à la main relance la conception (D-ACAL-97, voulu) qui
    IMPOSE alors son compte (``valeurs[option].nb_panneaux`` de source ``impose`` et ``entrees_utilisees.pose``,
    ``ventes/conception/valeurs.py::dire_l_impose``) : servir ce compte comme « Factures du lead » faisait de la
    pose sa propre cible (16 posés ⇒ « Recommandé 16 », l'écart à la cible disparu). La taille des factures reste
    alors celle que le moteur a dimensionnée depuis les consommations, rangée dans la même conception
    (``blocs.dimensionnement.recommandation``, ``recommandation_avec`` pour l'option avec batterie), comptée dans
    le module de la conception (``watt``) par LA règle du moteur (``panneaux_pour_la_meme_puissance``). Hors de ce
    cas (pas de pose imposée, taille souhaitée du lead souveraine, porteur sans lead), la valeur de la
    conception telle quelle. Aucune lecture de plus hors d'une pose imposée.

    Lot 22 (reprise ACAL1900) — pose imposée, la taille vient des factures, mais AUCUN dimensionnement rangé (lead
    sans facture : ``etudes_lignes.dimensionnement_des_lignes`` ne range rien faute de consommation) : ``(None,
    None)``, jamais la pose servie comme « taille des factures » (``cible_de_la_conception`` dit alors pourquoi).

    Lot 59 (lane n) — d'abord la taille que les factures disaient AVANT la pose, mêmes entrées
    (:func:`_taille_avant_la_pose`) : le dimensionnement rangé dans la conception posée est refait sur la production
    de la pose et l'option qu'elle fait retenir, il ne sert que sans version d'avant la pose à mêmes entrées."""
    option, valeurs = option_retenue(conception)
    panneaux = (valeurs.get('nb_panneaux') or {}).get('valeur')
    kwc = (valeurs.get('puissance_kwc') or {}).get('valeur')
    if not _pose_imposee(conception, valeurs) or _source_de_la_taille(calepinage) != 'factures':
        return panneaux, kwc
    avant = _taille_avant_la_pose(calepinage, conception)
    if avant is not None:
        return avant[:2] if not watt else taille_de_la_cible_au_module(avant[1], watt, panneaux=avant[0],
                                                                       watt_cible=avant[2])
    bloc = (conception.get('blocs') or {}).get('dimensionnement') or {}
    # L'option avec batterie sans optimum propre garde la taille de base (``decider_taille_residentielle``).
    ligne = (option == 'avec' and bloc.get('recommandation_avec')) or bloc.get('recommandation')
    try:
        kwc_factures = round(float(ligne['kwc']), 2)
        panneaux_factures = int(ligne['panneaux'])
    except (KeyError, TypeError, ValueError):
        return None, None
    if kwc_factures <= 0 or panneaux_factures <= 0:
        return None, None
    if not watt:
        return panneaux_factures, kwc_factures
    return taille_de_la_cible_au_module(kwc_factures, watt)


#: Lot 60 (rejeu 26) — les entrées que le CALEPINAGE écrit avec la pose : son compte et le matériel qu'il porte.
ENTREES_DE_LA_POSE = ('pose', 'module_designe', 'onduleur_designe')


def _entrees_hors_pose(entrees):
    """Les entrées du lead (facture, ville, réglages…) : ni la pose, ni le matériel inscrit par le calepinage."""
    return {cle: valeur for cle, valeur in (entrees or {}).items()
            if cle not in ENTREES_DE_LA_POSE or (cle != 'pose' and (valeur or {}).get('source') != 'calepinage')}


def _taille_avant_la_pose(calepinage, conception):
    """Lot 59 (lane n) — ``(panneaux, kwc, watt)`` que les factures recommandaient AVANT que la pose ne soit imposée :
    l'option retenue de la dernière version complète du même porteur qui ne suit aucune pose, à la condition que ses
    entrées (facture, ville, occupation, réglages) soient celles de la version courante, la pose et le matériel que
    le calepinage inscrit avec elle mis à part (enregistrer 6 panneaux de 710 W ajoute « module désigné 710 W » :
    la facture n'a pas changé). ``None`` sinon (aucune version d'avant la pose, ou une entrée a changé depuis : la
    facture relue
    n'est plus la même, le dimensionnement rangé reprend la main).

    Pourquoi : la conception qui suit la pose redimensionne les factures sur la production de LA pose (ombre de la
    cheminée comprise) et pour l'option que la pose fait retenir. Lue comme cible, elle faisait de la pose une entrée
    de sa propre cible : « Couvrir la facture » recommandait 6, l'utilisateur en posait 6, la réouverture disait 3,
    même facture, même toit, même module. Avant le clic aucune pose n'existe, son ombre ne peut pas compter : elle ne
    compte donc jamais dans la cible (« un seul chiffre ») ; elle compte dans ce que la pose produit et couvre
    (Résultats). Lecture seule, une requête, seulement quand une pose est imposée."""
    from .equipements import versions_completes_anciennes  # la porte de ventes, par un importateur existant

    courantes = _entrees_hors_pose(conception.get('entrees_utilisees'))
    if not courantes or not (conception.get('lead') or conception.get('calepinage')):
        return None
    for version in versions_completes_anciennes(calepinage.company, conception.get('lead'),
                                                calepinage_id=conception.get('calepinage'),
                                                sauf_version=conception.get('version')):
        entrees = version['entrees_utilisees'] or {}
        if entrees.get('pose'):
            continue  # une autre pose enregistrée : sa conception suit la pose, comme la courante
        if _entrees_hors_pose(entrees) != courantes:
            return None
        _option, valeurs = option_retenue(version)
        try:
            panneaux = int((valeurs.get('nb_panneaux') or {})['valeur'])
            kwc = round(float((valeurs.get('puissance_kwc') or {})['valeur']), 2)
        except (KeyError, TypeError, ValueError):
            return None
        if panneaux <= 0 or kwc <= 0:
            return None
        return panneaux, kwc, _watt_du_module_de_la_conception(calepinage, valeurs)
    return None


#: Deux puissances unitaires à moins d'un demi-watt l'une de l'autre sont le même module (un watt lu est entier,
#: ``devis.TOLERANCE_WATT_LU``) — la même borne que l'atelier (``atelier/cibleAuModule.js``).
DEMI_WATT = 0.5


def taille_de_la_cible_au_module(kwc, watt, *, panneaux=None, watt_cible=None):
    """Lot 51 (rejeu 20) — LA cible comptée dans le module de ``watt`` : ``(panneaux, kwc)``. UNE fonction lue par
    la carte « Couvrir la facture » (``modules_stock._tailles_selon_watt`` → ``panneaux_selon_watt`` servi, que
    ``cibleAuModule.js`` affiche) ET par la porte de génération (``devis._question_pose_sur_cible``) : l'écran
    disait 6 panneaux dans le module posé quand la porte comparait aux 4 du module de la conception.

    Même module (ou une puissance inconnue d'un côté) et ``panneaux`` connu : la cible telle quelle. Sinon la même
    puissance crête comptée dans ce module par LA règle du moteur (``panneaux_pour_la_meme_puissance``, D-ACAL-110 :
    au panneau le plus proche), et le kWc de CE compte dans CE module (deux décimales). ``(None, None)`` quand rien
    ne se compte."""
    meme = not watt or not watt_cible or abs(float(watt) - float(watt_cible)) < DEMI_WATT
    if panneaux is not None and meme:
        return int(panneaux), kwc
    from .equipements import panneaux_pour_la_meme_puissance

    nombre = panneaux_pour_la_meme_puissance(kwc, watt)
    if nombre is None:
        return None, None
    return nombre, round(nombre * float(watt) / 1000, 2)


def cible_de_la_conception(calepinage):
    """ACAL2012 — la cible de l'atelier : la taille de la conception COURANTE (option que
    le moteur retient), avec ou sans devis — un devis lié, même envoyé, n'est plus la
    source (son écart est servi à part, ACAL2015). ``{panneaux, kwc, panel_watt, source,
    refus, motif_code, option, version, raison}`` (lane E9 : version et raison de la
    conception, ``None`` sans conception complète) ; un refus du moteur (ou aucune version rangée) est
    rendu NOMMÉ, panneaux nuls ; ``None`` pour un dossier d'appel d'offres, ou un
    calepinage sans lead dont aucune conception n'est rangée (rien ne le dimensionne,
    comme avant). ``motif_code`` vaut ``facture_absente`` quand le refus nomme la
    facture d'hiver (question de taille de la génération, ACAL922). ``destination`` vaut
    ``materiel_electrique`` quand le refus nomme le panneau ou l'onduleur, ``None`` sinon."""
    from .equipements import motif_facture_absente

    if getattr(calepinage, 'appel_offre_id', None) or getattr(calepinage, 'company', None) is None:
        return None
    conception = conception_du_calepinage(calepinage)
    if conception is None:
        if not getattr(calepinage, 'lead_id', None):
            return None
        if attend_son_premier_calcul(calepinage):  # relecture E5 B1 : jamais 0 panneau, l'atelier attend
            return _refus(REFUS_CONCEPTION_EN_COURS, CODE_CONCEPTION_EN_COURS)
        return _refus(REFUS_CONCEPTION_ABSENTE, CODE_CONCEPTION_ABSENTE)
    if conception.get('marche') == 'agricole':
        return _refus(REFUS_AGRICOLE, None, 'lead')
    if conception.get('etat') != 'complet':
        refus = conception.get('refus') or {}
        code = motif_facture_absente() if refus.get('champ') == 'facture_hiver' else refus.get('code')
        destination = DESTINATION_MATERIEL_ELECTRIQUE if refus.get('champ') in CHAMPS_REFUS_MATERIEL else None
        servi = _refus(refus.get('message') or '', code, destination=destination)
        if refus.get('refus_code'):  # Lot 69 (parcours-suite) — le code servi du refus (ex. prix_a_renseigner)
            servi['refus_code'] = refus['refus_code']
        if refus.get('objet'):  # Lot 73 (P87-4) — où cela se corrige, en mots (``selectors_conception``)
            servi['refus_champ'], servi['refus_objet'] = refus.get('champ'), refus['objet']
        return servi
    option, valeurs = option_retenue(conception)
    watt = _watt_du_module_de_la_conception(calepinage, valeurs)
    panneaux, kwc = taille_des_factures(calepinage, conception, watt)
    # Lane E9 — la version et la raison (mots de l'utilisateur) de CETTE conception : l'atelier dit pourquoi
    # ses chiffres ont changé depuis son ouverture, jamais en silence (aucune lecture de plus : même conception).
    conception_lue = {'option': option, 'version': conception.get('version'),
                      'raison': (conception.get('declencheur') or {}).get('raison') or None}
    if panneaux is None and _pose_imposee(conception, valeurs):
        # Lot 22 (reprise ACAL1900) — aucune taille des factures : ni la pose, ni l'étiquette « factures »
        # (``source`` nulle). L'option, la version et la raison restent celles de la conception (complète).
        from .devis import lead_sans_facture_ni_taille

        refus = (_refus(REFUS_POSE_SANS_FACTURE, motif_facture_absente(), None)
                 if lead_sans_facture_ni_taille(calepinage)
                 else _refus(REFUS_FACTURES_NON_DIMENSIONNEES, CODE_FACTURES_NON_DIMENSIONNEES, None))
        return dict(refus, **conception_lue)
    return {'panneaux': panneaux, 'kwc': kwc, 'panel_watt': watt, 'source': _source_de_la_taille(calepinage),
            'refus': None, 'motif_code': None, 'destination': None, **conception_lue}


def memoriser_option_dessinee(calepinage):
    """ACAL1951 — range ``{devis, option}`` visés par l'enregistrement du dessin
    dans ``resultat`` : ACAL2025, l'option est celle de la conception COURANTE
    (cible de l'atelier), jamais celle des lignes du devis ; retirée sans option
    (aucune conception complète). N'écrit rien quand la valeur rangée est déjà
    la bonne. Rend la valeur rangée."""
    from .resultat import modifier_resultat

    option = (cible_de_la_conception(calepinage) or {}).get('option')
    valeur = ({'devis': getattr(calepinage, 'devis_id', None), 'option': option}
              if option else None)
    if (getattr(calepinage, 'resultat', None) or {}).get(CLE_OPTION_DESSINEE) == valeur:
        return valeur

    def _poser(resultat):
        if valeur is None:
            resultat.pop(CLE_OPTION_DESSINEE, None)
        else:
            resultat[CLE_OPTION_DESSINEE] = valeur

    modifier_resultat(calepinage, _poser)
    return valeur


def _onduleur_retenu(conception):
    """ACAL1952 — la première ligne onduleur de l'option retenue, ou ``None``."""
    onduleurs = (conception or {}).get('onduleurs') or []
    return onduleurs[0] if onduleurs and onduleurs[0].get('produit') else None


def _longueur_du_devis(conception):
    return ((conception or {}).get('chaines') or {}).get('longueur') or None


def _phrase_du_devis_envoye(calepinage, conception, onduleur, resolu):
    """Lot 69 — la phrase interne d'un devis ENVOYÉ dont l'onduleur n'est pas celui que la simulation a câblé, ou
    ``None``. L'arbitrage (``arbitrage_devis``) ne se pose que sur un brouillon : ici rien n'est à choisir, le devis
    reçu ne change pas, seule une version 2 l'aligne. Muette sans simulation rangée, ou quand l'onduleur servi
    n'est plus celui qu'elle a câblé."""
    from .devis_apercu import CLE_ONDULEUR_RETENU

    if conception.get('statut') != 'envoye' or not onduleur:
        return None
    resultat = getattr(calepinage, 'resultat', None)
    en_tete = resultat.get('simulation') if isinstance(resultat, dict) else None
    range_ = en_tete.get(CLE_ONDULEUR_RETENU) if isinstance(en_tete, dict) else None
    cable = range_.get('produit') if isinstance(range_, dict) else None
    servi = ((resolu or {}).get('produits') or {}).get('onduleur')
    nom = ((resolu or {}).get('designations') or {}).get('onduleur')
    if not cable or not nom or str(cable) != str(servi) or str(cable) == str(onduleur['produit']):
        return None
    return (f'Le devis envoyé porte {onduleur["designation"]} ; ce calepinage est câblé sur {nom}. '
            'Révisez le devis en version 2 pour les aligner.')


def bloc_devis_retenu(calepinage, stockee, resolu):
    """ACAL1952 — le bloc ``devis_retenu`` de ``GET entree-electrique/`` : le
    matériel électrique que le devis lié a retenu (provenance « devis ») et les
    ÉCARTS d'une saisie contraire — des informations, jamais un refus : la
    saisie reste permise. ``None`` sans devis lié."""
    conception = conception_du_devis_lie(calepinage)
    if not conception:
        return None
    onduleur = _onduleur_retenu(conception)
    longueur = _longueur_du_devis(conception)
    saisie = stockee or {}
    reference = conception['reference']
    ecarts = []
    saisi = saisie.get('onduleur_produit')
    envoye = _phrase_du_devis_envoye(calepinage, conception, onduleur, resolu)
    if envoye:
        ecarts.append(envoye)
    elif onduleur and saisi not in (None, '') and str(saisi) != str(onduleur['produit']):
        designe = ((resolu or {}).get('designations') or {}).get('onduleur') or 'un autre onduleur'
        from .variantes import onduleur_designe_a_la_main  # revue du 26/11 : un onduleur repris n'est pas « désigné »
        mot = 'désigné' if onduleur_designe_a_la_main(calepinage) else 'repris de l’original'
        ecarts.append(f'Onduleur : « {designe} » {mot}, « {onduleur["designation"]} » au devis {reference}.')
    for cle, devis_valeur, unite in (('nombre_onduleurs', (onduleur or {}).get('quantite'), 'onduleur(s)'),
                                     ('longueur_chaine_forcee', longueur, 'modules par chaîne')):
        valeur = saisie.get(cle)
        if valeur not in (None, '') and devis_valeur and str(valeur) != str(devis_valeur):
            ecarts.append(f'{valeur} {unite} saisi(s), {devis_valeur} au devis {reference}.')
    return {'devis': conception['devis'], 'reference': reference, 'statut': conception['statut'],
            'option': conception['option'], 'provenance': 'devis',
            'onduleur': ({'produit_id': onduleur['produit'], 'designation': onduleur['designation']}
                         if onduleur else None),
            'nombre_onduleurs': (onduleur or {}).get('quantite') or None,
            'longueur_chaine': longueur, 'ecarts': ecarts}


def bloc_conception(calepinage):
    """ACAL2015 (D-ACAL-96) — ``conception`` de ``GET resultat/`` : LE chiffre de production
    de la conception courante (option du moteur) que l'étape Résultats affiche, et — quand le
    devis lié a été REÇU par le client (envoyé, accepté) — ce devis NOMMÉ (référence, date
    d'envoi) avec l'écart que ventes sert (``apps.ventes.selectors.ecart_devis``, l'unique
    comparaison ; « Réviser le devis » quand ``reviser_possible``). Rien n'est recalculé,
    rien n'est écrit, le devis n'est jamais touché. ``None`` sans conception complète."""
    conception = conception_du_calepinage(calepinage)
    if not conception or conception.get('etat') != 'complet':
        return None
    option, table = option_retenue(conception)
    production = table.get('production_annuelle') or {}
    from .equipements import conception_en_recalcul, devis_lie_et_pose

    # T4-X7-013 — la production et LA taille pour laquelle elle est calculée, lues sur la même
    # option de la même version : l'écran ne les prend plus à deux lectures différentes.
    # T4-X7-006 — le devis LIÉ (une V2 brouillon comprise) et s'il porte la pose : l'écart
    # devis ↔ pose reste nommé après une révision (``a_jour`` faux ⇒ « à resynchroniser »).
    return {'production_annuelle_kwh': production.get('valeur'), 'option': option,
            'puissance_kwc': (table.get('puissance_kwc') or {}).get('valeur'),
            'nb_panneaux': (table.get('nb_panneaux') or {}).get('valeur'),
            'version': conception.get('version'), 'calcule_le': conception.get('calcule_le'),
            'designations': _phrases_des_designations(conception),
            'devis_envoye': _devis_envoye_lie(calepinage),
            'devis_lie': devis_lie_et_pose(calepinage),
            'en_recalcul': conception_en_recalcul(calepinage, conception)}


#: D-ACAL-109 / D-ACAL-110 — les champs des suppositions qui parlent du matériel DÉSIGNÉ à
#: l'étape Électrique (laquelle des options il sert, arrondi au module, désignation écartée).
CHAMPS_DESIGNATION = ('onduleur_produit', 'module_produit')


def _phrases_des_designations(conception):
    """Les phrases SERVIES par ventes (``suppositions`` de la conception) sur le matériel
    désigné à la main, dans leur ordre ; ``[]`` sans désignation. Aucune n'est réécrite."""
    return [s['message'] for s in conception.get('suppositions') or []
            if isinstance(s, dict) and s.get('champ') in CHAMPS_DESIGNATION and s.get('message')]


def _devis_envoye_lie(calepinage):
    """``{devis, reference, statut, envoye_le, option, production_annuelle_kwh, ecart_devis}`` du
    devis lié REÇU, ou ``None``. Relecture E5 M2 — ``option`` et ``production_annuelle_kwh`` sont
    CEUX DU DEVIS (rangés, ``conception_retenue_du_devis`` ; ``None`` quand il n'en range aucune) :
    l'écran les compare au chiffre qu'il affiche, jamais à la conception."""
    from .equipements import devis_et_ecart

    lu = _devis_recu_du_calepinage(calepinage)
    if not lu:
        return None
    devis, ecart = devis_et_ecart(lu['devis'], lu, getattr(calepinage, 'company_id', None))
    if devis is None:
        return None
    from .equipements import version_plus_recente

    envoi = getattr(devis, 'date_envoi', None)
    return {'devis': devis.pk, 'reference': devis.reference or '', 'statut': devis.statut,
            'envoye_le': envoi.isoformat() if envoi else None, 'option': lu.get('option'),
            'production_annuelle_kwh': lu.get('production_annuelle_kwh'),
            'ecart_devis': ecart,
            # R27-2 — la version qui le remplace déjà (« Réviser le devis » n'est plus proposé).
            'version_plus_recente': version_plus_recente(devis),
            'raison_ecart': _raison_de_l_ecart(calepinage, lu)}


def _raison_de_l_ecart(calepinage, lu):
    """R28-3 (ACAL1956) — pourquoi la pose ne donne pas la production du devis envoyé, en mots
    simples : ``{panneaux_devis, panneaux, de, phrase}`` — le compte de panneaux du devis (option
    retenue, ``lu.module.quantite``) face à celui de la pose enregistrée (``de: 'pose'``), à défaut
    de la conception courante du lead (``'conception'``). ``None`` quand un compte manque ou qu'ils
    sont égaux : aucune raison inventée. La phrase est le libellé du rapport, en français."""
    from .documents.libelles_document import libelle
    from .equipements import _panneaux_de_la_conception, _panneaux_poses

    du_devis = ((lu or {}).get('module') or {}).get('quantite')
    poses = _panneaux_poses(calepinage, None)
    de, compte = ('pose', poses) if poses else ('conception', _panneaux_de_la_conception(calepinage))
    if not isinstance(du_devis, int) or not isinstance(compte, int) or du_devis == compte:
        return None
    return {'panneaux_devis': du_devis, 'panneaux': compte, 'de': de,
            'phrase': libelle('prod_raison_ecart_%s' % de) % (du_devis, compte)}


def _devis_recu_du_calepinage(calepinage):
    """T4-X5-004 — la conception retenue du devis que le client a REÇU, à comparer à ce
    calepinage : son devis lié s'il est reçu, sinon — calepinage DE LEAD — le dernier devis
    reçu du lead, lié ou non (``liens.dernier_devis_recu``, porte de ventes). ``None`` sinon.
    Rien n'est écrit, aucun devis n'est touché."""
    lu = conception_du_devis_lie(calepinage)
    if lu and lu.get('recu'):
        return lu
    # R27-2 — le devis lié est une révision encore en brouillon : le devis REÇU de CE
    # calepinage est la version qu'elle remplace (chaîne de révision, jamais le seul lead).
    devis_id = getattr(calepinage, 'devis_id', None)
    recu = (_devis_recu_de_la_chaine(calepinage)
            if isinstance(devis_id, int) and devis_id and not _EN_LISTE.get() else None)
    if recu:
        return recu
    lead_id = getattr(calepinage, 'lead_id', None)
    if not lead_id or getattr(calepinage, 'company', None) is None or _EN_LISTE.get():
        return None
    memoire = getattr(calepinage, _MEMOIRE_RECU_DU_LEAD, None)
    if memoire is not None and memoire[0] == lead_id:  # bloc_conception et production_devis : UNE lecture
        return memoire[1]
    valeur = _devis_recu_du_lead(calepinage, lead_id)
    try:
        setattr(calepinage, _MEMOIRE_RECU_DU_LEAD, (lead_id, valeur))
    except AttributeError:  # double de test sans attributs libres : relu à chaque appel
        pass
    return valeur


def _devis_recu_de_la_chaine(calepinage):
    """R27-2 — la conception retenue de la plus proche version REÇUE que le devis lié remplace
    par révision (la V1 envoyée d'une V2 brouillon), ou ``None``."""
    from .equipements import conception_retenue_par_id, predecesseurs_de_revision

    company = getattr(calepinage, 'company', None)
    for devis_id in predecesseurs_de_revision(getattr(calepinage, 'devis_id', None), company):
        lu = conception_retenue_par_id(devis_id, company)
        if lu and lu.get('recu'):
            return lu
    return None


#: Coût des requêtes (lot 4) — le devis reçu du lead lu, posé sur l'instance (une requête).
_MEMOIRE_RECU_DU_LEAD = '_lot4_devis_recu_du_lead'


def _devis_recu_du_lead(calepinage, lead_id):
    """Le dernier devis reçu du lead (porte de ventes), sa conception retenue, ou ``None``."""
    from .equipements import conception_retenue
    from .liens import dernier_devis_recu

    devis = dernier_devis_recu(calepinage.company, lead_id)
    lu = conception_retenue(devis) if devis is not None else None
    return lu if lu and lu.get('recu') else None


def bloc_production_devis(calepinage):
    """ACAL1956 (D-ACAL-90) — ``production_devis`` de ``GET resultat/`` : la
    production annuelle RETENUE PAR LE DEVIS (``conception_retenue_du_devis``,
    aucun recalcul) quand le calepinage est lié à un devis envoyé ou accepté —
    l'étape Résultats n'est jamais vide, même avant la simulation de la pose.
    ``{devis, reference, statut, production_annuelle_kwh, production_origine}``
    ou ``None`` (sans devis lié, ou devis encore brouillon)."""
    conception = _devis_recu_du_calepinage(calepinage)  # T4-X5-004 : lié, sinon reçu du lead
    if not conception:
        return None
    return {cle: conception[cle] for cle in ('devis', 'reference', 'statut',
                                             'production_annuelle_kwh', 'production_origine')}


#: ACAL1613 — la mention servie avec la couverture du devis : ce chiffre suit la méthode du devis.
MENTION_COUVERTURE_DEVIS = 'méthode du devis'


def bloc_couverture_devis(calepinage):
    """ACAL1613 — ``couverture_devis`` de ``GET cible-factures/`` : la part couverte que le devis REÇU
    annonce, LUE dans le devis figé (``conception_retenue_du_devis['couverture_pct']``, aucun recalcul),
    ``{valeur, unite, mention, reference}``. Même périmètre que ``ecart_devis`` (relecture p2, B4) : la
    lecture est ``_devis_recu_du_calepinage`` — devis lié envoyé ou accepté, sinon dernier devis reçu
    du lead. ``None`` sans devis reçu (devis encore brouillon compris), devis d'une autre société
    (lecture bornée à la société du calepinage) ou devis qui n'imprime aucune couverture."""
    conception = _devis_recu_du_calepinage(calepinage)
    valeur = (conception or {}).get('couverture_pct')
    if valeur is None:
        return None
    return {'valeur': valeur, 'unite': '%', 'mention': MENTION_COUVERTURE_DEVIS,
            'reference': conception.get('reference') or ''}
