"""Lane E9 (constat T4-X5-010) — AVANT « Générer le devis » : ce que le devis PORTERA.

La composition que « Générer le devis » écrirait (``generer_devis`` →
``build_devis_from_layout``) est rejouée À BLANC par le MÊME chemin
(``build_devis_from_layout(a_blanc=True)`` : étapes 1-4 du pipeline, aucune écriture,
aucune seconde composition), et l'étape Documents lit, par option, le module et
l'onduleur que le devis portera. Quand un produit DÉSIGNÉ à l'étape Électrique n'est
pas celui-là, une phrase le dit et dit pourquoi : la raison rangée par la conception
(``designations_ecartees``) quand elle existe, sinon le fait — le devis de l'atelier
compose son module depuis la pose. Lecture seule ; aucun prix servi.

D-ACAL-148 (fondateur, 26/11/2026) — l'ONDULEUR désigné est chiffré par le devis quand il est
au catalogue avec un prix et que la forme du devis le porte (décision de ``ventes``,
``creation_calepinage.decision_onduleur_designe``, rendue par la composition à blanc) : la
phrase devient l'EXCEPTION — le repli, avec sa raison. Devis « les deux » : seule l'option qui
le porte (réseau ⇒ sans, hybride ⇒ avec) est jugée.

Lot 8 (26/11) — la génération ne compose PAS toujours : quand le lead a un brouillon libre
antérieur, elle pose la question R2-22 et, rattaché, ce brouillon garde son onduleur ; l'aperçu
le dit (``ecarts`` champ ``rattacher_devis``) au lieu d'annoncer la composition comme LE devis.
"""
from __future__ import annotations

import hashlib
from contextlib import contextmanager
from contextvars import ContextVar

from core import cache as cache_societe

#: Les deux rôles désignables à l'étape Électrique (clés de l'entrée stockée).
ROLES_DESIGNES = (('module_produit', 'module', 'Le module'), ('onduleur_produit', 'onduleur', "L'onduleur"))
#: Les codes de supposition de la conception qui écartent une désignation (relecture E6 B2).
CODES_ECARTEES = ('designation_hors_catalogue', 'designation_ecartee')
RAISON_PAR_DEFAUT = ('le devis généré depuis l’atelier compose son matériel d’après la pose du toit : '
                     'la désignation de l’étape Électrique n’y entre pas')
#: D-ACAL-148 — le brouillon que « Générer » rendrait garde les produits qu'il porte (PV18) : son
#: onduleur n'est pas re-choisi d'après la désignation.
#: Round 4, point 6 a — vraie selon le cas : brouillon NÉ sous la règle (marqueur) ⇒ « Resynchroniser »
#: lui appliquera la désignation ; créé avant ⇒ il ne la suivra pas.
RAISON_BROUILLON_SOUS_LA_REGLE = ('ce devis existe déjà : « Générer le devis » l’ouvre tel quel, et « Resynchroniser '
                                  'le devis » lui appliquera la désignation')
RAISON_BROUILLON_AVANT_LA_REGLE = ('ce devis, créé avant que le devis suive la désignation, garde les produits qu’il '
                                   'porte ; un nouveau devis généré depuis le calepinage la suivra')
#: Relecture D-ACAL-148, point 4 — l'onduleur imposé que la composition n'a pourtant pas posé sur
#: l'option qui doit le porter (aucun cas connu ; jamais la raison par défaut, fausse depuis D-ACAL-148).
RAISON_IMPOSE_NON_POSE = 'la composition du devis ne l’a pas posé sur cette option'
MESSAGE_ECART = '%s désigné à l’étape Électrique (« %s ») n’est pas celui que le devis portera (« %s ») : %s'
#: Lot 21 — l'onduleur « repris de l'original » (copie, ACAL1253) : le MÊME mot que ses jumeaux
#: ``devis_retenu.bloc_devis_retenu`` et ``devis._onduleur_juge`` (qui l'écrivent en ligne).
MOT_ONDULEUR_REPRIS = 'repris de l’original'
#: Rejeu 31 (1) — l'onduleur de l'original écarté, aucun désigné : la provenance de celui que le devis prend.
MOT_ONDULEUR_CATALOGUE = 'choisi au catalogue pour le devis, à confirmer'
#: Critique lot 21 (C2) — une phrase PAR option qui ne porte pas l'onduleur repris, l'option nommée dès
#: qu'il y en a deux ; rien pour l'option qui le porte ; une option sans onduleur le dit (jamais « un autre »).
#: D-ACAL-205 — la phrase dit POURQUOI (raison de ``devis.raison_onduleur_repris_inadapte``, ou celle de la
#: décision de ``ventes`` quand il a été proposé comme une désignation et que le devis ne le chiffre pas).
MESSAGE_ECART_REPRIS = ('L’onduleur %s « %s » n’est pas celui que %s portera (« %s ») : %s. La conception '
                        'affiche l’onduleur %s, %s portera un autre onduleur.')
MESSAGE_REPRIS_SANS_ONDULEUR = ('L’onduleur %s « %s » n’est porté par aucune ligne %s : %s. La conception '
                                'affiche l’onduleur %s, %s ne porte aucun onduleur.')
#: Lot 22 (fondateur, 06/12/2026, réponse à Q-b de la critique lot 21-e : « basculer, mais l'annoncer
#: AVANT ») — un repris HYBRIDE sur un devis « sans batterie » le fait passer « avec batterie »
#: (D-ACAL-159, inchangée) : une batterie et son prix entrent au devis sans geste du vendeur. L'aperçu, lu
#: AVANT « Générer », l'annonce (au futur) et dit où changer l'onduleur ; la génération garde sa phrase.
MESSAGE_ANNONCE_REPRIS_HYBRIDE = ('L’onduleur ' + MOT_ONDULEUR_REPRIS + ' « %s » est un hybride : le devis '
                                  'sera généré « avec batterie », une batterie et son prix y seront ajoutés. '
                                  'Pour un autre onduleur, changez-le à l’étape Électrique avant de générer '
                                  'le devis.')
LIBELLE_OPTION = {'': 'Devis', 'sans': 'Sans batterie', 'avec': 'Avec batterie'}
#: R100-ONDULEUR — aucun onduleur saisi à l'étape Électrique : l'étape Électrique, l'en-tête et le schéma disent
#: l'onduleur de la CONCEPTION DU LEAD (``electrique.resoudre_materiel``, provenance « moteur »), la composition du
#: devis choisit le sien d'après la pose (inchangé). Quand ce n'est pas le même, l'aperçu le dit et dit le geste.
#: Lot 69 (onduleur-sol) — les deux comptes diffèrent (la conception n'est pas celle de cette pose : 3 panneaux pour
#: un champ au sol de 408) : le CONSTAT seul, jamais le conseil d'imposer l'onduleur de la conception.
CONSTAT_ECART_CONCEPTION = ('L’onduleur de la conception du lead (« %s ») n’est pas celui que le devis portera '
                            '(« %s ») : %sle devis choisit son onduleur d’après la pose.')
MESSAGE_ECART_CONCEPTION = (CONSTAT_ECART_CONCEPTION + ' Pour lui imposer celui de la conception, désignez-le à '
                            'l’étape Électrique.')
