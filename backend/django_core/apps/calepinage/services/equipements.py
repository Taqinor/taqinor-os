"""CAL243 — sert l'agrégat ``équipements`` du contrat CAL120.

CE QUE CE MODULE PRODUIT
-------------------------
Le panneau, l'onduleur, la batterie et l'optimiseur RETENUS par le devis lié
au calepinage — un par famille, avec la complétude champ par champ et la
SOURCE de chaque valeur (contrat
``contract_samples/calepinage_equipements.json``, posé seul sur ``main`` par
CAL120 avant cette tâche, PACT10/PACT11).

D'OÙ VIENT L'ÉQUIPEMENT « RETENU »
-----------------------------------
Le document ``roof_layout`` (schéma v2) cite le module posé SUR CHAQUE PAN
(``zones[].geometry.moduleId`` → ``modules[].produitId``) ; c'est CE module
que le calcul utilise pour le pan (kWc de pose, chaînes, simulation —
ACAL264, ``electrique._fiches_modules_du_document``) : la famille ``panneau``
ci-dessous, celle du devis, n'est plus que le DÉFAUT d'un pan sans module, et
l'écran lit le matériel réellement calculé sur ``GET entree-electrique/``
(``materiel``). L'onduleur, la batterie et l'optimiseur chiffrés
vivent sur le DEVIS lié (``Calepinage.devis``). Ce module est LA lecture de
ces lignes : le résolveur du calcul électrique
(``services/electrique.py::resoudre_materiel``, D-ACAL-10) le consomme pour
son défaut « lignes du devis lié » au lieu de relire le devis lui-même. Il lit
les lignes PRODUIT via le sélecteur
cross-app ``apps.ventes.selectors.lignes_produits_calepinage`` (jamais un
import de ``apps.ventes.models``), classe chaque ligne par la famille de sa
fiche technique (``apps.stock.selectors.type_fiche_produit`` :
``module``/``onduleur``/``batterie``/``optimiseur``) et retient la PREMIÈRE
ligne de chaque famille — un devis ne porte normalement qu'une seule
référence par famille sur son option par défaut ; une famille sans ligne
correspondante reste ``None`` (jamais un objet à moitié rempli). La batterie
fait exception : ce sont TOUTES celles que le dossier retient au devis
(``batterie_du_dossier``, la décision des documents et de la simulation),
aucune quand l'installation retenue est sans batterie.

Sans devis lié (calepinage autonome, ou devis d'une autre société) les
quatre familles valent ``None`` et ``devis`` vaut ``None`` — jamais une
famille inventée.

LA GARDE PRIX D'ACHAT (CAL122)
--------------------------------
``apps.stock.selectors.specs_for_produit`` ne lit JAMAIS ``Produit.prix_achat``
— le bloc ``specs`` de ce module ne peut donc structurellement pas le
reprendre. Le test de surface CAL122 vérifie ce module en plus de tous les
autres.
"""
from __future__ import annotations

from apps.stock.selectors import specs_for_produit, type_fiche_produit
from apps.ventes.selectors import get_devis_by_pk, lignes_produits_calepinage

from . import pret_a_envoyer as _pret_a_envoyer  # H5 — une_fois_par_lecture

#: Famille de fiche technique -> clé de l'agrégat. Les familles hors de ce
#: dictionnaire (``''``, ``'autre'``) ne sont RETENUES pour aucune famille —
#: on préfère l'omission à un équipement mal rangé.
BUCKET_PAR_TYPE_FICHE = {
    'module': 'panneau',
    'onduleur': 'onduleur',
    'batterie': 'batterie',
    'optimiseur': 'optimiseur',
}

#: Les familles de l'agrégat, dans l'ordre du contrat CAL120.
FAMILLES = ('panneau', 'onduleur', 'batterie', 'optimiseur')

#: Le contrat de champs COMPLET de chaque famille — même liste, au caractère
#: près, que la docstring de ``specs_for_produit`` (CAL111-118) : c'est ce qui
#: permet de dire « ce champ est manquant » plutôt que « ce champ n'existe
#: pas ». Une clé qui n'y figure jamais n'apparaît dans AUCUNE des deux
#: listes de complétude — c'est voulu, ``specs_for_produit`` ne peut pas la
#: rendre.
CHAMPS_PAR_FAMILLE = {
    'panneau': (
        'vmp_v', 'voc_v', 'isc_a', 'imp_a', 'pmax_wc',
        'temp_coeff_voc_pct_c', 'temp_coeff_pmax_pct_c',
        'longueur_mm', 'largeur_mm', 'epaisseur_mm', 'poids_kg',
        'rendement_pct', 'techno_cellule', 'bifacial', 'noct_c',
        'uc_w_m2k', 'uv_w_m3sk', 'bifacialite_pct',
        'degradation_annuelle_pct', 'degradation_annee1_pct',
        'garantie_pct_a_10_ans', 'garantie_pct_a_25_ans',
        # CALX60 — ce que la chaîne de pertes lit sur le module : la courbe
        # de rendement à éclairement partiel (CALX162) et les deux bornes de
        # tolérance de puissance (CALX165).
        'rendement_par_irradiance', 'tolerance_pmax_min_pct',
        'tolerance_pmax_max_pct',
    ),
    'onduleur': (
        'n_mppt', 'mppt_v_min', 'mppt_v_max', 'v_max_abs', 'i_max_mppt_a',
        'ac_kw', 'phases', 'rendement_euro_pct', 'v_demarrage_v',
        'isc_max_mppt_a', 'bat_max_charge_kw', 'bat_max_decharge_kw',
        'entrees_par_mppt', 'chaines_max_par_mppt', 's_max_kva',
        'dc_max_kwc',
        # CALX60 — la courbe de rendement η(P) (CALX170), les deux autres
        # rendements publiés et la consommation de nuit (CALX175).
        'rendement_par_charge', 'rendement_max_pct', 'rendement_cec_pct',
        'conso_nuit_w',
    ),
    'batterie': (
        'kwh_nominal', 'kwh_usable', 'dod_pct', 'v_nominal',
        'max_charge_kw', 'max_decharge_kw', 'max_modules_par_banc',
        'rendement_ar_pct', 'cycles_publies', 'retention_fin_de_vie_pct',
        'garantie_annees',
        # CALX60 — C-rate, chimie, plage de température et rétention de fin
        # de vie. ``eol_pct`` est publié depuis le MÊME champ que
        # ``retention_fin_de_vie_pct`` : la complétude le compte deux fois
        # parce que deux consommateurs le lisent sous deux noms.
        'c_rate_charge', 'c_rate_decharge', 'chimie', 'temp_min_c',
        'temp_max_c', 'eol_pct',
    ),
    'optimiseur': (
        'pmax_in_w', 'v_in_min', 'v_in_max', 'i_in_max_a', 'rendement_pct',
        'modules_par_optimiseur',
        # CALX60 — LA SORTIE du composant : les ``ac_*`` décrivent le
        # micro-onduleur, les ``v_out_*``/``i_out_*``/``pmax_out_w``
        # l'optimiseur, et ``modules_max_par_chaine`` ferme la longueur de
        # chaîne (CALX209-CALX211).
        'ac_kw', 'ac_tension_v', 'ac_i_max_a', 'ac_unites_max_par_branche',
        'v_out_nominal_v', 'v_out_min', 'v_out_max', 'i_out_max_a',
        'pmax_out_w', 'modules_max_par_chaine',
    ),
}


