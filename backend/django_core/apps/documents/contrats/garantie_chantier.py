"""La garantie de POSE du chantier, écrite depuis les garanties d'un acte.

Une ligne du certificat (ou du contrat) n'écrit que SA garantie : l'écran
renvoie toutes les lignes, seule une durée de pose réellement CHANGÉE va au
chantier. L'état d'avant la première saisie est gardé sur le contrat
(``preuve``) : « Rétablir » y ramène le chantier, et le contrat quand la
saisie venait du certificat.
"""
from . import types as T

#: Clé de ``ActeContractuel.preuve`` du CONTRAT. ``pose`` : ce que portait le
#: chantier (None = rien) ; ``posee`` : ce que l'acte y a écrit ; ``lignes`` :
#: les garanties que le contrat portait avant celles du certificat.
CLE_AVANT = 'garanties_avant'


def duree_de_pose(lignes):
    """Les mois de la ligne ``installation`` d'une liste de garanties, ou
    None (ligne absente, durée non chiffrée)."""
    for g in lignes or []:
        if isinstance(g, dict) and g.get('cle') == 'installation':
            mois = g.get('duree_mois')
            return mois if isinstance(mois, int) and mois > 0 else None
    return None


def _garder(contrat, avant):
    preuve = {k: v for k, v in (contrat.preuve or {}).items() if k != CLE_AVANT}
    if avant:
        preuve[CLE_AVANT] = avant
    if preuve != (contrat.preuve or {}):
        contrat.preuve = preuve
        contrat.save(update_fields=['preuve', 'updated_at'])


def poser(contrat, lignes, affichees):
    """La durée de pose de ``lignes`` va au chantier (lu par le SAV et par
    ``contenu._garantie_installation``) si elle n'est plus celle que l'écran
    montrait (``affichees``). ``affichees`` à None : l'émission, qui n'est
    pas une saisie — rien à « Rétablir »."""
    mois = duree_de_pose(lignes)
    if mois is None or mois == duree_de_pose(affichees):
        return
    from apps.installations import services_garantie
    chantier = contrat.chantier
    ancienne = chantier.garantie_installation_mois
    if services_garantie.poser_garantie_installation_mois(
            contrat.company_id, contrat.chantier_id, mois):
        chantier.garantie_installation_mois = mois
        if affichees is None:
            return
        avant = dict((contrat.preuve or {}).get(CLE_AVANT) or {})
        # Changée entre-temps sur la fiche du chantier : c'est elle, l'avant.
        if avant.get('posee') != ancienne or 'pose' not in avant:
            avant['pose'] = ancienne
        _garder(contrat, dict(avant, posee=mois))


def garder_les_lignes(contrat):
    """Avant que le certificat n'écrive ses lignes sur le contrat."""
    avant = dict((contrat.preuve or {}).get(CLE_AVANT) or {})
    if 'lignes' not in avant:
        _garder(contrat, dict(
            avant, lignes=(contrat.surcharges or {}).get('garanties')))


def oublier_les_lignes(contrat):
    """Le contrat vient de régler lui-même ses garanties : « Rétablir » sur
    le certificat ne les défait plus."""
    avant = dict((contrat.preuve or {}).get(CLE_AVANT) or {})
    if avant.pop('lignes', T) is not T:
        _garder(contrat, avant)


def retablir(contrat, *, lignes=False):
    """« Rétablir » : le chantier retrouve sa durée de pose d'avant la saisie
    (une durée changée depuis sur sa fiche reste) ; ``lignes`` — demandé sur
    le certificat — le contrat retrouve aussi ses garanties d'avant."""
    avant = (contrat.preuve or {}).get(CLE_AVANT) or {}
    if lignes and 'lignes' not in avant:
        return
    if lignes:
        surcharges = dict(contrat.surcharges or {})
        surcharges.pop('garanties', None)
        if avant['lignes'] is not None:
            surcharges['garanties'] = avant['lignes']
        contrat.surcharges = surcharges
        contrat.save(update_fields=['surcharges', 'updated_at'])
    if 'pose' in avant:
        from apps.installations import services_garantie
        if services_garantie.retablir_garantie_installation_mois(
                contrat.company_id, contrat.chantier_id,
                avant.get('posee'), avant['pose']):
            contrat.chantier.garantie_installation_mois = avant['pose']
    _garder(contrat, None)