#: Rejeu 29 (f) — R100 sur un BROUILLON existant (D-ACAL-148 : son onduleur n'est jamais re-choisi, ni par le suivi
#: de la conception ni par « Mettre à jour ») : l'écart dit, avec le geste qui le lève selon le brouillon.
CONSTAT_ECART_CONCEPTION_BROUILLON = ('L’onduleur de la conception du lead (« %s ») n’est pas celui que porte ce devis '
                                      '(« %s ») : %sce devis brouillon, composé avant, garde son onduleur (il n’est '
                                      'pas re-choisi).')
MESSAGE_ECART_CONCEPTION_BROUILLON = (CONSTAT_ECART_CONCEPTION_BROUILLON + ' Pour lui imposer celui de la conception, '
                                      'désignez-le à l’étape Électrique : %s.')
GESTE_BROUILLON_SOUS_LA_REGLE = '« Resynchroniser le devis » le lui appliquera'
GESTE_BROUILLON_AVANT_LA_REGLE = ('ce brouillon, créé avant que le devis suive la désignation, garde ses produits ; '
                                  'un nouveau devis généré depuis le calepinage la suivra')
#: Les deux comptes, dits SEULEMENT quand ils sont lus tous les deux et diffèrent (jamais un nombre supposé).
MESSAGE_COMPTES_CONCEPTION = 'la pose compte %d panneaux, la conception en prévoyait %d, et '
#: ACAL2052 (rejeu 24) — la note servie À CÔTÉ de l'onduleur annoncé (``options[].onduleur_note``, et l'étape
#: Électrique : :func:`_onduleur_non_repris_servi`) : le repris écarté et sa raison, puis ce que le devis prend.
MESSAGE_NON_REPRIS = 'L’onduleur « %s » de l’original n’est pas repris : %s. '
MESSAGE_DEVIS_PREND = 'Le devis prend « %s ».'
#: P2 — l'onduleur que le devis prend est lui-même refusé par l'UNIQUE juge (celui du contrôle bloquant) : dit.
MESSAGE_DEVIS_PREND_REFUSE = 'Le devis prend « %s », mais il ne se raccorde pas au panneau « %s » : %s.'


def _materiel_par_option(specs):
    """``[{option, libelle, module, onduleur, module_produit, onduleur_produit}]`` lus sur
    les lignes composées : une ligne sans variante vaut pour chaque option."""
    variantes = sorted({s.get('variante') or '' for s in specs} - {''}) or ['']
    options = []
    for variante in variantes:
        lignes = [s for s in specs if (s.get('variante') or '') in ('', variante)]
        module = next((s for s in lignes if s.get('role_devis') == 'panneau'), {})
        onduleur = next((s for s in lignes if str(s.get('role_devis') or '').startswith('onduleur_')), {})
        options.append({'option': variante or None, 'libelle': LIBELLE_OPTION.get(variante, variante),
                        'module': module.get('designation') or None, 'onduleur': onduleur.get('designation') or None,
                        'module_produit': module.get('produit'), 'onduleur_produit': onduleur.get('produit')})
    return options


def _ecarts(calepinage, options, decision_onduleur=None, *, brouillon=False, sous_la_regle=False, layout=None):
    """Une phrase par produit désigné à l'étape Électrique qu'une option ne portera pas.
    ``decision_onduleur`` (D-ACAL-148) : la décision de la composition pour l'onduleur désigné
    (``journal['onduleur_designe']``) — chiffré, seule l'option qui le porte est jugée ; en
    repli, sa raison remplace la raison par défaut. ``brouillon`` : les options sont les lignes
    d'un brouillon existant (son onduleur n'est jamais re-choisi).

    Relecture, point 4 — pour l'onduleur, chaque issue dit SA vérité, la même phrase que la
    génération : la phrase de la décision (repli, ou passage « avec batterie » D-ACAL-159) telle
    quelle ; imposé et posé, rien ; imposé mais pas posé, :data:`RAISON_IMPOSE_NON_POSE`. R100-ONDULEUR — rien
    de saisi ni de repris (brouillon compris, rejeu 29 f) : :func:`_ecart_onduleur_de_la_conception`
    (``layout`` = la pose composée)."""
    from apps.stock.selectors import get_produit_scoped

    from .devis_retenu import conception_du_calepinage
    from .electrique import entree_stockee

    from .variantes import onduleur_designe_a_la_main

    entree = entree_stockee(calepinage)
    repris = None
    if not onduleur_designe_a_la_main(calepinage):  # « repris de l'original » : jugé à part, jamais tu
        repris = entree.pop('onduleur_produit', None)  # D-ACAL-205 : par :func:`_ecarts_repris`
    rangees = [s for s in ((conception_du_calepinage(calepinage) or {}).get('suppositions') or ())
               if s.get('code') in CODES_ECARTEES]
    phrases = []
    for champ, cle, sujet in ROLES_DESIGNES:
        designe = entree.get(champ)
        if designe in (None, ''):
            continue
        if champ == 'onduleur_produit' and decision_onduleur and decision_onduleur.get('message'):
            phrases.append({'champ': champ, 'message': decision_onduleur['message']})
            continue
        jugees = options
        if champ == 'onduleur_produit' and decision_onduleur and decision_onduleur.get('impose'):
            option = decision_onduleur.get('option') or None
            jugees = [o for o in options if option is None or o['option'] in (None, option)]
        portes = [o for o in jugees if str(o[f'{cle}_produit']) != str(designe)]
        if not portes:
            continue
        try:
            produit = get_produit_scoped(calepinage.company, int(designe))
        except (TypeError, ValueError):
            produit = None
        raison = next((s.get('message') for s in rangees if s.get('champ') == champ), None)
        if champ == 'onduleur_produit' and decision_onduleur:
            raison = RAISON_IMPOSE_NON_POSE
        elif champ == 'onduleur_produit' and brouillon:
            raison = RAISON_BROUILLON_SOUS_LA_REGLE if sous_la_regle else RAISON_BROUILLON_AVANT_LA_REGLE
        porte = ' / '.join(sorted({o[cle] or 'aucun' for o in portes}))
        nom = getattr(produit, 'nom', None) or 'produit inconnu'
        motif = (raison or RAISON_PAR_DEFAUT).rstrip('. ') + '.'
        phrases.append({'champ': champ, 'message': MESSAGE_ECART % (sujet, nom, porte, motif)})
    if repris not in (None, ''):
        phrases.extend(_ecarts_repris(calepinage, options, repris, get_produit_scoped, decision_onduleur,
                                      brouillon=brouillon, sous_la_regle=sous_la_regle))
    if entree.get('onduleur_produit') in (None, '') and repris in (None, ''):  # rejeu 29 (f) : brouillon compris
        phrases.extend(_ecart_onduleur_de_la_conception(calepinage, options, layout, get_produit_scoped,
                                                        brouillon=brouillon, sous_la_regle=sous_la_regle))
    return phrases