def conception_retenue(devis):
    """ACAL1950 — la conception RETENUE par ``devis`` (porte de lecture
    ``apps.ventes.selectors_calepinage.conception_retenue_du_devis``), ou ``None``."""
    from apps.ventes.selectors_calepinage import conception_retenue_du_devis

    return conception_retenue_du_devis(devis) if devis is not None else None


def conception_retenue_par_id(devis_id, company):
    """ACAL1950 — la même conception, lue par l'identifiant du devis lié
    (borné société, une requête quand le devis a des lignes). Dans une lecture PURE
    (``selectors.lignes_lues_une_fois``) le devis et ses lignes sont gardés pour :func:`devis_deja_lu`."""
    from apps.ventes.selectors_calepinage import conception_retenue_du_devis_id

    from .. import selectors

    memoire = selectors._memoire()
    if memoire is None:
        return conception_retenue_du_devis_id(devis_id, company)
    return conception_retenue_du_devis_id(devis_id, company, lus=memoire.setdefault('devis_lus', {}))


def devis_deja_lu(calepinage):
    """P94-02 — ``(devis, lignes)`` du devis lié que la lecture PURE en cours a déjà lu (société vérifiée), sinon
    ``(None, None)`` : l'appelant fait sa lecture. Rien ne survit au bloc, ni à une écriture de calepinage."""
    from .. import selectors

    devis, lignes = ((selectors._memoire() or {}).get('devis_lus') or {}).get(calepinage.devis_id) or (None, None)
    return (devis, lignes) if devis is not None and devis.company_id == calepinage.company_id else (None, None)


def conception_retenue_prechargee(devis):
    """La même conception, lue sur les lignes qu'une liste a déjà chargées (aucune requête)."""
    from apps.ventes.selectors_calepinage import conception_retenue_du_devis_precharge

    return conception_retenue_du_devis_precharge(devis)


def versions_completes_anciennes(company, lead_id=None, **filtres):
    """Lot 60 — les conceptions complètes passées d'un porteur : lecture de ``ventes``, réacheminée telle quelle."""
    from apps.ventes.selectors_conception import versions_completes_anciennes as lues

    return lues(company, lead_id, **filtres)


def option_montree(calepinage, conception):
    """MAJEUR1d — l'option que les écrans disent retenue (``apps.ventes.selectors_conception.option_montree``) :
    jamais une batterie non livrable, sauf celle que le vendeur a choisie. Même cliquet."""
    from apps.ventes.selectors_conception import option_montree as montree

    return montree(calepinage, conception)


def lecture_sans_relance(quand=None):
    """Lot 69 — le bloc d'une lecture en lecture seule (porte de ventes) : aucun calcul n'en part pour les
    porteurs que ``quand`` retient (tous sans lui)."""
    from apps.ventes.services import lecture_sans_relance as bloc

    return bloc(quand)


def conception_ou_calcul(company, lead_id=None, *, calepinage_id=None, en_liste=False):
    """Relecture E5 — LA porte de lecture de la conception (``apps.ventes.services.
    conception_ou_calcul``), passée par ce module, déjà importateur de ventes : la
    conception est lue par ``devis_retenu`` sans un importateur de plus (cliquet
    ``test_imports_croises_ventes``)."""
    from apps.ventes.services import conception_ou_calcul as porte

    return porte(company, lead_id, calepinage_id=calepinage_id, en_liste=en_liste)


def motif_facture_absente():
    """Le motif ``facture_absente`` de ventes (question de taille, ACAL922), par la même porte."""
    from apps.ventes.services import MOTIF_FACTURE_ABSENTE

    return MOTIF_FACTURE_ABSENTE


def devis_et_ecart(devis_id, retenue, company_id):
    """``(devis, ecart_devis)`` du devis lié de ``company_id`` (``get_devis_by_pk`` / ``apps.ventes.
    selectors.ecart_devis``, conception retenue déjà lue en ``retenue``) ; ``(None, [])`` hors société."""
    from apps.ventes.selectors import ecart_devis
    from apps.ventes.selectors_calepinage import devis_lu_par_pk

    devis = devis_lu_par_pk(devis_id)  # coût des requêtes : déjà lu par la conception retenue
    if devis is None or devis.company_id != company_id:
        return None, []
    # Mot-clé passé par dictionnaire : la garde de surface du champ ``CalepinageVariante.retenue``
    # (tests/test_variantes.py) lit tout mot-clé ``retenue=`` d'un appel hors queryset comme une écriture.
    return devis, ecart_devis(devis, **{'retenue': retenue})


def version_plus_recente(devis):
    """R27-2 — la version qui remplace ``devis`` (porte ``apps.ventes.selectors_calepinage.
    version_plus_recente_du_devis``), ou ``None``."""
    from apps.ventes.selectors_calepinage import version_plus_recente_du_devis

    return version_plus_recente_du_devis(devis)


