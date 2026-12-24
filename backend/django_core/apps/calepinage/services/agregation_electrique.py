"""CALX183 — AGRÉGER LA PRODUCTION PAR CHAÎNE, MPPT ET ONDULEUR.

CE QUI MANQUAIT
---------------
``services/chaines.py::affectation`` recalcule à chaque lecture la table
module → chaîne → MPPT → onduleur (elle n'est jamais persistée), et
``services/ombrage_chaines.py`` s'en sert pour signaler la chaîne la plus
ombrée. Mais aucune ÉNERGIE n'était jamais agrégée à ce niveau — alors que
c'est EXACTEMENT la maille où se lisent l'écrêtage et le mismatch : un MPPT
suit le point de puissance de la chaîne la plus faible, et un onduleur écrête
la somme de ses MPPT. Une production publiée seulement par pan ou en total ne
montre ni l'un ni l'autre.

LA RÈGLE DURE : LECTURE SEULE, JAMAIS UN RECALCUL
---------------------------------------------------
Ce module ne simule rien. Il lit DEUX sources déjà publiées :

* la table d'affectation RÉELLE (``services/chaines.py::affectation``,
  affectation MANUELLE comprise) — jamais une partition recalculée ici, qui
  serait par construction une AUTRE partition que celle dimensionnée ;
* la simulation module par module
  (``services/simulation_modules.py::production_module_par_module``) — son
  ``par_module`` porte déjà l'énergie et l'accès solaire de chaque module.

Il les CROISE, et c'est tout. Le ``total`` publié est celui de la simulation,
repris tel quel : le recalculer ferait un second total, donc une seconde
vérité.

CE QUI FAIT OMETTRE LE BLOC
-----------------------------
* affectation non calculable ⇒ bloc OMIS avec le motif que
  ``services/chaines.py`` publie (fiche incomplète, aucun pan posé, aucune
  chaîne) — jamais une agrégation sur une partition inventée ;
* ``par_module`` vide (plafond de simulation franchi, aucun pan, aucune
  météo) ⇒ bloc OMIS avec le motif de la simulation ;
* un module affecté dont l'énergie manque ⇒ la chaîne publie ``p50_kwh`` à
  ``None`` en nommant le module, jamais une somme partielle.

LES DEUX PERTES DE LA MAILLE CHAÎNE (D-CALX 7)
------------------------------------------------
``perte_mismatch_pct`` et ``perte_ecretage_pct`` sont LUES dans la cascade de
pertes de la chaîne (liste plate ``pertes``, D-CALX 11) : l'étape
``mismatch_ombrage`` — la seule dispersion que la chaîne de pertes calcule
PAR CHAÎNE (``chaine_pertes.ORDRE_ETAPES`` : « dispersion I-V créée par
l'ombre, par chaîne ») — et l'étape ``ecretage``. Sans cascade fournie pour
cette chaîne, ou quand l'étape est elle-même omise, la clé vaut ``None`` avec
son motif : aucune perte n'est jamais forfaitisée, et ``0 %`` se lirait
« mesuré à zéro ».

Aucun prix, aucune maille d'argent (D-CALX 5). Fonctions PURES : ni base, ni
réseau, ni horloge.
"""
from __future__ import annotations
from .numeros_chaines import numeros_affichage
from .valeurs import nombre as _nombre

__all__ = [
    'ETAPE_MISMATCH', 'ETAPE_ECRETAGE', 'affectation_du_calepinage',
    'simulation_partielle', 'motif_absents',
    'agregation_production', 'phrase_non_raccordes', 'plans_raccordes',
    'panneaux_non_raccordes', 'phrase_aucune_chaine',
]

#: L'étape de la chaîne de pertes qui porte la dispersion PAR CHAÎNE
#: (``chaine_pertes.ORDRE_ETAPES``). ``mismatch_fabricant`` est une
#: dispersion de LOT, la même pour tout le champ : elle ne dit rien d'une
#: chaîne en particulier et n'est donc pas lue ici.
ETAPE_MISMATCH = 'mismatch_ombrage'