def _ecart_onduleur_de_la_conception(calepinage, options, layout, get_produit_scoped, *, brouillon=False,
                                     sous_la_regle=False):
    """R100-ONDULEUR — rien n'est désigné : l'onduleur de la conception du lead (celui que l'étape Électrique et
    le schéma servent, ``equipements.materiel_de_la_conception``) contre celui que la composition pose, jugé sur
    l'option que la conception retient (ou le devis à une option). Aucune phrase sans conception complète, ni
    quand les deux coïncident. Les comptes (pose du ``layout`` composé, ``nb_panneaux`` de la conception) ne sont
    dits que lus tous les deux et différents (``equipements.comptes_differents``) ; lot 69 (onduleur-sol) : alors
    la conception n'est pas celle de cette pose, le constat seul est dit, jamais le conseil de lui imposer son
    onduleur (suivi, il mettait un onduleur de 5 kW sur un devis de 292 kWc)."""
    from .devis_retenu import conception_du_calepinage
    from .equipements import comptes_differents, materiel_de_la_conception, option_que_le_devis_porte

    onduleur = (materiel_de_la_conception(calepinage).get('produits') or {}).get('onduleur')
    if onduleur in (None, ''):
        return []
    retenue = option_que_le_devis_porte(calepinage, conception_du_calepinage(calepinage)) or None
    autres = [o for o in options if o['option'] in (None, retenue) and str(o['onduleur_produit']) != str(onduleur)]
    if not autres:
        return []
    produit = get_produit_scoped(calepinage.company, onduleur)
    nom = getattr(produit, 'nom', None) or 'produit inconnu'
    porte = ' / '.join(sorted({o['onduleur'] or 'aucun' for o in autres}))
    ecart = comptes_differents(calepinage, layout)
    comptes = MESSAGE_COMPTES_CONCEPTION % ecart if ecart else ''
    if ecart:  # lot 69 (onduleur-sol) : la conception d'une autre taille, jamais imposée
        constat = CONSTAT_ECART_CONCEPTION_BROUILLON if brouillon else CONSTAT_ECART_CONCEPTION
        return [{'champ': 'onduleur_produit', 'message': constat % (nom, porte, comptes)}]
    if brouillon:  # rejeu 29 (f) — le brouillon garde son onduleur : dit, jamais tu
        geste = GESTE_BROUILLON_SOUS_LA_REGLE if sous_la_regle else GESTE_BROUILLON_AVANT_LA_REGLE
        return [{'champ': 'onduleur_produit', 'message': MESSAGE_ECART_CONCEPTION_BROUILLON % (
            nom, porte, comptes, geste)}]
    return [{'champ': 'onduleur_produit', 'message': MESSAGE_ECART_CONCEPTION % (nom, porte, comptes)}]


def _raison_repris(calepinage, decision, *, brouillon, sous_la_regle):
    """D-ACAL-205 — POURQUOI une option ne porte pas l'onduleur repris. Sans décision de la composition, il
    ne lui a pas été proposé : la raison du jugement (``devis.raison_onduleur_repris_inadapte``), puis celle
    d'un brouillon existant (son onduleur n'est jamais re-choisi). Avec une décision, il a été proposé comme
    une désignation : la raison du repli de ``ventes``, sinon :data:`RAISON_IMPOSE_NON_POSE`."""
    if decision:
        return (decision.get('raison') if not decision.get('impose') else None) or RAISON_IMPOSE_NON_POSE
    from .devis import raison_onduleur_repris_inadapte

    raison = raison_onduleur_repris_inadapte(calepinage)
    if raison is None and brouillon:
        raison = RAISON_BROUILLON_SOUS_LA_REGLE if sous_la_regle else RAISON_BROUILLON_AVANT_LA_REGLE
    return raison or RAISON_IMPOSE_NON_POSE


def _ecarts_repris(calepinage, options, repris, get_produit_scoped, decision=None, *, brouillon=False,
                   sous_la_regle=False):
    """Critique lot 21 (C2) — une phrase par option qui ne porte pas l'onduleur ``repris`` (D-ACAL-159 : l'option
    « Avec batterie » peut porter un hybride quand « Sans batterie » porte le repris) : l'option est nommée,
    et une option sans onduleur est dite telle quelle. D-ACAL-205 — proposé comme une désignation
    (``decision`` de la composition), il est jugé comme elle : passage « avec batterie » dit par la phrase de
    la décision, seule l'option qui le porte jugée ; chaque phrase dit sa raison (:func:`_raison_repris`).
    Lot 22 (Q-b) — ce passage (seule décision imposée qui porte une phrase) est ANNONCÉ :
    :data:`MESSAGE_ANNONCE_REPRIS_HYBRIDE`, par le canal ``ecarts`` existant."""
    def _nom(secours=None):
        try:
            produit = get_produit_scoped(calepinage.company, int(repris))
        except (TypeError, ValueError):
            produit = None
        return getattr(produit, 'nom', None) or secours or 'produit inconnu'

    if decision and decision.get('impose') and decision.get('message'):
        return [{'champ': 'onduleur_produit',
                 'message': MESSAGE_ANNONCE_REPRIS_HYBRIDE % _nom(decision.get('nom'))}]
    if decision and decision.get('impose'):
        option = decision.get('option') or None
        options = [o for o in options if option is None or o['option'] in (None, option)]
    autres = [o for o in options if str(o['onduleur_produit']) != str(repris)]
    if not autres:
        return []
    motif = _raison_repris(calepinage, decision, brouillon=brouillon, sous_la_regle=sous_la_regle).rstrip('. ')
    nom = _nom()
    phrases = []
    for o in autres:
        if o['option'] is None:
            cible, de_cible, rappel = 'le devis', 'du devis', 'le devis'
        else:
            libelle = o.get('libelle') or LIBELLE_OPTION.get(o['option'], o['option'])
            cible = 'l’option « %s »' % libelle
            de_cible, rappel = 'de ' + cible, 'cette option'
        if o['onduleur_produit'] in (None, ''):
            message = MESSAGE_REPRIS_SANS_ONDULEUR % (MOT_ONDULEUR_REPRIS, nom, de_cible, motif,
                                                      MOT_ONDULEUR_REPRIS, rappel)
        else:
            message = MESSAGE_ECART_REPRIS % (MOT_ONDULEUR_REPRIS, nom, cible, o['onduleur'] or 'produit inconnu',
                                              motif, MOT_ONDULEUR_REPRIS, rappel)
        phrases.append({'champ': 'onduleur_produit', 'message': message})
    return phrases