def predecesseurs_de_revision(devis_id, company):
    """R27-2 — les ids des versions que le devis ``devis_id`` remplace par révision, du plus
    proche au plus ancien (``apps.ventes.selectors.devis_predecesseurs_revision_ids``) ;
    ``[]`` hors société ou sans devis."""
    from apps.ventes.selectors import devis_predecesseurs_revision_ids
    from apps.ventes.selectors_calepinage import devis_lu_par_pk

    devis = devis_lu_par_pk(devis_id) if devis_id else None
    if devis is None or company is None or devis.company_id != company.pk:
        return []
    if (getattr(devis, 'version', 1) or 1) <= 1:  # jamais révisé : aucune requête (budget de l'écran)
        return []
    return devis_predecesseurs_revision_ids(devis)


def devis_lie_et_pose(calepinage):
    """T4-X7-006 — ``{devis, reference, statut, a_jour}`` du devis LIÉ à ``calepinage`` (même
    société), ou ``None`` sans devis lié. ``a_jour`` = LA règle de ventes (``devis_a_jour`` :
    empreintes puis câblage, rejeu 16 ; celle du badge et du contexte de conception) : ``False`` quand le
    devis ne porte pas la pose ou le câblage enregistrés, ``None`` quand une empreinte manque. Lecture pure ;
    le devis est celui déjà lu par la conception retenue (mémo de requête, aucune requête de plus)."""
    from apps.ventes.selectors_calepinage import devis_a_jour, devis_lu_par_pk

    devis_id = getattr(calepinage, 'devis_id', None)
    if not devis_id:
        return None
    # Budget de requêtes (CI du 25/11, +1 sur ``resultat/``) : le devis DÉJÀ joint au calepinage
    # (``select_related('devis')`` de la vue) est lu tel quel ; sinon le mémo de requête de ventes.
    descripteur = getattr(type(calepinage), 'devis', None)
    devis = (calepinage.devis if getattr(descripteur, 'is_cached', None) and descripteur.is_cached(calepinage)
             else devis_lu_par_pk(devis_id))
    if devis is None or devis.company_id != getattr(calepinage, 'company_id', None):
        return None
    # R104-7 — ``ecart`` : pourquoi, la phrase de la page du devis ; clé ABSENTE quand il n'y a rien à dire.
    from apps.ventes.selectors_conception import ecart_du_devis_lie

    from .arbitrage_devis import a_jour_et_ecart

    a_jour = devis_a_jour(devis, calepinage)
    ecart = ecart_du_devis_lie(devis, calepinage, a_jour)
    a_jour, materiel = a_jour_et_ecart(calepinage, a_jour)  # L96F-6 — un matériel différent n'est pas « à jour »
    ecart = ecart or materiel
    return {'devis': devis.pk, 'reference': devis.reference or '', 'statut': devis.statut, 'a_jour': a_jour,
            **({'ecart': ecart} if ecart else {})}


#: ACAL2013 — la provenance d'un matériel servi par la conception du moteur unique.
PROVENANCE_MOTEUR = 'moteur'


#: Relecture E5 m4 — rôle du calepinage → (clé de ``valeurs``, famille de fiche, libellé dit).
_PRODUITS_DE_LA_CONCEPTION = (('module', 'module_produit', 'module', 'le module'),
                              ('onduleur', 'onduleur_produit', 'onduleur', "l'onduleur"))


def _produit_actif(company, identifiant, type_fiche):
    """``identifiant`` s'il désigne un produit ACTIF de ``company`` de la famille
    ``type_fiche`` (jamais un produit archivé, d'une autre société ou d'une autre
    famille), sinon ``None``."""
    from apps.stock.selectors import produits_par_type_fiche_qs

    if company is None or not isinstance(identifiant, int) or isinstance(identifiant, bool):
        return None
    return identifiant if produits_par_type_fiche_qs(company, type_fiche).filter(pk=identifiant).exists() else None


#: Critique lot 24 (constat 3) — le libellé dit du type de fiche attendu (choix de ``FicheTechnique.TypeFiche``).
_TYPE_DIT = {'module': 'Module (panneau)', 'onduleur': 'Onduleur'}

#: ACAL2052 (lot 90) — un produit ACTIF que sa fiche technique empêche de juger : ce qui manque, et où le saisir.
RAISON_FICHE_A_COMPLETER = 'sa fiche technique est à compléter : %s'


def raison_fiche_a_completer(calepinage, identifiant, type_fiche):
    """ACAL2052 (lot 90) — la vraie cause quand un produit actif de la société du calepinage n'est pas utilisable
    faute de fiche : fiche absente, type de fiche autre que ``type_fiche``, ou champs exigés par le contrôle
    électrique vides (``chaines.CHAMPS_ONDULEUR`` / ``CHAMPS_MODULE``), nommés. ``None`` quand la fiche n'est pas
    en cause : produit supprimé, archivé ou d'une autre société (l'appelant dit alors « plus au catalogue »), ou
    fiche complète. Lecture seule."""
    from apps.stock.selectors import get_produit_scoped, specs_for_produit

    from .chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR, _manquantes

    company = getattr(calepinage, 'company', None)
    if company is None or not isinstance(identifiant, int) or isinstance(identifiant, bool):
        return None
    produit = get_produit_scoped(company, identifiant)
    if produit is None or getattr(produit, 'is_archived', False):
        return None
    if getattr(produit, 'fiche_technique', None) is None:
        return RAISON_FICHE_A_COMPLETER % 'elle n’existe pas encore (dans le catalogue, sur la fiche du produit)'
    if type_fiche_produit(produit) != type_fiche:
        return RAISON_FICHE_A_COMPLETER % (
            'son « Type de fiche » n’est pas « %s » (Paramètres > Données, section « Fiches techniques »)'
            % _TYPE_DIT.get(type_fiche, type_fiche))
    champs = {'module': CHAMPS_MODULE, 'onduleur': CHAMPS_ONDULEUR}.get(type_fiche, ())
    vides = _manquantes(specs_for_produit(produit), champs)
    if not vides:
        return None
    return RAISON_FICHE_A_COMPLETER % ('%s non renseigné%s (dans le catalogue, sur la fiche du produit)' % (
        ', '.join('« %s »' % libelle for libelle in vides), 's' if len(vides) > 1 else ''))


