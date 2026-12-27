"""D-ACAL-322 (lot 90) — « Quel matériel garder ? » sur un dossier de POMPAGE : la pompe et le variateur.

Un pompage n'a ni onduleur ni batterie : l'arbitrage (``services.arbitrage_devis``) n'en compare aucun et compare à
la place la pompe et le variateur du devis à ceux du dernier dimensionnement rangé (``resultat['pompage_dernier']``).
La mise à jour du devis ne touche jamais ces deux lignes (``ventes.domain.pompage_resync``) : le choix est donc NOTÉ
(``choisi``), et le geste dit ce qui reste à faire. Aucun prix.
"""
from __future__ import annotations

#: Rôle de pompage du produit (``stock.selectors.role_pompage_produit``) → élément de l'arbitrage.
ELEMENTS = {'pompe': 'pompe', 'variateur_pompage': 'variateur'}
#: Le choix du variateur, lié aux DEUX produits vus : l'un des deux change, la question se repose.
CLE_CHOIX = 'pompage_choix'

GESTE_POMPE = ('« Garder le devis » : relancez ensuite le calcul de pompage, il sera fait avec la pompe du devis. '
               '« Garder le calepinage » ne change pas le devis : remplacez-y la pompe à la main.')
GESTE_VARIATEUR = ('« Garder le devis » : le contrôle des chaînes reste fait avec le variateur '
                   'du calcul. « Garder le calepinage » ne change pas le devis : remplacez-y le variateur à la main.')
GESTE_A_LA_MAIN = ('Le devis ne porte pas un seul article du catalogue ici : corrigez la ligne dans le devis, ou '
                   'gardez le calepinage.')


def lignes_du_pompage(devis):
    """Les lignes de pompe et de variateur que le devis compte ; ``None`` quand ce n'est pas un pompage (marché
    agricole, ou un devis qui vend une pompe)."""
    from apps.stock.selectors import role_pompage_produit

    lues = []
    for ligne in (devis.lignes.filter(produit_id__isnull=False).exclude(variante='avec')
                  .select_related('produit', 'produit__categorie').order_by('ordre', 'pk')):
        element = ELEMENTS.get(role_pompage_produit(ligne.produit)) if ligne.compte_dans_totaux else None
        if element:
            lues.append({'pk': ligne.pk, 'element': element, 'role': element, 'variante': '',
                         'produit': ligne.produit_id, 'designation': ligne.designation or ligne.produit.nom,
                         'quantite': ligne.quantite})
    pompage = devis.mode_installation == 'agricole' or any(ligne['element'] == 'pompe' for ligne in lues)
    return lues if pompage else None


def retenus_du_pompage(calepinage, lignes):
    """La pompe et le variateur du dernier dimensionnement rangé ; ``{}`` sans dimensionnement. Un devis SANS pompe
    garde celle du client : rien n'est comparé. Le nombre n'est pas établi par le calcul."""
    dernier = (calepinage.resultat if isinstance(calepinage.resultat, dict) else {}).get('pompage_dernier')
    retenus = {}
    for element in ELEMENTS.values():
        bloc = (dernier if isinstance(dernier, dict) else {}).get(element)
        if isinstance(bloc, dict) and bloc.get('produit') and (
                element != 'pompe' or any(ligne['element'] == 'pompe' for ligne in lignes)):
            retenus[element] = {'produit': bloc['produit'], 'designation': bloc.get('nom') or '', 'quantite': None}
    return retenus


def reprise(element, unique):
    """``(reprise_possible, geste)`` d'une pompe ou d'un variateur."""
    if not unique:
        return False, GESTE_A_LA_MAIN
    return True, GESTE_POMPE if element == 'pompe' else GESTE_VARIATEUR


def _produits(ecart):
    return {cote: (ecart[cote] or {}).get('produit') for cote in ('devis', 'calepinage')}


def avec_le_choix(calepinage, ecarts):
    """Chaque écart de pompe ou de variateur avec ``choisi`` : le côté déjà gardé, ``None`` tant que rien ne l'est.
    La pompe : le choix du panneau de pompage (``pompe_gardee``), une seule réponse pour les deux écrans."""
    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    pompe = (resultat.get('pompage_saisie') or {}).get('pompe_gardee')
    note = (resultat.get(CLE_CHOIX) or {}).get('variateur') or {}
    choisis = {'pompe': {'devis': 'devis', 'calcul': 'calepinage'}.get(pompe)}
    rendus = []
    for ecart in ecarts:
        if ecart['element'] == 'variateur':
            choisis['variateur'] = note.get('garde') if note.get('produits') == _produits(ecart) else None
        rendus.append({**ecart, 'choisi': choisis[ecart['element']]} if ecart['element'] in choisis else ecart)
    return rendus


def ranger_le_choix(calepinage, ecarts, choix):
    """Range le côté gardé pour la pompe et le variateur ; aucune ligne du devis n'est écrite. Rend vrai quand un
    choix a été noté."""
    from .resultat import modifier_resultat

    notes = {ecart['element']: ecart for ecart in ecarts if ecart['element'] in ELEMENTS.values() and (
        ecart['reprise_possible'] or choix[ecart['element']] != 'devis')}
    if not notes:
        return False

    def _poser(resultat):
        if 'pompe' in notes:
            resultat['pompage_saisie'] = dict(resultat.get('pompage_saisie') or {}, pompe_gardee=(
                'devis' if choix['pompe'] == 'devis' else 'calcul'))
        if 'variateur' in notes:
            resultat[CLE_CHOIX] = {'variateur': {'garde': choix['variateur'],
                                                 'produits': _produits(notes['variateur'])}}

    modifier_resultat(calepinage, _poser)
    return True