#: L'étape de plafonnement en sortie d'onduleur.
ETAPE_ECRETAGE = 'ecretage'

#: Le motif publié quand aucune table d'affectation n'est exploitable.
MOTIF_SANS_AFFECTATION = (
    "aucune table d'affectation n'est calculable : sans le rattachement "
    "module → chaîne → MPPT → onduleur, la production ne peut être agrégée "
    "à aucune de ces trois mailles.")

#: Le motif publié quand la simulation module par module n'a rien rendu.
MOTIF_SANS_PAR_MODULE = (
    "la simulation module par module ne publie aucun module : il n'y a pas "
    "d'énergie à répartir entre les chaînes.")

#: Le motif publié quand la cascade d'une chaîne n'a pas été fournie.
MOTIF_SANS_CASCADE = (
    "aucune cascade de pertes n'est fournie pour cette chaîne : le mismatch "
    "et l'écrêtage ne sont pas lus, et aucune valeur n'est supposée.")


def _arrondi(valeur, decimales=3):
    return None if valeur is None else round(valeur, decimales)


def affectation_du_calepinage(conception, entree_electrique=None):
    """La table d'affectation RÉELLE d'un calepinage, ou son motif.

    Args:
        conception: la ``Conception`` de CAL124 (``services/chaines.py``).
        entree_electrique: l'entrée enregistrée du calepinage — seule la clé
            ``affectation_manuelle`` (CAL234) y est lue.

    Returns:
        ``{affectation, motif, avertissements}``. ``motif`` non vide veut
        dire : il n'y a pas de table, et voici POURQUOI (le motif vient de
        ``services/chaines.py``, jamais d'ici).

    Enveloppe MINCE : elle ne calcule rien, elle lit.
    """
    from .chaines import (
        AffectationInvalide, affectation, normaliser_affectation_imposee,
    )

    avertissements = []
    if conception is None:
        return {'affectation': (), 'motif': MOTIF_SANS_AFFECTATION,
                'avertissements': ()}
    if getattr(conception, 'fiche_incomplete', False):
        return {'affectation': (),
                'motif': 'fiche incomplète — %s'
                         % ', '.join(conception.manquantes),
                'avertissements': ()}
    if conception.resultat is None or not conception.chaines:
        motif = (conception.alertes[0] if conception.alertes
                 else "aucune chaîne calculée : il n'y a rien à agréger")
        return {'affectation': (), 'motif': motif, 'avertissements': ()}

    donnees = entree_electrique if isinstance(entree_electrique, dict) else {}
    try:
        # CAL234 — l'affectation MANUELLE enregistrée écrase l'automatique,
        # et c'est ELLE qui sert à l'agrégation.
        imposee = normaliser_affectation_imposee(
            donnees.get('affectation_manuelle'))
    except AffectationInvalide as refus:
        # Une proposition devenue illisible ne fait pas tomber l'agrégation :
        # la table repart de l'automatique, et le refus se LIT.
        imposee, avertissements = (), [str(refus)]
    return {'affectation': affectation(conception, imposee=imposee),
            'motif': '', 'avertissements': tuple(avertissements)}


def phrase_non_raccordes(nombre):
    """ACAL1602 / ACAL1912 — la phrase des panneaux posés mais raccordés à
    aucun onduleur : la simulation (``plans_raccordes``) et le résultat
    électrique (``chaines.bloc_electrique``) disent la MÊME chose."""
    if nombre == 1:
        return ("1 panneau n'est raccordé à aucun onduleur : il n'est pas "
                "compté dans la production (son énergie possible est donnée "
                "à part, « hors chaîne »).")
    return ("%d panneaux ne sont raccordés à aucun onduleur : ils ne sont pas "
            "comptés dans la production (leur énergie possible est donnée à "
            "part, « hors chaîne »)." % nombre)