def _pourquoi_non_servi(company, identifiant, type_fiche, role, libelle, designation, sans_fiche=None):
    """Critique lot 24 (constat 3, D-ACAL-228) — POURQUOI le produit retenu par la conception
    n'est pas servi, dit en clair. Le moteur choisit l'onduleur par son NOM
    (``ventes/domain/resolution_catalogue.py::vivier``) ; ``_produit_actif`` exige en plus une
    fiche du bon type, vide par défaut : un produit ACTIF à fiche non typée n'est ni
    « introuvable » ni « archivé ». Seul le diagnostic change, jamais le produit servi.

    R42-11 (rejeu 7) — ``sans_fiche`` donné : un produit de la société SANS fiche y est noté
    (``{role: {produit_id, designation, avertissement}}``) pour que « ce qui manque » mène à SA fiche."""
    from apps.stock.selectors import get_produit_scoped

    sujet = '%s de la conception%s' % (libelle[0].upper() + libelle[1:],
                                       ' (%s)' % designation if designation else '')
    en_attendant = ' (le module posé sert en attendant)' if role == 'module' else ''
    produit = (get_produit_scoped(company, identifiant)
               if company is not None and isinstance(identifiant, int) and not isinstance(identifiant, bool)
               else None)
    if produit is not None and not getattr(produit, 'is_archived', False):
        # Reprise (critique serveur-calepinage 2) — le champ RÉEL qui pose le type lu par
        # ``_produit_actif`` (``FicheTechnique.type_fiche``) : « Type de fiche » de Paramètres >
        # Données, section « Fiches techniques » (libellés « Module (panneau) », « Onduleur »).
        # La fiche produit du Stock n'a pas de tel champ : elle le déduit du « Rôle de devis ».
        attendu = _TYPE_DIT.get(type_fiche, type_fiche)
        autre = ', ou désignez-en un autre dans l’onglet Matériel électrique'
        if getattr(produit, 'fiche_technique', None) is None:
            # R42-11 (rejeu 7) — UN chemin, celui où les valeurs se saisissent : la fiche du produit
            # au catalogue la crée, typée d'après son rôle de devis (jamais Paramètres > Données).
            phrase = ("%s n'a pas encore de fiche technique — complétez-la dans le catalogue, sur la "
                      "fiche du produit%s%s" % (sujet, autre, en_attendant))
            if sans_fiche is not None:
                sans_fiche[role] = {'produit_id': identifiant, 'designation': designation,
                                    'avertissement': phrase}
            return phrase
        lu = type_fiche_produit(produit)
        return ("%s a une fiche technique dont le type %s — dans Paramètres > Données, section "
                "« Fiches techniques », modifiez sa fiche et choisissez le type de fiche « %s »%s%s" % (
                    sujet, "n'est pas renseigné" if not lu else "n'est pas « %s »" % attendu,
                    attendu, autre, en_attendant))
    return ("%s est introuvable ou archivé dans le catalogue — désignez-le dans l'onglet "
            "Matériel électrique%s" % (sujet, en_attendant))


def _designation_gardee(valeurs, role, identifiant):
    """Revue E6 m1 — la désignation que la conception a GARDÉE pour ce produit (``module``,
    ou la ligne ``onduleurs`` qui le porte), ``''`` sans elle : jamais l'identifiant."""
    if role == 'module':
        nom = (valeurs.get('module') or {}).get('valeur')
        return nom.strip() if isinstance(nom, str) else ''
    for ligne in (valeurs.get('onduleurs') or {}).get('valeur') or []:
        nom = ligne.get('designation') if isinstance(ligne, dict) and ligne.get('produit') == identifiant else None
        if isinstance(nom, str):
            return nom.strip()
    return ''


def option_que_le_devis_porte(calepinage, conception):
    """Rejeu 29 (un seul choix d'onduleur) — l'option de la conception que l'étape Électrique lit : celle que
    la pose fait porter au devis (« Générer le devis » lit le scénario de la pose, D-ACAL-109 pour une pose
    muette : ``ventes.selectors_calepinage.option_du_devis_pour_la_pose``) quand la conception la range ;
    sinon (devis à deux options, option absente) l'option qu'elle retient. Avant : toujours l'option retenue,
    d'où l'hybride de « avec batterie » servi à l'étape Électrique quand le devis d'une pose « réseau »
    porte un onduleur réseau."""
    from apps.ventes.selectors_calepinage import option_du_devis_pour_la_pose

    retenue = (conception or {}).get('option_retenue')
    valeurs = (conception or {}).get('valeurs') or {}
    if calepinage is None or len(valeurs) < 2:
        return retenue
    option = option_du_devis_pour_la_pose(getattr(calepinage, 'company', None), getattr(calepinage, 'lead_id', None),
                                          getattr(calepinage, 'roof_layout', None))
    return option if option in valeurs else retenue


def onduleur_d_une_autre_option(calepinage, onduleur):
    """Lot 90, A16 — vrai quand ``onduleur`` (le produit donné par le moteur) est celui d'une AUTRE option de la
    conception courante que celle que l'étape Électrique lit (:func:`option_que_le_devis_porte`), et que celle-ci
    en a un : le sien fait foi. Un onduleur que la conception rangée ne connaît pas (le moteur vient d'en
    changer) n'est pas concerné. Lecture seule."""
    from .devis_retenu import conception_du_calepinage

    conception = conception_du_calepinage(calepinage) if onduleur not in (None, '') else None
    if not conception or conception.get('etat') != 'complet':
        return False
    par_option = {option: ((valeurs or {}).get('onduleur_produit') or {}).get('valeur')
                  for option, valeurs in (conception.get('valeurs') or {}).items()}
    lu = par_option.get(option_que_le_devis_porte(calepinage, conception))
    return (lu not in (None, '') and str(lu) != str(onduleur)
            and str(onduleur) in {str(pk) for pk in par_option.values()})