def _noter_onduleurs(calepinage, options, decision=None, *, brouillon=False, sous_la_regle=False):
    """ACAL2052 — pose sur chaque option ``onduleur_note`` (phrase ou ``None``) et ``onduleur_refuse``. Note =
    :data:`MESSAGE_NON_REPRIS` quand l'option ne porte pas l'onduleur repris (raison : :func:`_raison_repris`,
    donc ``devis.raison_onduleur_repris_inadapte`` ou le repli de ``ventes``), puis ce que le devis prend ; ce
    dernier refusé par ``equipements.compatibilite_du_materiel`` ⇒ :data:`MESSAGE_DEVIS_PREND_REFUSE`, même sans
    repris. Repris imposé par la composition (il convient, ``ventes`` l'a chiffré) : aucune note. Lecture seule."""
    from apps.stock.selectors import get_produit_scoped

    from .electrique import entree_stockee
    from .equipements import compatibilite_du_materiel
    from .variantes import onduleur_designe_a_la_main, onduleur_non_repris_valide

    repris = None if onduleur_designe_a_la_main(calepinage) else entree_stockee(calepinage).get('onduleur_produit')
    # ACAL2052 (rejeu 26) — écarté dès la copie (``variantes._ecarter_l_onduleur_inadapte``) : sa raison, gardée.
    ecarte = None if repris not in (None, '') else onduleur_non_repris_valide(getattr(calepinage, 'resultat', None))
    absent = repris if repris not in (None, '') else (ecarte or {}).get('onduleur_produit')
    for o in options:
        o['onduleur_note'], o['onduleur_refuse'] = None, False
        if o['onduleur_produit'] in (None, ''):
            continue
        juge = (compatibilite_du_materiel(o['module_produit'], o['onduleur_produit'], calepinage.company)
                if o['module_produit'] not in (None, '') else {})
        verdict = juge.get('panneau_onduleur') or {}
        o['onduleur_refuse'] = verdict.get('statut') == 'incompatible'
        prend = (MESSAGE_DEVIS_PREND_REFUSE % (o['onduleur'], o['module'], (verdict.get('raisons') or [
            'couple refusé'])[0].rstrip('. ')) if o['onduleur_refuse'] else MESSAGE_DEVIS_PREND % o['onduleur'])
        if absent not in (None, '') and str(o['onduleur_produit']) != str(absent) and not (
                decision and decision.get('impose')):
            try:
                nom = getattr(get_produit_scoped(calepinage.company, int(absent)), 'nom', None)
            except (TypeError, ValueError):
                nom = None
            motif = (str(ecarte.get('raison') or '') if ecarte else '') or _raison_repris(
                calepinage, decision, brouillon=brouillon, sous_la_regle=sous_la_regle)
            o['onduleur_note'] = MESSAGE_NON_REPRIS % (nom or 'produit inconnu', motif.rstrip('. ')) + prend
        elif o['onduleur_refuse']:
            o['onduleur_note'] = prend


def _apercu_de_l_etape(calepinage, stockee):
    """L'aperçu du devis que ``GET entree-electrique/`` relit (une composition à blanc par lecture), ou ``None``
    sans onduleur repris ni écarté, sans composer. Caviardé (D-ACAL-106) : l'étape ne connaît pas les droits de
    lecture des devis, un brouillon que « Générer » ouvrirait ne sert rien."""
    from .variantes import onduleur_designe_a_la_main, onduleur_non_repris_valide

    ecarte = onduleur_non_repris_valide(getattr(calepinage, 'resultat', None))  # ACAL2052 (rejeu 26)
    if ecarte is None and ((stockee or {}).get('onduleur_produit') in (None, '')
                           or onduleur_designe_a_la_main(calepinage)):
        return None
    return _caviarder(*_apercu_complet(calepinage, None))


#: Rejeu 33 — posé pendant que la composition du devis DÉCIDE son onduleur (pose câblée, onduleur repris jugé,
#: génération, aperçu) : ce calcul ne lit jamais l'onduleur du devis qu'il est en train de choisir.
_ONDULEUR_EN_DECISION = ContextVar('onduleur_en_decision', default=False)


@contextmanager
def sans_onduleur_du_devis():
    """Rejeu 33 — le calcul qui décide l'onduleur du devis (décorateur ou ``with``) lit le matériel comme
    avant : :func:`onduleur_du_devis` y rend ``None``."""
    jeton = _ONDULEUR_EN_DECISION.set(True)
    try:
        yield
    finally:
        _ONDULEUR_EN_DECISION.reset(jeton)


def onduleur_du_devis(calepinage):
    """Rejeu 33 (fondateur : UN onduleur par calepinage, celui que le devis prendra, PARTOUT) — l'identifiant
    de l'onduleur que « Générer le devis » prendrait, lu sur la composition à blanc de l'aperçu
    (:func:`_apercu_complet`, ``source: composition``) quand elle n'en prend qu'UN ; sinon ``None`` (le calcul
    garde la conception) : onduleur désigné à la main (il garde la main, le devis le prend), brouillon déjà
    rendu (ses lignes, R29 f), devis lié, refus, deux options aux onduleurs différents, ou pendant la décision
    elle-même (:func:`sans_onduleur_du_devis`), calepinage sans société (copie en mémoire). Lecture seule ;
    gardé sur l'instance tant que la pose, l'entrée et le lead ne changent pas."""
    from .variantes import onduleur_designe_a_la_main

    if _ONDULEUR_EN_DECISION.get() or getattr(calepinage, 'pk', None) is None \
            or getattr(calepinage, 'company_id', None) is None or onduleur_designe_a_la_main(calepinage) \
            or getattr(calepinage, 'devis_id', None):  # lié : rendu ou refusé, jamais composé (_ordre_de_generation)
        return None
    cle = _cle_de_l_onduleur_du_devis(calepinage)
    garde = calepinage.__dict__.get('_onduleur_du_devis')
    if garde is not None and garde[0] == cle:
        return garde[1]
    range_ = _onduleur_range_pour_la_liste(calepinage, cle)
    if range_ is not None:  # liste des calepinages : l'onduleur rangé par la simulation, sans composer
        return range_[0]
    nom, lu = _onduleur_en_cache_pour_la_liste(calepinage, cle)
    if lu is not None:  # liste : déjà composé à un affichage précédent, rien de changé depuis
        return lu[0]
    reponse, _issue = _apercu_complet(calepinage, None, ids=True)
    pris = ({o.get('onduleur_produit') for o in reponse['options']}
            if reponse.get('source') == 'composition' else set())
    pris = pris.pop() if len(pris) == 1 and None not in pris else None
    calepinage.__dict__['_onduleur_du_devis'] = (cle, pris, reponse.get('source'))
    if nom is not None and reponse.get('source') != 'brouillon_existant':  # ses lignes changent sans l'empreinte
        cache_societe.set(calepinage.company_id, nom, [pris], DUREE_ONDULEUR_EN_CACHE_S)
    return pris


#: Durée du cache de la liste : borne ce que la clé ne voit pas (les « trous » de
#: :func:`_onduleur_range_pour_la_liste`, hors catalogue : réglages société, câblage, drapeau).
DUREE_ONDULEUR_EN_CACHE_S = 3600