def panneaux_non_raccordes(resultat):
    """P05-1 — ``(hors_chaine, poses)`` lus sur la table d'affectation SERVIE (``resultat.electrique``).

    ``(0, poses)`` quand aucune chaîne n'existe par nature (micro-onduleurs, conception non calculée) : seul un
    câblage manuel qui ne raccorde RIEN (le verdict du ratio le dit) compte alors tous les panneaux."""
    from .chaines import MOTIF_RATIO_SANS_RACCORDEMENT

    electrique = (resultat or {}).get('electrique') or {}
    table = electrique.get('affectation') or ()
    nombre = sum(1 for ligne in table if ligne.get('chaine') is None)
    if nombre == len(table) and not any(v.get('detail') == MOTIF_RATIO_SANS_RACCORDEMENT
                                        for v in electrique.get('verdicts') or ()):
        return 0, len(table)
    return nombre, len(table)


def phrase_aucune_chaine(nombre, total):
    """P05-1 — LA phrase du point « Panneaux raccordés »."""
    accord = 'panneau sur %d n’est raccordé' if nombre == 1 else 'panneaux sur %d ne sont raccordés'
    return '%d %s à aucune chaîne' % (nombre, accord % total)


def non_raccordes_servis(production):
    """Revue lot 6 (ACAL1623) — ``{modules, phrase}`` quand la production
    servie compte des panneaux raccordés à aucun onduleur
    (``hors_chaine.modules`` > 0), sinon ``None`` : l'écran lit la phrase
    sur SA clé, jamais à un rang de ``avertissements``. Lecture seule."""
    hors = (production or {}).get('hors_chaine') if isinstance(production, dict) else None
    nombre = hors.get('modules') if isinstance(hors, dict) else None
    if not isinstance(nombre, int) or isinstance(nombre, bool) or nombre <= 0:
        return None
    return {'modules': nombre, 'phrase': phrase_non_raccordes(nombre)}


MOTIF_RACCORDEMENT_A_RELANCER = (
    "Le raccordement des panneaux a changé depuis ce calcul : relancez la simulation.")


def motif_raccordement_change(resultat, document, porteur=None):
    """P05-1 — le motif de péremption d'un résultat rangé avec un autre nombre de panneaux hors chaîne que celui
    d'aujourd'hui, ``''`` sinon.

    Le nombre du jour est compté comme le rangé (``agregation_production``) : la relance le reproduit, le résultat
    n'est donc jamais redemandé deux fois. Seul un résultat qui comptait des panneaux hors chaîne est relu. Un
    résultat gardé par son devis (déjà reçu par le client) n'est jamais périmé ici."""
    production = (resultat or {}).get('production')
    servis = non_raccordes_servis(production)
    if not servis or porteur is None:
        return ''
    from .electrique import TemperaturesInvalides, conception_du_calepinage

    try:
        conception, _materiel, donnees, _document = conception_du_calepinage(
            getattr(porteur, 'calepinage', None) or porteur, layout=document)
    except TemperaturesInvalides:
        return ''
    jour = agregation_production(production, affectation_du_calepinage(conception, donnees)['affectation'])
    if jour['motif'] or jour['hors_chaine']['modules'] == servis['modules']:
        return ''
    from .verrou import devis_garde_le_resultat

    return '' if devis_garde_le_resultat(porteur) else MOTIF_RACCORDEMENT_A_RELANCER


def non_raccordes_de_la_production(production, electrique, messages):
    """P05-1 — la clé servie ``panneaux_non_raccordes`` : le nombre RANGÉ avec la production servie, le seul qui parle
    d'elle (rapport d'étude, écran Résultats, « Montrer au client »).

    La phrase du raccordement d'aujourd'hui, quand il diffère (résultat gardé par son devis), est retirée de
    ``messages`` (modifiée en place) : elle dirait un autre nombre « pas compté dans la production »."""
    hors = (production or {}).get('hors_chaine') if isinstance(production, dict) else None
    if isinstance(hors, dict):
        jour = panneaux_non_raccordes({'electrique': electrique})[0]
        if jour and jour != hors.get('modules'):
            messages[:] = [texte for texte in messages if texte != phrase_non_raccordes(jour)]
    return non_raccordes_servis(production)