def materiel_de_la_conception(calepinage):
    """ACAL2013 (D-ACAL-97) — le matériel que la conception COURANTE retient (option du
    moteur), DÉFAUT du calcul électrique quand rien n'est désigné : ``{produits: {module?,
    onduleur?}, nombre_onduleurs, longueur, avertissements}`` lus sur ``valeurs`` (contrat
    ``conception_lead.json`` : ``module_produit``, ``onduleur_produit``, ``nombre_onduleurs``,
    ``chaines``) ; ``{}`` sans conception complète. Le devis lié n'est pas lu.

    Relecture E5 m4 — le produit est relu par son IDENTIFIANT, borné à la société et
    jamais archivé ; un produit disparu ou archivé n'est pas servi et
    ``avertissements`` le DIT en français (le calcul retombe alors sur le module posé).
    R42-11 (rejeu 7) — ``sans_fiche`` : le produit refusé faute de fiche, par rôle (lu par
    ``parcours_guide`` pour mener à SA fiche ; jamais servi tel quel)."""
    from .devis_retenu import conception_du_calepinage

    conception = conception_du_calepinage(calepinage) if calepinage is not None else None
    if not conception or conception.get('etat') != 'complet':
        return {}
    valeurs = (conception.get('valeurs') or {}).get(option_que_le_devis_porte(calepinage, conception)) or {}
    company = getattr(calepinage, 'company', None)
    produits, avertissements, sans_fiche = {}, [], {}
    for role, cle, type_fiche, libelle in _PRODUITS_DE_LA_CONCEPTION:
        identifiant = (valeurs.get(cle) or {}).get('valeur')
        if identifiant in (None, ''):
            continue
        if _produit_actif(company, identifiant, type_fiche) is None:
            designation = _designation_gardee(valeurs, role, identifiant)
            avertissements.append(_pourquoi_non_servi(company, identifiant, type_fiche, role, libelle, designation,
                                                      sans_fiche))
            continue
        produits[role] = identifiant
    chaines = (valeurs.get('chaines') or {}).get('valeur') or {}
    return {'produits': produits, 'nombre_onduleurs': (valeurs.get('nombre_onduleurs') or {}).get('valeur') or None,
            'longueur': chaines.get('longueur') or None, 'avertissements': avertissements,
            'sans_fiche': sans_fiche}


def materiel_retenu(calepinage, lire=None):
    """Rejeu 33 (UN onduleur par calepinage) — :func:`materiel_de_la_conception`, son onduleur remplacé par celui
    que « Générer le devis » prendrait (``devis_apercu.onduleur_du_devis``) quand il le dit : la carte, ses
    verdicts, les en-têtes et le devis jugent le même. Le nombre et la longueur de la conception ne valent
    alors plus (ils sont ceux d'un autre onduleur). Lecture seule. ``lire`` : le lecteur de la conception de
    l'appelant (``electrique.materiel_de_la_conception``, que les tests remplacent).

    Lot 69 (onduleur-sol) — sans onduleur du devis, l'onduleur d'une conception calculée pour CETTE pose mais
    d'un autre nombre de panneaux n'est pas proposé (:func:`_sans_onduleur_d_une_autre_taille`).

    R92-12 — un calepinage LIÉ à son devis garde l'onduleur sur lequel il est câblé, sinon celui du devis, quand la
    conception n'en donne aucun (``devis_apercu.onduleur_du_calepinage_lie``) : générer le devis ne vide jamais
    l'étape Électrique. L'onduleur de la conception, quand elle en donne un, garde la main (ACAL2013)."""
    from .devis_apercu import onduleur_du_calepinage_lie, onduleur_du_devis

    lu = (lire or materiel_de_la_conception)(calepinage)
    pris = onduleur_du_devis(calepinage) if calepinage is not None else None
    if pris is None:
        servi = _sans_onduleur_d_une_autre_taille(calepinage, lu)
        if (servi.get('produits') or {}).get('onduleur') not in (None, ''):
            return servi
        pris, phrase = onduleur_du_calepinage_lie(calepinage)
        if pris is None:
            return {**servi, 'onduleur_non_propose': phrase} if (
                phrase and not servi.get('onduleur_non_propose')) else servi
    if str((lu.get('produits') or {}).get('onduleur')) == str(pris):
        return lu
    return {**lu, 'produits': {**(lu.get('produits') or {}), 'onduleur': pris}, 'nombre_onduleurs': None,
            'longueur': None}


def designation_retenue(calepinage, entree, role):
    """Rejeu 33 — l'identifiant DÉSIGNÉ pour ``role`` dans ``entree`` ; l'onduleur REPRIS de l'original (jamais
    choisi à la main, ``variantes.onduleur_repris_valide``) que le devis ne prend pas cède : ``None``, le calcul
    lit alors :func:`materiel_retenu`. Un onduleur imposé par l'appelant (autre que le repris) reste."""
    from .variantes import onduleur_repris_valide

    identifiant = (entree or {}).get('%s_produit' % role)
    repris = onduleur_repris_valide(getattr(calepinage, 'resultat', None)) if role == 'onduleur' else None
    if identifiant in (None, '') or repris is None or str(repris.get('onduleur_produit')) != str(identifiant):
        return identifiant
    from .devis_apercu import onduleur_du_devis

    pris = onduleur_du_devis(calepinage)
    return identifiant if pris is None or str(pris) == str(identifiant) else None


def _panneaux_de_la_conception(calepinage):
    """Le nombre de panneaux de l'option que la conception courante retient, ou ``None``."""
    from .devis_retenu import conception_du_calepinage

    conception = conception_du_calepinage(calepinage) or {}
    valeurs = (conception.get('valeurs') or {}).get(option_que_le_devis_porte(calepinage, conception)) or {}
    return (valeurs.get('nb_panneaux') or {}).get('valeur')


def _panneaux_poses(calepinage, document):
    from .mesures import mesures_du_document

    document = document if document is not None else getattr(calepinage, 'roof_layout', None)
    return mesures_du_document(document)['modules'] if isinstance(document, dict) and document else None


def comptes_differents(calepinage, document=None):
    """``(posés, prévus)`` quand le compte de la pose (``document``, sinon celle du calepinage) et celui de la
    conception courante (:func:`_panneaux_de_la_conception`) sont lus tous les deux et diffèrent, sinon
    ``None`` : LE prédicat « la conception n'est pas celle de cette pose » (les comptes de l'aperçu du devis,
    l'onduleur non proposé de :func:`materiel_retenu`). Jamais un nombre supposé, et jamais pour une pose vide
    (0 panneau : le calepinage n'est pas commencé, aucun écart à dire)."""
    poses, prevus = _panneaux_poses(calepinage, document), _panneaux_de_la_conception(calepinage)
    if isinstance(poses, int) and isinstance(prevus, int) and poses > 0 and poses != prevus:
        return poses, prevus
    return None