def _onduleur_en_cache_pour_la_liste(calepinage, cle):
    """``(nom, lu)`` : sous le jugement de la LISTE seulement (la fiche compose à chaque lecture), l'onduleur
    qu'un affichage précédent a composé pour une ligne sans devis ni onduleur rangé. ``nom`` (clé PAR SOCIÉTÉ,
    ``core.cache``) porte la ligne, sa date d'écriture, :func:`_empreinte_des_entrees_onduleur` (pose, entrée, lead,
    marques, vivier) et l'empreinte du catalogue ENTIER, fiches techniques comprises
    (``ventes.conception.societe.empreinte_catalogue``, une lecture par page) : ce qui change y change la clé.
    ``lu`` : ``[identifiant]`` ou ``None`` ; jamais servi quand un brouillon réutilisable existe."""
    from .. import selectors
    from .devis_retenu import en_jugement_de_liste
    from .equipements import empreintes_du_materiel

    if not en_jugement_de_liste() or getattr(calepinage, 'company', None) is None:
        return None, None
    empreinte_du_catalogue = empreintes_du_materiel()[3]
    catalogue = selectors.lu_pour_la_page(
        ('catalogue_entier', calepinage.company_id), lambda: empreinte_du_catalogue(calepinage.company))
    etat = '|'.join((_empreinte_des_entrees_onduleur(calepinage, cle), catalogue, str(calepinage.updated_at)))
    nom = 'calepinage:onduleur_liste:%s:%s' % (calepinage.pk, hashlib.sha256(etat.encode('utf-8')).hexdigest())
    lu = cache_societe.get(calepinage.company_id, nom)
    return nom, None if lu is None or _brouillon_de_la_page(calepinage) else lu


#: R92-12 — l'onduleur du devis lié ne vaut que pour SON champ : la pose compte aujourd'hui un autre nombre de panneaux.
MESSAGE_DEVIS_LIE_D_UNE_AUTRE_TAILLE = (
    'onduleur du devis lié (« %s ») non proposé : le devis porte %d panneaux, la pose en compte %d')


def onduleur_du_calepinage_lie(calepinage):
    """R92-12 — ``(identifiant, phrase)`` : l'onduleur d'un calepinage LIÉ à son devis quand ni la désignation ni la
    conception du lead n'en donnent un. Avant « Générer le devis », il venait de la composition à blanc
    (:func:`onduleur_du_devis`), qui ne se rejoue plus une fois le devis lié : la carte Électrique repassait « à
    désigner » et les chaînes étaient perdues. Dans l'ordre :

    * l'onduleur CÂBLÉ par la dernière simulation (:data:`CLE_ONDULEUR_RETENU`), pour le même nombre de panneaux
      (``modules``) : si le devis en porte un autre, ``arbitrage_devis`` demande lequel garder, en montrant les deux ;
    * sinon celui du devis lié, quand son option retenue n'en porte qu'UN modèle, pour autant de panneaux que la pose.

    Toujours un produit ACTIF de la société. ``(None, phrase)`` : le devis compte un autre nombre de panneaux ;
    ``(None, None)`` : rien à proposer (pas de devis lié, onduleur désigné à la main, décision en cours). Lecture
    seule."""
    from .devis_retenu import conception_du_devis_lie
    from .electrique import CLE_SIMULATION
    from .equipements import _panneaux_poses, _produit_actif
    from .variantes import onduleur_designe_a_la_main

    if _ONDULEUR_EN_DECISION.get() or not getattr(calepinage, 'devis_id', None) \
            or getattr(calepinage, 'company_id', None) is None or onduleur_designe_a_la_main(calepinage):
        return None, None
    poses = _panneaux_poses(calepinage, None)
    if not poses:
        return None, None
    en_tete = (getattr(calepinage, 'resultat', None) or {}).get(CLE_SIMULATION)
    cable = en_tete.get(CLE_ONDULEUR_RETENU) if isinstance(en_tete, dict) else None
    if isinstance(cable, dict) and cable.get('modules') == poses:
        pris = _produit_actif(calepinage.company, cable.get('produit'), 'onduleur')
        if pris is not None:
            return pris, None
    devis = conception_du_devis_lie(calepinage) or {}
    portes = {ligne.get('produit'): ligne.get('designation') for ligne in devis.get('onduleurs') or ()}
    prevus = (devis.get('module') or {}).get('quantite')
    if len(portes) != 1 or None in portes or not prevus:
        return None, None
    (identifiant, nom), = portes.items()
    if prevus != poses:
        return None, MESSAGE_DEVIS_LIE_D_UNE_AUTRE_TAILLE % (nom, prevus, poses)
    return _produit_actif(calepinage.company, identifiant, 'onduleur'), None


#: Liste sans composition — la clé de ``resultat.simulation`` où la simulation range l'onduleur qu'elle a retenu :
#: ``{produit, nombre, devis, entrees, brouillon}`` (``devis`` : ce que :func:`onduleur_du_devis` a rendu,
#: ``entrees`` : :func:`_empreinte_des_entrees_onduleur`, ``brouillon`` : l'aperçu rendait un brouillon). ``modules`` :
#: le nombre de panneaux câblés sur lui, ``None`` pour une désignation du vendeur (elle vit dans l'entrée, et n'a plus
#: cours une fois retirée) ; lu par :func:`onduleur_du_calepinage_lie`. Pas de
#: provenance : personne ne la lit (celle du matériel reste dans ses blocs). Absente des résultats d'avant.
CLE_ONDULEUR_RETENU = 'onduleur_retenu'


def _cle_de_l_onduleur_du_devis(calepinage):
    """Ce qui décide l'onduleur du devis (la clé du mémo de :func:`onduleur_du_devis`) : pose, entrée, lead."""
    import json

    from .electrique import entree_stockee

    return json.dumps([getattr(calepinage, 'roof_layout', None), entree_stockee(calepinage),
                       getattr(calepinage, 'lead_id', None)], sort_keys=True, default=str)


def _empreinte_des_entrees_onduleur(calepinage, cle=None):
    """L'empreinte (sha256) rangée sous ``entrees`` : la clé du mémo (:func:`_cle_de_l_onduleur_du_devis`), plus ce
    que la composition lit du LEAD pour le matériel (``ventes.domain.taille.empreinte_du_lead_pour_le_materiel``, le
    lead par ``selectors.lead_lu`` : une requête pour toute la page de liste) et sa mise à la corbeille
    (``services.devis._lead_et_client`` refuse alors de composer : plus d'onduleur du devis), les marques épinglées
    de la société (``ventes.domain.catalogue.empreinte_des_marques_preferees``, une lecture par page) et le vivier
    onduleurs et batteries du catalogue (``empreinte_du_vivier_onduleurs_batteries`` : prix, archivage, stock
    batterie ; une lecture par page)."""
    from .. import selectors
    from .equipements import empreintes_du_materiel

    empreinte_des_marques, empreinte_du_vivier, empreinte_du_lead = empreintes_du_materiel()[:3]
    company, lead_id = getattr(calepinage, 'company', None), getattr(calepinage, 'lead_id', None)
    lead = selectors.lead_lu(company, lead_id) if company is not None and lead_id else None
    marques = None if company is None else selectors.lu_pour_la_page(
        ('marques_preferees', calepinage.company_id), lambda: empreinte_des_marques(company))
    vivier = None if company is None else selectors.lu_pour_la_page(
        ('vivier_onduleurs_batteries', calepinage.company_id), lambda: empreinte_du_vivier(company))
    cle = _cle_de_l_onduleur_du_devis(calepinage) if cle is None else cle
    corbeille = str(getattr(lead, 'is_deleted', None))
    return hashlib.sha256('|'.join((cle, str(empreinte_du_lead(lead)), corbeille, str(marques),
                                    str(vivier))).encode('utf-8')).hexdigest()