def note_raccordement_change(servi):
    """P05-1 — la note de l'ÉQUIPE quand le raccordement d'aujourd'hui laisse un autre nombre de panneaux hors chaîne
    que la production servie (gardée par son devis), ``''`` sinon. Jamais imprimée ni reprise dans
    ``avertissements``."""
    production = (servi or {}).get('production')
    hors = production.get('hors_chaine') if isinstance(production, dict) else None
    table = ((servi or {}).get('electrique') or {}).get('affectation') or ()
    if not isinstance(hors, dict) or not any(ligne.get('chaine') is not None for ligne in table):
        return ''
    jour = panneaux_non_raccordes(servi)[0]
    if jour == hors.get('modules'):
        return ''
    nombre = 'aucun panneau' if not jour else '%d panneau%s' % (jour, 'x' if jour > 1 else '')
    return 'Le raccordement actuel laisse %s hors chaîne ; la production affichée date d’avant.' % nombre


def plans_raccordes(plans, affectation):
    """ACAL1602 — ``(plans, nombre, avertissement)`` : chaque pan réduit à
    ses modules RACCORDÉS (``chaine`` non nulle dans la table ;
    ``electrique.chainage.reste`` = les autres), kWc au prorata. La cascade
    ne part que d'eux ; leurs voisins non raccordés restent servis dans
    ``hors_chaine``. Sans table, ou si plus rien n'est raccordé : les pans
    tels quels, ``0`` et ``''``."""
    reserve = {}
    for ligne in affectation or ():
        if isinstance(ligne, dict) and ligne.get('chaine') is None:
            pan = str(ligne.get('pan') or '')
            reserve[pan] = reserve.get(pan, 0) + 1
    raccordes, retires = [], 0
    for plan in plans:
        moins = min(reserve.get(plan['pan'], 0), plan['modules'])
        if moins:
            gardes, kwc = plan['modules'] - moins, plan['kwc']
            plan = dict(plan, modules=gardes, kwc=(
                None if kwc is None else round(kwc * gardes / plan['modules'], 3)))
            retires += moins
        raccordes.append(plan)
    if not retires or not any(plan['modules'] for plan in raccordes):
        return plans, 0, ''
    return raccordes, retires, phrase_non_raccordes(retires)


def _perte_de_l_etape(cascade, poste):
    """``(perte_pct, motif)`` d'une étape de la cascade — jamais un forfait.

    Une étape absente, OMISE, ou sans pourcentage lisible rend ``None`` avec
    son motif : ``0 %`` se lirait « mesuré à zéro » (D-CALX 7).
    """
    for etape in cascade or ():
        if not isinstance(etape, dict) or etape.get('etape') != poste:
            continue
        if etape.get('motif_omission'):
            return (None, etape['motif_omission'])
        valeur = _nombre(etape.get('perte_pct'))
        if valeur is None:
            return (None, "l'étape « %s » ne publie aucun pourcentage de "
                          "perte." % poste)
        return (valeur, '')
    return (None, "l'étape « %s » n'est pas présente dans la cascade de "
                  "cette chaîne." % poste)


def _energies(production):
    """``{module: ligne}`` de la simulation — lecture seule."""
    lignes = (production or {}).get('par_module') or []
    return {str(ligne.get('module')): ligne for ligne in lignes
            if isinstance(ligne, dict) and ligne.get('module')}


def _motif_de_la_simulation(production):
    """Le motif que la SIMULATION publie quand elle n'a rien à répartir."""
    production = production or {}
    entree = production.get('entree') or {}
    for cle in ('motif_troncature', 'motif_energie'):
        if entree.get(cle):
            return entree[cle]
    return production.get('motif') or MOTIF_SANS_PAR_MODULE


def _panneaux(nombre):
    return '1 panneau' if nombre == 1 else '%d panneaux' % nombre