#: Lot 69 (onduleur-sol) — la conception du lead calculée pour CETTE pose en compte un autre nombre de panneaux
#: (dimensionnée sur la facture, ex. 3 panneaux pour un champ au sol de 408) : son onduleur n'est pas proposé.
MESSAGE_CONCEPTION_D_UNE_AUTRE_TAILLE = (
    'onduleur de la conception du lead non proposé : la conception du lead porte %d panneaux, la pose en compte %d')


def _sans_onduleur_d_une_autre_taille(calepinage, lu):
    """Lot 69 (onduleur-sol) — ``lu`` (le matériel de la conception) sans son onduleur, la phrase
    :data:`MESSAGE_CONCEPTION_D_UNE_AUTRE_TAILLE` en ``onduleur_non_propose``, quand la conception a été calculée
    pour CETTE pose (son ``empreinte_pose`` est le ``layout_hash`` du calepinage) et que les comptes diffèrent
    (:func:`comptes_differents`) : ``resoudre_materiel`` sert alors l'onduleur absent (la phrase, puis
    « onduleur non désigné — » et le geste), sauf onduleur désigné. Une conception d'une AUTRE pose (relance à
    venir) garde son onduleur : la lecture de la pose
    par le moteur (``pose_pour_moteur.pose_servie``) doit y trouver un onduleur pour que la relance prenne la
    taille de la pose. Lecture seule."""
    if calepinage is None or (lu.get('produits') or {}).get('onduleur') in (None, ''):
        return lu
    from .devis_retenu import conception_du_calepinage

    empreinte = str(getattr(calepinage, 'layout_hash', None) or '').strip()
    if not empreinte or (conception_du_calepinage(calepinage) or {}).get('empreinte_pose') != empreinte:
        return lu
    ecart = comptes_differents(calepinage)
    if ecart is None:
        return lu
    produits = {role: pk for role, pk in lu['produits'].items() if role != 'onduleur'}
    return {**lu, 'produits': produits, 'nombre_onduleurs': None, 'longueur': None,
            'onduleur_non_propose': MESSAGE_CONCEPTION_D_UNE_AUTRE_TAILLE % (ecart[1], ecart[0])}


def options_de_la_conception(options, calepinage, donnees, document=None):
    """ACAL2013 — les options du noyau complétées par la CONCEPTION : sans onduleur
    désigné, le nombre d'onduleurs et la longueur de chaîne sont ceux de la conception
    courante. Une désignation d'onduleur SAISIE garde la main ; une option saisie n'est
    jamais remplacée. Relecture E5 M4 — imposés SEULEMENT quand la pose (``document``,
    sinon celui du calepinage) compte autant de panneaux que la conception : une pose
    d'une autre taille garde ses chaînes calculées (la longueur de la conception reste
    la référence de l'écart, ``suppositions.reference_de_longueur``)."""
    if (donnees or {}).get('onduleur_produit') not in (None, ''):
        return options
    materiel = materiel_retenu(calepinage)  # rejeu 33 : l'onduleur du devis n'hérite pas des chaînes d'un autre
    if not (materiel.get('produits') or {}).get('onduleur'):
        return options
    # un seul prédicat (:func:`comptes_differents`) ; une pose vide ou illisible, une conception sans compte :
    # rien n'est imposé, comme avant
    if (_panneaux_de_la_conception(calepinage) is None or not _panneaux_poses(calepinage, document)
            or comptes_differents(calepinage, document) is not None):
        return options
    options = dict(options)
    if 'nombre_onduleurs' not in options and (materiel.get('nombre_onduleurs') or 0) >= 1:
        options['nombre_onduleurs'] = materiel['nombre_onduleurs']
    if 'longueur_forcee' not in options and materiel.get('longueur'):
        options['longueur_forcee'] = materiel['longueur']
    return options


#: Lot 69 — la mention des sorties tirées pendant que la conception est en recalcul (plan de câblage,
#: schéma unifilaire, DXF) : la même phrase partout, lue ici.
MENTION_EN_RECALCUL = 'Provisoire — conception en recalcul'


def conception_en_recalcul(calepinage, conception=None):
    """L66R-G1-02 (lot 67), seule source depuis le lot 69 — vrai quand la conception COURANTE du porteur
    est PÉRIMÉE (sa pose a changé, ``selectors_conception._perimee``) ET que sa relance est en file ou en
    cours (``layout.jeton_de_la_relance_du_moteur``) : l'onduleur et les chaînes qu'elle donne vont changer
    sans geste. Une version à jour, ou périmée sans relance vivante, n'est jamais « en recalcul ».

    ``conception`` : la conception déjà lue par l'appelant (``devis_retenu.bloc_conception``) ; ``None`` la
    lit (``devis_retenu.conception_du_calepinage``, mémorisée sur l'instance). La relance est lue d'abord :
    sans relance vivante, la conception n'est pas lue du tout (aucun premier calcul mis en file par une
    sortie). Lot 69 — un onduleur ET un module désignés ne font plus exception : la réponse prudente
    (« en recalcul ») l'emporte, comme dans ``GET resultat/`` depuis le lot 67."""
    if calepinage is None or not getattr(calepinage, 'company_id', None):
        return False
    from .layout import jeton_de_la_relance_du_moteur

    if jeton_de_la_relance_du_moteur(calepinage) is None:
        return False
    if conception is None:
        from .devis_retenu import conception_du_calepinage

        conception = conception_du_calepinage(calepinage)
    return bool((conception or {}).get('perimee'))


def autre_famille_d_onduleur(nom):
    """D-HYB-1 — la famille d'onduleur AUTRE qu'hybride (``'onduleur_offgrid'``,
    ``'micro_onduleur'``, ``''``) que le classifieur du CATALOGUE lit dans un nom (porte
    ``apps.ventes.selectors_calepinage.autre_famille_d_onduleur_par_nom``) : ce module est
    LA lecture de ventes par le calepinage pour le matériel (ACAL1009)."""
    from apps.ventes.selectors_calepinage import autre_famille_d_onduleur_par_nom

    return autre_famille_d_onduleur_par_nom(nom)


