"""J1 (lot 93) — un BROUILLON chiffre-t-il le nombre de panneaux de la pose qu'il porte ?

Deux règles laissent des panneaux au-dessous de la pose sans rien écrire : une quantité tapée à la main n'est jamais
remplacée (QJR60, décision D12), et un devis dont les deux options ont chacune leur nombre prend la pose pour PLAFOND,
aucune option n'est augmentée (L-2OPT). Le devis gardait pourtant l'empreinte de la pose, et « à jour » ne comparait que
les empreintes : 10 et 12 panneaux chiffrés pour 23 posés se disaient « Devis à jour ». Ici : l'écart, la phrase qui le
dit, et le refus de la mise à jour CONFIRMÉE à l'écran. Un devis sorti du brouillon garde son verdict. Lecture seule,
aucun prix."""

CODE_QUANTITE = 'quantite_a_corriger'

ECART_DE_COMPTE = 'Ce devis chiffre %s, le calepinage en pose %d.'
QUANTITE_SAISIE = (' La quantité de « %s » a été saisie à la main et la mise à jour ne la remplace pas : corrigez le '
                   'champ « Quantité » de cette ligne dans le devis, ou la pose.')
OPTIONS_SOUS_LA_POSE = (" Chaque option a son nombre de panneaux et la mise à jour n'en augmente aucune : corrigez "
                        "dans le devis le champ « Quantité » de la ligne de panneaux de l'option à suivre, ou la pose.")
RIEN_ECRIT = " Rien n'a été écrit."


def ecart_de_compte(devis, layout=None):
    """``{'poses', 'chiffres', 'saisies', 'sous_la_pose'}`` quand aucune option du BROUILLON ne chiffre les panneaux
    posés (``layout`` : le document à appliquer, sinon celui du devis), ``None`` sinon : la règle de la péremption et de
    la page du client (``comptes_panneaux_valides``). ``chiffres`` : le compte ``(sans, avec)``. ``saisies`` : les
    lignes de panneaux à quantité tapée. ``sous_la_pose`` : deux options, chacune à son nombre, au-dessous de la pose ;
    la mise à jour n'y changerait rien. Le pompage a sa règle (``ecart_agricole``)."""
    if (getattr(devis, 'statut', None) != 'brouillon' or getattr(devis, 'mode_installation', None) == 'agricole'):
        return None
    from apps.ventes.quote_engine.builder import _compte_du_layout

    from .catalogue import _is_panel
    from .dimensionnement_devis import comptes_panneaux_valides
    from .lignes import _classe_ligne, _lignes_produit

    poses = _compte_du_layout(getattr(devis, 'roof_layout', None) if layout is None else layout)
    if not poses:
        return None
    sans, avec = (max(comptes_panneaux_valides(devis, option), default=0) for option in ('sans', 'avec'))
    if not (sans or avec) or poses in (sans, avec):
        return None
    lignes = [li for li in _lignes_produit(devis) if _classe_ligne(li, _is_panel)]
    return {'poses': poses, 'chiffres': (sans, avec),
            'saisies': [li.designation or '' for li in lignes if getattr(li, 'quantite_manuelle', False)],
            'sous_la_pose': any(getattr(li, 'variante', '') for li in lignes) and max(sans, avec) < poses}


def se_corrige_seul(devis):
    """La mise à jour peut-elle fermer l'écart de ce brouillon (à empreinte égale) ? Faux sans écart."""
    ecart = ecart_de_compte(devis)
    return bool(ecart) and not ecart['sous_la_pose']


def phrase_de_l_ecart(ecart):
    """La phrase de l'écart, avec le champ à corriger quand la mise à jour ne peut pas suivre ; ``None`` sans écart."""
    if not ecart:
        return None
    sans, avec = ecart['chiffres']
    comptes = ('%d panneaux' % (sans or avec) if sans == avec or not (sans and avec)
               else '%d panneaux sans batterie et %d avec' % (sans, avec))
    dit = ECART_DE_COMPTE % (comptes, ecart['poses'])
    if ecart['sous_la_pose']:
        return dit + OPTIONS_SOUS_LA_POSE
    return dit + (QUANTITE_SAISIE % ' », « '.join(ecart['saisies']) if ecart['saisies'] else '')


def refus_de_compte(devis, layout):
    """Le refus que la mise à jour confirmée oppose quand le devis ne peut pas suivre la pose (forme de
    ``refus_confirmation``), ou ``None``. Se lit APRÈS la mise à jour jouée : ce qui pouvait suivre a suivi."""
    ecart = ecart_de_compte(devis, layout)
    if not ecart or not (ecart['saisies'] or ecart['sous_la_pose']):
        return None
    return {'code': CODE_QUANTITE, 'detail': phrase_de_l_ecart(ecart) + RIEN_ECRIT, 'bloquants': [],
            'derogation_possible': False}


def exiger_le_compte(devis, layout, *, confirme):
    """Lève le 409 de :func:`refus_de_compte` DANS la transaction de l'appelant. Seulement pour la mise à jour
    confirmée sur son aperçu (``confirme``), version suivante d'un devis envoyé comprise : le refus la défait
    (L93F-7, D-ACAL-402). Les autres chemins gardent leur avertissement (ACAL100), et le devis n'y est plus dit à
    jour."""
    if not confirme:
        return
    from apps.ventes.models import Devis

    from .resynchronisation import SyncLayoutError

    refus = refus_de_compte(Devis.objects.get(pk=devis.pk), layout)
    if refus is not None:
        erreur = SyncLayoutError(refus['detail'], code=CODE_QUANTITE)
        erreur.passe_outre = {'detail': refus['detail'], 'code': CODE_QUANTITE}
        raise erreur


def options_sous_la_pose(devis, layout):
    """R5 — le BROUILLON dont une option chiffre moins de panneaux que ``layout`` n'en pose : ``{'poses', 'sans',
    'avec', 'deux_options', 'saisie', 'refuse'}``, ``None`` sinon. Une option sans panneau n'est pas une option.
    ``refuse`` : la mise à jour confirmée le refuserait (:func:`refus_de_compte`). Le pompage n'est pas concerné."""
    if getattr(devis, 'statut', None) != 'brouillon' or getattr(devis, 'mode_installation', None) == 'agricole':
        return None
    from apps.ventes.quote_engine.builder import _compte_du_layout

    from .catalogue import _is_panel
    from .dimensionnement_devis import comptes_panneaux_valides
    from .lignes import _classe_ligne, _lignes_produit

    poses = _compte_du_layout(layout)
    sans, avec = (max(comptes_panneaux_valides(devis, option), default=0) for option in ('sans', 'avec'))
    if not any(0 < compte < poses for compte in (sans, avec)):
        return None
    lignes = [li for li in _lignes_produit(devis) if _classe_ligne(li, _is_panel)]
    return {'poses': poses, 'sans': sans, 'avec': avec,
            'deux_options': any(getattr(li, 'variante', '') for li in lignes),
            'saisie': any(getattr(li, 'quantite_manuelle', False) for li in lignes),
            'refuse': refus_de_compte(devis, layout) is not None}