def _du_pan(pan):
    """`` du pan « X »`` — le libellé que l'écran montre, rien sans lui."""
    libelle = '' if pan is None else str(pan).strip()
    return ' du pan « %s »' % libelle if libelle and libelle != 'None' else ''


def _phrase_absents_de_la_simulation(absents):
    """Lot 50 (rejeu 18, point 2217 ; D-ACAL-228) — UNE phrase en clair pour
    tous les panneaux câblés absents de la simulation module par module :
    le compte, le pan (tel que l'écran le nomme) et le geste. Jamais un
    repère technique ``<zone.id>#<n>`` (ils restent dans le champ machine
    ``modules_sans_energie``). ``absents`` : ``[(module, pan)]``."""
    par_pan = {}
    for _module, pan in absents:
        par_pan[_du_pan(pan)] = par_pan.get(_du_pan(pan), 0) + 1
    nombre = len(absents)
    geste = ("Vérifiez %s affectation dans l'onglet Affectation, puis "
             "relancez la simulation." % ('son' if nombre == 1 else 'leur'))
    if len(par_pan) == 1:
        sujet = _panneaux(nombre) + next(iter(par_pan))
    else:
        sujet = '%s (%s)' % (_panneaux(nombre), ', '.join(
            '%s : %d' % (pan.replace(' du pan', 'pan', 1).strip() or 'pan non nommé', compte)
            for pan, compte in par_pan.items()))
    if nombre == 1:
        return ("%s est câblé mais absent de la simulation : sa production "
                "n'est pas connue. %s" % (sujet, geste))
    return ("%s sont câblés mais absents de la simulation : leur production "
            "n'est pas connue. %s" % (sujet, geste))


#: Lot 69 (P95-12) — le fragment des deux tournures de
#: :func:`_phrase_absents_de_la_simulation`, au singulier et au pluriel.
_ABSENTS_DITS = ('est câblé mais absent de la simulation',
                 'sont câblés mais absents de la simulation')

#: Un résultat rangé quand une table d'accès solaire d'une autre pose
#: retirait des panneaux du calcul : la vraie cause, et ce que fait la relance.
MOTIF_ABSENTS_A_RELANCER = (
    "simulation périmée : les ombres enregistrées sont celles d'une autre pose "
    'et des panneaux câblés manquaient au calcul (pan {pans}). Relancez la '
    'simulation : elle comptera tous les panneaux posés')


def simulation_partielle(resultat):
    """Lot 69 (P95-12) — LA condition « des panneaux câblés manquent à la
    simulation » : la phrase servie dans ``avertissements`` (celle que la note
    et le rapport impriment), ``''`` sinon. Un écran qui la reçoit ne dit
    jamais « à jour »."""
    avertissements = resultat.get('avertissements') if isinstance(resultat, dict) else None
    for texte in avertissements if isinstance(avertissements, list) else ():
        if isinstance(texte, str) and any(dit in texte for dit in _ABSENTS_DITS):
            return texte
    return ''


def motif_absents(resultat, document, porteur=None):
    """Lot 69 (P95-12) — le motif de péremption d'un résultat rangé avant que
    la table d'accès d'une autre pose cesse d'être lue, ``''`` sinon.

    Seulement quand la relance le corrige : la phrase des absents est rangée,
    la table du document est toujours celle d'une autre pose, et le résultat ne
    dit pas « Ombrage à recalculer » (un calcul d'aujourd'hui le dirait : il
    n'est donc jamais redemandé deux fois). Un résultat gardé par son devis
    (déjà reçu par le client) n'est jamais périmé ici ; le devis n'est lu que si
    la cause existe."""
    from .ombrage_chaines import pans_a_acces_perime

    if not simulation_partielle(resultat):
        return ''
    if any('Ombrage à recalculer' in str(texte) for texte in resultat['avertissements']):
        return ''
    pans = [pan for pan, _valeurs, _panneaux_poses in pans_a_acces_perime(document)]
    if not pans:
        return ''
    from .verrou import devis_garde_le_resultat

    if devis_garde_le_resultat(porteur):
        return ''
    return MOTIF_ABSENTS_A_RELANCER.format(
        pans=', '.join('« %s »' % pan if pan else 'non nommé' for pan in pans))