def onduleur_retenu_a_ranger(calepinage, conception, materiel, *substitutions):
    """``{CLE_ONDULEUR_RETENU: {...}}`` que l'en-tête de la simulation porte (``simulation.simuler_calepinage``, par
    l'écrivain unique), ou ``{}`` pour une évaluation à chaud (une substitution d'entrée, de pose ou de matériel :
    ce n'est pas le calepinage rangé). Ne compose JAMAIS : ``devis`` et ``entrees`` ne sont rangés que si le calcul a
    lu l'onduleur du devis (son mémo sur l'instance, même clé) ; sinon la liste compose comme avant."""
    if any(valeur is not None for valeur in substitutions) or getattr(calepinage, 'pk', None) is None:
        return {}
    from .equipements import _panneaux_poses
    from .variantes import onduleur_designe_a_la_main

    range_ = {'produit': ((materiel or {}).get('produits') or {}).get('onduleur'),
              'nombre': getattr(conception, 'nombre_onduleurs', None),
              'modules': None if onduleur_designe_a_la_main(calepinage) else _panneaux_poses(calepinage, None)}
    cle, garde = _cle_de_l_onduleur_du_devis(calepinage), calepinage.__dict__.get('_onduleur_du_devis')
    if garde is not None and garde[0] == cle:
        range_.update(devis=garde[1], entrees=_empreinte_des_entrees_onduleur(calepinage, cle),
                      brouillon=len(garde) > 2 and garde[2] == 'brouillon_existant')
    return {CLE_ONDULEUR_RETENU: range_}


def _onduleur_range_pour_la_liste(calepinage, cle):
    """``(identifiant,)`` : sous le jugement « simulation à jour » de la LISTE (``devis_retenu.jugement_de_liste``),
    l'onduleur du devis RANGÉ par la simulation, sans composer, quand ses entrées
    (:func:`_empreinte_des_entrees_onduleur` : pose, entrée électrique, colonnes du lead lues pour le matériel,
    marques épinglées, vivier onduleurs et batteries du catalogue) sont celles d'aujourd'hui, qu'aucun brouillon
    réutilisable n'était rangé ni n'existe
    (:func:`_brouillon_de_la_page`) et que l'onduleur rangé est encore ACTIF au catalogue (lu une fois par page) ;
    sinon ``None`` : la composition, comme avant.

    Trous restants — la liste ne les voit pas, seule la fiche (``GET resultat/``, la composition à chaque lecture) :
    * la FICHE TECHNIQUE d'un onduleur ou d'une batterie, et le catalogue des autres rôles (panneau, structure…) ;
    * la phase saisie d'un AUTRE calepinage ouvert du lead, lue quand le raccordement du lead est vide ou « inconnu »
      (``ventes.domain.taille.phase_du_calepinage``) ;
    * le câblage de la pose relu en base (``pose_pour_moteur.cablage_de_la_pose``), hors de la pose rangée ;
    * les réglages société autres que les marques (tarif, profil : ``conception.moteur.reglages_lus_sans_creer``) ;
    * le drapeau de déploiement ``USE_MOTEUR_CALEPINAGE`` (``creation_calepinage._arbitrage_du_calepinage``).
    Le reste de l'empreinte du jour (fiches techniques, réglages de simulation, site…) est toujours recalculé."""
    from .. import selectors
    from .devis_retenu import en_jugement_de_liste
    from .electrique import CLE_SIMULATION
    from .equipements import _produit_actif

    if not en_jugement_de_liste():
        return None
    en_tete = ((getattr(calepinage, 'resultat', None) or {}).get(CLE_SIMULATION) or {})
    range_ = en_tete.get(CLE_ONDULEUR_RETENU) if isinstance(en_tete, dict) else None
    if not isinstance(range_, dict) or range_.get('entrees') != _empreinte_des_entrees_onduleur(calepinage, cle) \
            or range_.get('brouillon', True) or _brouillon_de_la_page(calepinage):
        return None  # un brouillon réutilisable rangé ou apparu : la composition le tranche (propriété comprise)
    devis = range_.get('devis')
    if devis is not None and selectors.lu_pour_la_page(
            ('onduleur_actif', calepinage.company_id, devis),
            lambda: _produit_actif(calepinage.company, devis, 'onduleur')) is None:
        return None
    return (devis,)


def _brouillon_de_la_page(calepinage):
    """Vrai quand un brouillon ACTIF du lead porte l'empreinte de cette pose : la question de
    ``devis._brouillon_reutilisable`` (sa propriété exceptée : la composition la tranche), posée pour TOUS les
    leads de la page en UNE requête (``ventes.selectors_calepinage.brouillons_des_leads``)."""
    from .. import selectors
    from .equipements import brouillons_et_empreinte_de_pose

    brouillons_des_leads, layout_hash = brouillons_et_empreinte_de_pose()
    lead_id, company = getattr(calepinage, 'lead_id', None), getattr(calepinage, 'company', None)
    if not lead_id or company is None:
        return False
    leads = sorted({str(lead_id)} | {str(ligne.lead_id) for ligne in selectors.lignes_rangees_de_la_page(company)
                                     if getattr(ligne, 'lead_id', None)})
    lus = selectors.lu_pour_la_page(('brouillons_des_leads', calepinage.company_id),
                                    lambda: {'leads': leads, 'paires': brouillons_des_leads(company, leads)})
    if str(lead_id) not in lus['leads']:  # ligne hors de la page rangée : sa seule question
        lus = {'paires': brouillons_des_leads(company, [str(lead_id)])}
    empreinte = getattr(calepinage, 'layout_hash', None) or layout_hash(getattr(calepinage, 'roof_layout', None))
    return (str(lead_id), empreinte) in lus['paires']


def _onduleur_non_repris_servi(calepinage, stockee, reponse=False):
    """ACAL2052 — la clé ``onduleur_non_repris`` de ``GET entree-electrique/`` : ``[{option, libelle, note,
    refuse}]``, les notes de :func:`_noter_onduleurs` que l'aperçu du devis sert, relues à chaque GET (jamais un
    état de l'écran). ``[]`` sans onduleur repris (:func:`_apercu_de_l_etape`, lue ici si ``reponse`` n'est pas
    passée)."""
    reponse = _apercu_de_l_etape(calepinage, stockee) if reponse is False else reponse
    return [{'option': o.get('option'), 'libelle': o.get('libelle'), 'note': o['onduleur_note'],
             'refuse': bool(o.get('onduleur_refuse'))} for o in (reponse or {}).get('options') or ()
            if o.get('onduleur_note')]