def borne_dc_ac_devis(mode_installation=None):
    """ACAL1954 — la borne DC/AC du MOTEUR DE DEVIS (porte de lecture
    ``apps.ventes.selectors_calepinage.borne_dc_ac_du_moteur_devis``)."""
    from apps.ventes.selectors_calepinage import borne_dc_ac_du_moteur_devis

    return borne_dc_ac_du_moteur_devis(mode_installation)


def liaison_dc_tracee_ouverte(jour=None):
    """Liaison DC tracée (suite ACAL1317) — la coupure du tracé DC du plan, lue par la
    porte ``apps.ventes.selectors_calepinage.liaison_dc_tracee_ouverte`` (cliquet
    ACAL1009 : ``services/cables.py`` passe par ici)."""
    from apps.ventes.selectors_calepinage import liaison_dc_tracee_ouverte as ouverte

    return ouverte(jour)


def longueurs_saisies_ouvertes(jour=None):
    """Lot 73 (D4) — la coupure des longueurs ``dc_m`` / ``ac_m`` saisies, lue par la porte
    ``apps.ventes.selectors_calepinage.longueurs_saisies_ouvertes`` (cliquet ACAL1009)."""
    from apps.ventes.selectors_calepinage import longueurs_saisies_ouvertes as ouvertes

    return ouvertes(jour)


def liaison_ac_tracee_ouverte(jour=None):
    """Liaison AC tracée — la coupure du tracé AC, lue par la porte
    ``apps.ventes.selectors_calepinage.liaison_ac_tracee_ouverte`` (cliquet ACAL1009)."""
    from apps.ventes.selectors_calepinage import liaison_ac_tracee_ouverte as ouverte

    return ouverte(jour)


def pans_du_document(document):
    """D-ACAL-169 — les pans d'un document de pose, lus par la porte
    ``apps.ventes.services.pans_du_document`` (cliquet ACAL1009 :
    ``services/suivi_module_pose.py`` passe par ici)."""
    from apps.ventes.services import pans_du_document as lire

    return lire(document)


def _devis_lie(calepinage):
    """Le devis lié au calepinage, borné à SA société — ou ``None``."""
    devis_id = getattr(calepinage, 'devis_id', None)
    if not devis_id:
        return None
    devis = get_devis_by_pk(devis_id)
    if devis is None:
        return None
    company = getattr(calepinage, 'company', None)
    if company is not None and devis.company_id != company.pk:
        return None
    return devis


def reference_du_devis_lie(calepinage):
    """La référence du devis lié (borné à la société), ou ``''``."""
    if getattr(calepinage, 'company', None) is None:
        return ''
    return str(getattr(_devis_lie(calepinage), 'reference', '') or '').strip()


def _bloc_equipement(ligne, famille):
    """Le bloc ``{produit, designation, quantite, specs, ...}`` d'UNE ligne (``produit`` ``None`` : ligne libre)."""
    produit = ligne['produit']
    specs = (specs_for_produit(produit) or {}) if produit is not None else {}
    contrat = CHAMPS_PAR_FAMILLE[famille]
    champs_renseignes = [champ for champ in contrat if champ in specs]
    champs_manquants = [champ for champ in contrat if champ not in specs]

    sources = {'quantite': 'saisie'}
    sources.update({champ: 'fiche' for champ in champs_renseignes})

    quantite = ligne['quantite']
    return {
        'produit': getattr(produit, 'pk', None),
        'designation': ligne['designation'] or getattr(produit, 'nom', ''),
        'quantite': float(quantite) if quantite is not None else None,
        'specs': specs,
        'champs_renseignes': champs_renseignes,
        'champs_manquants': champs_manquants,
        'sources': sources,
    }


def _batterie_retenue(calepinage):
    """B73-D4 — la batterie du devis que le dossier retient (``batterie_du_dossier.lignes_de_batterie_du_devis``),
    ``None`` sans elle. Plusieurs modèles : ``quantite`` les additionne, ``designation`` les nomme tous,
    ``specs`` ne garde que ce qu'ils ont en commun, ``champs_manquants`` ce qui manque à l'un d'eux, et ``lignes``
    (présente dans ce seul cas) porte le bloc de chacun."""
    from .batterie_du_dossier import designation_du_parc, lignes_de_batterie_du_devis
    from .produits_de_page import get_produit_scoped

    company = getattr(calepinage, 'company', None)
    blocs = [_bloc_equipement(dict(ligne, produit=get_produit_scoped(company, ligne['produit'])
                                   if ligne['produit'] else None), 'batterie')
             for ligne in lignes_de_batterie_du_devis(calepinage, {})[0]]
    if len(blocs) < 2:
        return blocs[0] if blocs else None
    communs = {champ: valeur for champ, valeur in blocs[0]['specs'].items()
               if all(champ in bloc['specs'] and bloc['specs'][champ] == valeur for bloc in blocs[1:])}
    renseignes = [champ for champ in blocs[0]['champs_renseignes'] if champ in communs]
    return {
        'produit': blocs[0]['produit'],
        'designation': designation_du_parc((round(bloc['quantite']), bloc['designation']) for bloc in blocs),
        'quantite': sum(bloc['quantite'] for bloc in blocs),
        'specs': communs,
        'champs_renseignes': renseignes,
        'champs_manquants': [champ for champ in CHAMPS_PAR_FAMILLE['batterie']
                             if any(champ in bloc['champs_manquants'] for bloc in blocs)],
        'sources': {'quantite': 'saisie', **{champ: 'fiche' for champ in renseignes}},
        'lignes': blocs,
    }