def _cumuler(groupe, ligne):
    """Ajoute un module à un groupe d'agrégation (énergie + accès)."""
    groupe['modules'] += 1
    energie = _nombre(ligne.get('p50_kwh'))
    if energie is None:
        groupe['energie_illisible'] = True
        groupe['modules_sans_energie'].append(ligne.get('module'))
    else:
        groupe['kwh'] += energie
    acces = _nombre(ligne.get('acces_solaire_pct'))
    if acces is not None:
        groupe['acces'].append(acces)


def _groupe_neuf(**identite):
    groupe = {'modules': 0, 'kwh': 0.0, 'acces': [],
              'energie_illisible': False, 'modules_sans_energie': []}
    groupe.update(identite)
    return groupe


def _publier(groupe, cles):
    """La forme publiée d'un groupe : identité, modules, énergie, accès."""
    publie = {cle: groupe.get(cle) for cle in cles}
    publie.update({
        'modules': groupe['modules'],
        'p50_kwh': (None if groupe['energie_illisible']
                    else _arrondi(groupe['kwh'])),
        'acces_min': (min(groupe['acces']) if groupe['acces'] else None),
    })
    return publie


def agregation_production(production, affectation, *, cascades=None,
                          cascade_onduleur=None):
    """CALX183 — la production agrégée par chaîne, par MPPT et par onduleur.

    Args:
        production: le dict rendu par
            ``services/simulation_modules.py::production_module_par_module``
            (``par_module`` / ``total`` / ``entree``). LU, jamais recalculé.
        affectation: la table RÉELLE de ``services/chaines.py::affectation``
            (ou le ``affectation`` rendu par
            :func:`affectation_du_calepinage`).
        cascades: ``{numéro de chaîne: [étapes de la cascade]}`` — la liste
            plate ``pertes`` de CHAQUE chaîne (D-CALX 11). Absente, les deux
            pertes de la maille chaîne sont omises avec leur motif.
        cascade_onduleur: ACAL142 — les étapes de la phase ONDULEUR de la
            simulation (ACAL53 : elle voit la SOMME DC des pans rattachés à
            l'ensemble des onduleurs). Son étape « ecretage » donne
            ``par_onduleur[].perte_ecretage_pct`` ; absente, la perte est
            omise avec son motif (jamais 0 %).

    Returns:
        ``{par_chaine, par_mppt, par_onduleur, hors_chaine, total,
        motif, omissions}``. ``par_chaine`` porte, par ligne :
        ``{chaine, pan, onduleur, mppt, modules, p50_kwh,
        perte_mismatch_pct, perte_ecretage_pct, acces_min}``.

    Fonction PURE : aucune base, aucun réseau, aucune horloge.
    """
    total = (production or {}).get('total') or {}
    vide = {'par_chaine': [], 'par_mppt': [], 'par_onduleur': [],
            'hors_chaine': {'modules': 0, 'p50_kwh': None}, 'total': total,
            'omissions': [], 'modules_sans_energie': []}
    if not affectation:
        return dict(vide, motif=MOTIF_SANS_AFFECTATION)
    energies = _energies(production)
    if not energies:
        return dict(vide, motif=_motif_de_la_simulation(production))

    chaines, mppts, onduleurs = {}, {}, {}
    ordre_chaines, ordre_mppts, ordre_onduleurs = [], [], []
    hors = _groupe_neuf()
    omissions = []
    absents = []
    affectes = set()

    for ligne in affectation:
        if not isinstance(ligne, dict):
            continue
        module = str(ligne.get('module') or '')
        energie = energies.get(module)
        if energie is None:
            absents.append((module, ligne.get('pan')))
            continue
        affectes.add(module)
        numero = ligne.get('chaine')
        if numero is None:
            # La « réserve d'appoint » du noyau : posée, câblée à rien. Elle
            # compte dans le total, jamais dans une chaîne.
            _cumuler(hors, energie)
            continue
        cle_chaine = (ligne.get('pan'), numero)
        if cle_chaine not in chaines:
            chaines[cle_chaine] = _groupe_neuf(
                chaine=numero, pan=ligne.get('pan'),
                onduleur=ligne.get('onduleur'), mppt=ligne.get('mppt'))
            ordre_chaines.append(cle_chaine)
        _cumuler(chaines[cle_chaine], energie)

        cle_mppt = (ligne.get('onduleur'), ligne.get('mppt'))
        if cle_mppt not in mppts:
            mppts[cle_mppt] = _groupe_neuf(onduleur=ligne.get('onduleur'),
                                           mppt=ligne.get('mppt'))
            ordre_mppts.append(cle_mppt)
        _cumuler(mppts[cle_mppt], energie)

        cle_onduleur = ligne.get('onduleur')
        if cle_onduleur not in onduleurs:
            onduleurs[cle_onduleur] = _groupe_neuf(onduleur=cle_onduleur)
            ordre_onduleurs.append(cle_onduleur)
        _cumuler(onduleurs[cle_onduleur], energie)

    if absents:
        omissions.insert(0, _phrase_absents_de_la_simulation(absents))
    for module in energies:
        if module not in affectes:
            _cumuler(hors, energies[module])

    par_chaine, affiches = [], numeros_affichage(affectation)
    for cle in ordre_chaines:
        groupe = chaines[cle]
        publie = _publier(groupe, ('chaine', 'pan', 'onduleur', 'mppt'))
        mismatch, motif_mismatch = _perte_de_l_etape(
            (cascades or {}).get(groupe['chaine']), ETAPE_MISMATCH)
        ecretage, motif_ecretage = _perte_de_l_etape(
            (cascades or {}).get(groupe['chaine']), ETAPE_ECRETAGE)
        if not cascades or groupe['chaine'] not in cascades:
            motif_mismatch = motif_ecretage = MOTIF_SANS_CASCADE
        publie['perte_mismatch_pct'] = mismatch
        publie['perte_ecretage_pct'] = ecretage
        publie['motif_mismatch'] = motif_mismatch
        publie['motif_ecretage'] = motif_ecretage
        par_chaine.append(publie)
        illisibles = len(groupe['modules_sans_energie'])
        if illisibles:
            omissions.append(
                "chaîne %s%s : l'énergie de %s n'est pas lisible — la chaîne "
                "ne publie aucune somme partielle."
                % (affiches.get(groupe['chaine'], groupe['chaine']), _du_pan(groupe['pan']),
                   _panneaux(illisibles)))

    par_onduleur = []
    for cle in ordre_onduleurs:
        publie = _publier(onduleurs[cle], ('onduleur',))
        ecretage, motif_ecretage = (
            _perte_de_l_etape(cascade_onduleur, ETAPE_ECRETAGE)
            if cascade_onduleur else (None, MOTIF_SANS_CASCADE))
        publie['perte_ecretage_pct'] = ecretage
        publie['motif_ecretage'] = motif_ecretage
        par_onduleur.append(publie)

    return {
        'par_chaine': par_chaine,
        'par_mppt': [_publier(mppts[cle], ('onduleur', 'mppt'))
                     for cle in ordre_mppts],
        'par_onduleur': par_onduleur,
        'hors_chaine': {
            'modules': hors['modules'],
            'p50_kwh': (None if hors['energie_illisible']
                        else _arrondi(hors['kwh'])),
        },
        # Le total est celui de la SIMULATION, repris tel quel : le
        # recalculer ferait une seconde vérité.
        'total': total,
        'motif': '',
        'omissions': omissions,
        # Lot 50 (D-ACAL-228) — les repères ``<zone.id>#<n>`` des panneaux
        # câblés absents de la simulation : champ MACHINE, jamais affiché.
        'modules_sans_energie': [module for module, _pan in absents],
    }