def _onduleur_provenance(calepinage, materiel, reponse):
    """Rejeu 31 — d'où vient l'onduleur de la carte, dit comme le devis le dit : ``{produit_id, designation, mot}``
    ou ``None``. Repris de l'original et servi ⇒ :data:`MOT_ONDULEUR_REPRIS` (jamais « choisi à la main ») ;
    repris écarté, rien de désigné, et l'aperçu ne prend QU'UN onduleur ⇒ celui-là, :data:`MOT_ONDULEUR_CATALOGUE`
    (deux options aux onduleurs différents : ``None``) — rejeu 33 : la carte le sert alors aussi
    (``equipements.materiel_retenu``), le mot reste. Lecture seule : rien n'est désigné."""
    from .variantes import onduleur_non_repris_valide, onduleur_repris_valide

    resultat, servi = getattr(calepinage, 'resultat', None), (materiel or {}).get('onduleur') or {}
    repris = onduleur_repris_valide(resultat)
    if servi.get('produit_id') not in (None, ''):
        if repris and str(repris.get('onduleur_produit')) == str(servi['produit_id']):
            return {'produit_id': servi['produit_id'], 'designation': servi.get('designation'),
                    'mot': MOT_ONDULEUR_REPRIS}
        if servi.get('provenance') == 'explicite':
            return None
    pris = {o['onduleur'] for o in (reponse or {}).get('options') or () if o.get('onduleur')}
    if onduleur_non_repris_valide(resultat) is None or len(pris) != 1 or (
            servi and servi.get('designation') not in pris):
        return None
    return {'produit_id': None, 'designation': pris.pop(), 'mot': MOT_ONDULEUR_CATALOGUE}


def notes_onduleur_servies(calepinage, stockee, materiel):
    """Les notes de l'onduleur que ``GET entree-electrique/`` sert à côté de l'onduleur de la carte :
    ``onduleur_non_repris`` (:func:`_onduleur_non_repris_servi`), rejeu 31 ``onduleur_provenance``
    (:func:`_onduleur_provenance`) et, rejeu 29 (d), ``onduleur_raison`` — la phrase de
    ``equipements.raison_calibre_onduleur`` sur l'onduleur servi (celle que l'aperçu du devis sert sur le sien),
    sinon celle que l'aperçu sert sur l'onduleur de la provenance, ou ``None``. Une composition à blanc au plus."""
    from .equipements import raison_calibre_onduleur

    servi = (materiel or {}).get('onduleur') or {}
    reponse = _apercu_de_l_etape(calepinage, stockee)
    provenance = _onduleur_provenance(calepinage, materiel, reponse)
    raison = raison_calibre_onduleur(calepinage, servi.get('produit_id'), nom=servi.get('designation') or '')
    if not servi and provenance:
        raison = next((o.get('onduleur_raison') for o in reponse['options']
                       if o.get('onduleur') == provenance['designation'] and o.get('onduleur_raison')), raison)
    return {'onduleur_non_repris': _onduleur_non_repris_servi(calepinage, stockee, reponse),
            'onduleur_provenance': provenance, 'onduleur_raison': raison}


def _suit_les_designations(devis):
    """Le brouillon rendu est-il né sous la règle des désignations (lecture ``ventes``) ?"""
    from .devis import devis_suit_les_designations

    return devis_suit_les_designations(devis)


def _ecart_batterie(decision):
    """D-ACAL-164 — la phrase de la décision sur la batterie désignée (repli, ou « sans batterie »),
    LA MÊME que la génération met dans ``avertissements`` ; ``[]`` quand elle est chiffrée."""
    return ([{'champ': 'batterie.produit', 'message': decision['message']}]
            if decision and decision.get('message') else [])


def _role_de_ligne(ligne):
    """Lot 8 (B2) — le rôle d'une ligne déjà au devis, résolu comme le reste du code pour une ligne
    sans rôle figé (``ventes.domain.bordereau._boq_role_de_ligne``) : le rôle FIGÉ de la ligne, sinon
    le rôle déclaré de son produit, sinon les mots-clés de la désignation — le classifieur unique
    ``core.product_roles.role_effectif``, celui de ventes injecté (``ventes.selectors``)."""
    from core.product_roles import role_effectif

    from .equipements import classer_produit_nom

    declare = ligne.role_devis or getattr(getattr(ligne, 'produit', None), 'role_devis', None)
    return role_effectif(declare, None, ligne.designation or '', classer_nom=classer_produit_nom)[0]


def _specs_du_brouillon(devis):
    """Lane E9b — les lignes RÉELLES du brouillon que le bouton ouvrirait, à la forme des specs de
    composition que lit :func:`_materiel_par_option` (rôle, variante, désignation, produit) : on lit
    ce que le devis porte, rien n'est recomposé. Lot 8 (B2) — rôle résolu par :func:`_role_de_ligne`."""
    return [{'role_devis': _role_de_ligne(ligne), 'variante': ligne.variante or '',
             'designation': ligne.designation, 'produit': ligne.produit_id}
            for ligne in devis.lignes.select_related('produit').order_by('ordre', 'pk')]


#: Lot 8 (aperçu ≠ devis, 26/11) — le lead a un brouillon LIBRE né avant ce calepinage : « Générer »
#: ne compose pas, il pose la question R2-22 (``devis._brouillon_libre_choisi``) ; rattaché, ce brouillon
#: est resynchronisé (``reconcilier``, PV18 : les produits des lignes ne sont jamais re-choisis).
MESSAGE_BROUILLON_LIBRE = ('Ce lead a déjà le devis %s (brouillon), créé avant ce calepinage : rattaché à ce '
                           'calepinage, il garde les produits qu’il porte%s et ne prend que le compte de '
                           'panneaux et le scénario de la pose ; le matériel ci-dessus est celui d’un autre devis.')


def _phrase_brouillon_libre(reference, onduleurs):
    """Lot 8 (B2) — la phrase R2-22 ; l'onduleur n'est nommé que s'il est ÉTABLI sur les lignes
    (pompage, micro-onduleurs non reconnus, rôle introuvable : la phrase s'en tait)."""
    noms = ' / '.join(sorted({o for o in onduleurs if o}))
    return MESSAGE_BROUILLON_LIBRE % (reference, f' (onduleur « {noms} »)' if noms else '')


def _ecart_brouillon_libre(libre):
    """L'entrée ``ecarts`` R2-22 pour le brouillon libre que « Générer » proposera de rattacher (le
    plus récent, comme le 409 ``devis_existant``). Ce qu'il porte est lu sur SES lignes."""
    onduleurs = [o['onduleur'] for o in _materiel_par_option(_specs_du_brouillon(libre))]
    return {'champ': 'rattacher_devis',
            'message': _phrase_brouillon_libre(libre.reference or f'#{libre.pk}', onduleurs)}


#: Lot 8 (D-ACAL-106 « toujours aucun devis ni aucun prix ») — ce que dit l'aperçu à qui ne peut pas
#: LIRE un devis (``ventes.selectors_assistant.lit_les_devis``) : qu'un devis existe, jamais lequel
#: (ni référence, ni statut, ni montant, ni matériel lu sur ses lignes). Le motif est celui de la garde
#: de lecture des devis (``LectureVentes.message``).
MOTIF_LECTURE_VENTES = 'accès réservé aux rôles du module Ventes'
MESSAGE_DEVIS_EXISTANT_CAVIARDE = f'Un devis brouillon existe déjà pour ce calepinage ({MOTIF_LECTURE_VENTES}).'
MESSAGE_DEJA_RATTACHE_CAVIARDE = f'Ce calepinage est déjà rattaché à un devis ({MOTIF_LECTURE_VENTES}).'
MESSAGE_BROUILLON_LIBRE_CAVIARDE = ('Ce lead a déjà un devis brouillon, créé avant ce calepinage : '
                                    '« Générer le devis » proposera de lui rattacher ce calepinage '
                                    f'({MOTIF_LECTURE_VENTES}).')