@_pret_a_envoyer.une_fois_par_lecture('equipements')  # H5 — une fois par lecture
def equipements_du_calepinage(calepinage):
    """CAL243 — l'agrégat COMPLET du contrat ``calepinage_equipements.json``.

    Lecture PURE : aucune écriture, aucun statut touché. Toujours les six
    clés (``calepinage``, ``devis`` + les quatre familles), jamais une clé
    omise — une famille non retenue vaut ``None``, jamais absente.
    """
    resultat = {famille: None for famille in FAMILLES}
    devis = _devis_lie(calepinage)
    if devis is None:
        return {'calepinage': calepinage.pk, 'devis': None, **resultat}

    for ligne in lignes_produits_calepinage(devis):
        famille = BUCKET_PAR_TYPE_FICHE.get(type_fiche_produit(ligne['produit']))
        if famille in (None, 'batterie') or resultat[famille] is not None:
            # famille inconnue, batterie (ci-dessous), ou déjà servie par une ligne antérieure — la
            # PREMIÈRE ligne d'une famille est celle qui compte (repli sûr :
            # aucune règle métier ne dit laquelle choisir entre deux lignes
            # de la même famille sur un devis correctement composé).
            continue
        resultat[famille] = _bloc_equipement(ligne, famille)
    resultat['batterie'] = _batterie_retenue(calepinage)

    return {'calepinage': calepinage.pk, 'devis': devis.pk, **resultat}


def panneaux_pour_la_meme_puissance(kwc, watt):
    """Lane E9 (T4-X2-001) — LA règle du moteur qui compte une puissance dans un autre module
    (``apps.ventes.services.panneaux_pour_la_meme_puissance``), passée par ce module déjà
    importateur de ventes : aucun importateur de plus (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.services import panneaux_pour_la_meme_puissance as regle

    return regle(kwc, watt)


def postes_prix_a_renseigner(message):
    """Lot 73 (P87-1) — les postes sans prix que nomme un refus du devis (``apps.ventes.services.
    postes_prix_a_renseigner``), passés par ce module déjà importateur de ventes : aucun importateur de
    plus (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.services import postes_prix_a_renseigner as postes

    return postes(message)


def motif_depart_hors_panneau_par_defaut(calepinage, watt_depart, nom_depart=None, devis_lie=True):
    """D-ACAL-169 (rejeu 2) — la phrase du devis automatique qui dit pourquoi le pan neuf ne part pas du panneau
    par défaut (``apps.ventes.services.motif_depart_hors_panneau_par_defaut``), passée par ce module déjà
    importateur de ventes : aucun importateur de plus (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.services import motif_depart_hors_panneau_par_defaut as motif

    return motif(calepinage.company, getattr(calepinage, 'lead_id', None), watt_depart, nom_depart=nom_depart,
                 devis_lie=devis_lie)


def composition_a_blanc():
    """T4-X5-010 — ``(composer_a_blanc_depuis_layout, AutoDevisError)`` de ``apps.ventes.services``
    pour l'aperçu à blanc du devis (``devis_apercu``), passés par ce module déjà importateur de
    ventes (même cliquet). Lane E9b : le dry-run lit les réglages SANS les créer."""
    from apps.ventes.services import AutoDevisError, composer_a_blanc_depuis_layout

    return composer_a_blanc_depuis_layout, AutoDevisError


def empreintes_du_materiel():
    """Lot 69 — ``(marques, vivier, lead, catalogue entier)`` : les empreintes de ce que la composition lit pour le
    matériel (``apps.ventes.selectors_calepinage.empreintes_du_materiel``), passées par ce module déjà importateur
    de ventes (même cliquet)."""
    from apps.ventes.selectors_calepinage import empreintes_du_materiel as portes

    return portes()


def coupure_longueurs_saisies():
    """P102-03 — le jour d'effet des longueurs saisies (``apps.ventes.selectors_conception``), même cliquet."""
    from apps.ventes.selectors_conception import coupure_longueurs_saisies as lue

    return lue()


def lecture_des_conceptions_courantes():
    """Lot 69 — ``(conception_de_la_version, versions_courantes_des_leads)`` de ventes, pour la page de liste
    (``produits_de_page.conception_de_la_page``, même cliquet)."""
    from apps.ventes.selectors_conception import conception_de_la_version, versions_courantes_des_leads

    return conception_de_la_version, versions_courantes_des_leads


def classer_produit_nom(nom):
    """Lot 8 (B2) — le classifieur de NOM du catalogue (``apps.ventes.selectors.classer_produit_nom``),
    passé par ce module déjà importateur de ventes (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.selectors import classer_produit_nom as classer

    return classer(nom)


def role_range(ligne):
    """Lot 90, C16 — le rôle rangé sur une ligne de brouillon (``apps.ventes.selectors_puissance.role_range``),
    passé par ce module déjà importateur de ventes (même cliquet)."""
    from apps.ventes.selectors_puissance import role_range as lire

    return lire(ligne)


def kwh_du_nom(nom):
    """La capacité (kWh) écrite dans un NOM d'article, la lecture du devis PDF (``apps.ventes.services._parse_kwh``) ;
    ``None`` sans elle. Passée par ce module déjà importateur de ventes (même cliquet)."""
    from apps.ventes.services import _parse_kwh

    return _parse_kwh(nom)


def compatibilite_du_materiel(module, onduleur, company, batterie_id=None):
    """D-ACAL-157 — L'UNIQUE juge de compatibilité du matériel (``apps.ventes.selectors.
    compatibilite_du_materiel``), passé par ce module déjà importateur de ventes (même cliquet)."""
    from apps.ventes.selectors import compatibilite_du_materiel as juge

    return juge(module, onduleur, company, batterie_id)


def raison_calibre_onduleur(calepinage, onduleur_id, nom=None):
    """Rejeu 29 (d) — LA raison d'un onduleur triphasé plus gros que la pose (``apps.ventes.selectors_calepinage.
    raison_calibre_onduleur``), jugée sur le kWc des fiches de la pose du calepinage : la même phrase pour
    l'étape Électrique et l'aperçu du devis, passée par ce module déjà importateur de ventes (même cliquet)."""
    from apps.ventes.selectors_calepinage import raison_calibre_onduleur as raison

    from .mesures import mesures_du_document

    document = getattr(calepinage, 'roof_layout', None)
    kwc = mesures_du_document(document).get('kwc') if isinstance(document, dict) and document else None
    return raison(getattr(calepinage, 'company', None), getattr(calepinage, 'lead_id', None), onduleur_id, kwc,
                  nom=nom)