def _caviarder(reponse, issue):
    """Lot 8 (D-ACAL-106) — la réponse pour un utilisateur SANS droit de lecture des devis. Pure.
    Mêmes clés ; ce qui décrit le calepinage (composition du catalogue, désignations) reste ; ce qui
    NOMME un devis part : brouillon rendu (ses lignes et sa référence), devis lié du refus « déjà
    rattaché », brouillon libre de la phrase R2-22."""
    from .devis import ISSUE_BROUILLON_LIBRE, ISSUE_DEJA_RATTACHE, ISSUE_RENDU

    if issue == ISSUE_RENDU:
        return {'options': [], 'ecarts': [], 'refus': MESSAGE_DEVIS_EXISTANT_CAVIARDE,
                'source': reponse['source'], 'reference': None}
    if issue == ISSUE_DEJA_RATTACHE:
        return dict(reponse, refus=MESSAGE_DEJA_RATTACHE_CAVIARDE, reference=None)
    if issue == ISSUE_BROUILLON_LIBRE:
        ecarts = [dict(e, message=MESSAGE_BROUILLON_LIBRE_CAVIARDE) if e.get('champ') == 'rattacher_devis' else e
                  for e in reponse['ecarts']]
        return dict(reponse, ecarts=ecarts, reference=None)
    return reponse


def apercu_materiel_du_devis(calepinage, surfaces=None, *, lit_les_devis=True):
    """``{options, ecarts, refus, source, reference}`` — voir :func:`_apercu_complet`. Lot 8
    (D-ACAL-106) — ``lit_les_devis`` (la vue passe ``ventes.selectors_assistant.lit_les_devis`` de
    l'utilisateur) : faux ⇒ :func:`_caviarder` ; vrai ⇒ la réponse complète, inchangée."""
    reponse, issue = _apercu_complet(calepinage, surfaces)
    return reponse if lit_les_devis else _caviarder(reponse, issue)


@sans_onduleur_du_devis()  # rejeu 33 : la composition décide l'onduleur, elle ne le relit pas
def _apercu_complet(calepinage, surfaces, *, ids=False):
    """``({options, ecarts, refus, source, reference}, issue)`` : par option, le module et l'onduleur que
    « Générer le devis » porterait, les désignations électriques qu'il ne portera pas (phrase et
    raison) ; ``refus`` = la phrase de la composition (ou de l'absence de toit, ou de la sélection
    de surfaces) quand rien ne se compose. Lane E9b — LES décisions de la génération :
    ``surfaces`` (les clés cochées, ``None`` = tout) passent par ``devis._layout_des_surfaces`` ;
    le brouillon que le bouton RENDRAIT (``devis._brouillon_rendu``) est lu sur ses lignes
    (``source: brouillon_existant`` + sa référence), sinon la composition à blanc
    (``source: composition``), sous des réglages lus sans être créés. Lot 8 (B1) — l'ORDRE est
    celui de la génération (``devis._ordre_de_generation``) : lié à un devis non réutilisable ⇒
    ``refus`` = le 409 que la génération rendrait ; brouillon libre ⇒ la phrase R2-22. N'écrit rien."""
    from .devis import (
        ISSUE_BROUILLON_LIBRE, ISSUE_DEJA_RATTACHE, ISSUE_RENDU, DevisRefuse, _brouillon_rendu,
        _brouillons_libres_anterieurs, _devis_lie_actif, _empreinte_generee, _exiger_layout,
        _layout_des_surfaces, _lead_et_client, _ordre_de_generation, _refus_deja_rattache,
    )
    from .equipements import composition_a_blanc

    from .devis import _batterie_designee, _onduleur_designe
    from .pose_pour_moteur import cablage_de_la_pose

    composer, AutoDevisError = composition_a_blanc()
    source, reference, libre, issue = 'composition', None, None, None
    journal = {}
    company = calepinage.company
    try:
        layout = _layout_des_surfaces(_exiger_layout(calepinage), surfaces)
        lead, _client = _lead_et_client(calepinage)
        lie = _devis_lie_actif(calepinage)
        rendu = _brouillon_rendu(calepinage, company, lead, _empreinte_generee(calepinage, layout), lie=lie)
        issue, retenu = _ordre_de_generation(lie, rendu, lambda: (
            _brouillons_libres_anterieurs(calepinage, company, lead) if lead is not None else []))
        if issue == ISSUE_DEJA_RATTACHE:
            raise _refus_deja_rattache(retenu)
        if issue == ISSUE_RENDU:
            source, reference = 'brouillon_existant', retenu.reference
            specs = _specs_du_brouillon(retenu)
        else:
            specs = composer(layout=layout, company=company, lead=lead,
                             onduleur_designe=_onduleur_designe(calepinage), journal=journal,
                             batterie_designee=_batterie_designee(calepinage),
                             pose_cablee=cablage_de_la_pose(company, calepinage.pk, layout))
            if issue == ISSUE_BROUILLON_LIBRE:
                libre = _ecart_brouillon_libre(retenu[0])
    except (AutoDevisError, DevisRefuse) as refus:
        return {'options': [], 'ecarts': [], 'refus': getattr(refus, 'message', None) or str(refus),
                'source': None, 'reference': None}, issue
    options = _materiel_par_option(specs)
    if ids:  # rejeu 33 : :func:`onduleur_du_devis` ne lit que l'onduleur pris (ni écarts, ni notes, ni raisons)
        return {'options': options, 'source': source}, issue
    sous_la_regle = source == 'brouillon_existant' and _suit_les_designations(retenu)
    ecarts = (_ecarts(calepinage, options, journal.get('onduleur_designe'), brouillon=source == 'brouillon_existant',
                      sous_la_regle=sous_la_regle, layout=layout)
              + ([libre] if libre else []) + _ecart_batterie(journal.get('batterie_designee'))
              + [{'champ': 'batterie_souhaitee', 'message': m}  # P93-07 : demandée sur la fiche, non proposée
                 for m in (journal.get('batterie_non_proposee'),) if m]
              + [{'champ': 'geometry.tiltDeg', 'message': m} for m in journal.get('suppositions_toit') or ()])
    _noter_onduleurs(calepinage, options, journal.get('onduleur_designe'), brouillon=source == 'brouillon_existant',
                     sous_la_regle=sous_la_regle)
    from .equipements import raison_calibre_onduleur  # rejeu 29 (d) : la raison que l'étape Électrique dit aussi

    for option in options:
        option['onduleur_raison'] = raison_calibre_onduleur(calepinage, option['onduleur_produit'],
                                                            nom=option['onduleur'] or '')
        option.pop('module_produit')
        option.pop('onduleur_produit')
    return {'options': options, 'ecarts': ecarts, 'refus': None, 'source': source, 'reference': reference}, issue
