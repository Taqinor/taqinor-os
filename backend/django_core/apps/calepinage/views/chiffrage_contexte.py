"""ACAL993 — le bloc ``chiffrage`` du contexte de conception.

Les grandeurs que le client lira sur son devis (kWc, production année 1,
économie année 1 et son option), lues par LA porte de ventes
(``apps.ventes.services.chiffrer_conception``, contrat
``apps/ventes/contract_samples/chiffrage_conception.json``) : aucun calcul de
production ni d'argent ici. Servi à l'OUVERTURE de l'atelier
(``design-context``), jamais à chaque geste. Sans lead : ``non_servi`` et son
motif ; une erreur du moteur : ``indisponible`` (la porte ne lève jamais).
Avec ``?devis=<B>`` (ACON80), le chiffrage lit le devis ET le document de la
VARIANTE servie, jamais ceux du calepinage de base.
"""
import copy


#: D-ACAL-106 — le motif d'un montant retenu pour un lecteur sans devis.
MOTIF_SANS_DEVIS = "montant réservé aux comptes qui lisent les devis"


def avec_chiffrage(contexte, calepinage, user=None):
    """Le contexte de conception + ``chiffrage`` ; les clés existantes intactes.

    D-ACAL-106 — un lecteur SANS ``ventes_voir`` (le Technicien qui fait le
    relevé) ne reçoit aucun montant : l'économie en MAD est ``non_servi``
    (motif dans ``omissions``) et la facture du lead est ``null`` — mêmes
    formes que le contrat sert déjà sans facture.
    """
    from apps.ventes.services import chiffrer_conception

    servi = dict(contexte, chiffrage=chiffrer_conception(
        calepinage=_conception_servie(contexte, calepinage),
        company=getattr(calepinage, 'company', None)))
    servi = servi if _lit_les_devis(user) else _sans_montants(servi)
    from ..services.pret_a_envoyer import lead_refuse_le_devis

    requis = lead_refuse_le_devis(calepinage)
    servi['devis_agricole_requis'] = requis
    servi, pompe, servi['devis_pompage'] = _devis_agricole_du_lead(servi, calepinage, requis)
    servi['pompe_devis'] = pompe if _nomme_les_devis(user) else None
    # La saisie du dernier pompage enregistré : le panneau la recharge.
    servi['pompage_saisie'] = _saisie_du_pompage(getattr(calepinage, 'resultat', None))
    servi['permissions'] = _droits(user)
    servi = _avec_archive(servi, calepinage)
    return servi if _nomme_les_devis(user) else _sans_devis_nomme(servi)


def _avec_archive(contexte, calepinage):
    """La clé ``archive`` (toujours servie). Un calepinage ARCHIVÉ s'ouvre en
    lecture seule avec le motif que l'écriture rendrait (409) : on le lit à
    l'ouverture, pas après avoir dessiné. Personne ne passe outre : le geste
    est « Restaurer »."""
    from ..services.archivage import MESSAGE_ARCHIVE, est_archive

    if not est_archive(calepinage):
        return dict(contexte, archive=False)
    servi = dict(contexte, archive=True, modifiable=False,
                 raison_lecture_seule=MESSAGE_ARCHIVE, revision_possible=False)
    entete = contexte.get('calepinage')
    lie = entete.get('devis_lie') if isinstance(entete, dict) else None
    if isinstance(lie, dict) and 'conception_franchissable' in lie:
        servi['calepinage'] = dict(
            entete, devis_lie=dict(lie, conception_franchissable=False))
    return servi


def _saisie_du_pompage(resultat):
    """La saisie rangée avec le dernier dimensionnement. Un calcul rangé AVANT que la
    saisie le soit rend ses propres entrées : le panneau montre ce que le rapport
    imprime. ``None`` sans dimensionnement."""
    resultat = resultat if isinstance(resultat, dict) else {}
    saisie = resultat.get('pompage_saisie')
    if isinstance(saisie, dict):
        return saisie
    dernier = resultat.get('pompage_dernier')
    entrees = dernier.get('entrees') if isinstance(dernier, dict) else None
    if not isinstance(entrees, dict):
        return None
    return {cle: valeur for cle, valeur in entrees.items()
            if valeur not in (None, '', [])} or None


def _devis_agricole_du_lead(contexte, calepinage, requis):
    """``(contexte, pompe, devis_pompage)`` d'un calepinage de pompage. ``pompe`` :
    ``{devis: {id, reference}, produit, designation, pompe_kw}`` ou ``None`` (lue
    par le sélecteur de ventes, aucun prix). Quand le lead exige le devis
    agricole mais que la conception rangée ne le dit pas encore,
    ``cible.devis_agricole`` est complété : l'atelier ouvre le devis existant.
    ``devis_pompage`` (P99-15) : ``{panneaux, brouillon, variateur, lie}`` de CE devis, pour dire l'écart
    avec la pose ; aucune référence, donc servi à tous."""
    if requis is None:
        requis = (contexte.get('chiffrage') or {}).get('marche') == 'agricole'
    if not requis:
        return contexte, None, None
    from apps.ventes.selectors_calepinage import cible_du_devis_agricole_du_lead
    from apps.ventes.selectors_pompage import etat_du_devis_agricole

    company = getattr(calepinage, 'company', None)
    lu = cible_du_devis_agricole_du_lead(getattr(calepinage, 'lead_id', None), company)
    if not lu:
        return contexte, None, None
    cible = contexte.get('cible')
    if isinstance(cible, dict) and cible.get('devis_agricole') is None:
        contexte = dict(contexte, cible=dict(cible, devis_agricole=lu['devis']))
    pompe = lu.get('pompe')
    etat = etat_du_devis_agricole(lu['devis']['id'], company)
    return contexte, dict(pompe, devis=lu['devis']) if pompe else None, etat and {
        'panneaux': lu['panneaux'], **etat,
        'lie': getattr(calepinage, 'devis_id', None) == lu['devis']['id']}


def _nomme_les_devis(user):
    """Lot 8, relecture finale (D-ACAL-106) — LA garde qui décide si un devis peut être NOMMÉ à ce
    lecteur : ``services.devis.lit_les_devis``, celle que la vue passe à ``devis_apercu._caviarder``."""
    from ..services.devis import lit_les_devis

    return user is None or lit_les_devis(user)


def _sans_devis_nomme(contexte):
    """``cible.devis_agricole`` (``{id, reference}``, ACAL1268) devient ``{id: null, reference: null}`` :
    l'écran dit qu'un devis agricole existe, sans le nommer ni le lier ; le champ de panneaux repris du
    devis reste (la pose en a besoin). Sans devis agricole (``null``) : inchangé."""
    cible = contexte.get('cible')
    if not isinstance(cible, dict) or cible.get('devis_agricole') is None:
        return contexte
    return dict(contexte, cible=dict(cible, devis_agricole={'id': None, 'reference': None}))


def _droits(user):
    """Ce que CE compte peut faire ici — les codes que ``permissions.py`` vérifie
    à l'écriture. L'atelier s'ouvre en lecture seule sans ``peut_modifier``, au
    lieu de laisser dessiner puis de refuser l'enregistrement (403)."""
    from core.permissions import _user_has_or_legacy

    from ..permissions import CAL_GERER, CAL_RELEVE

    gere = user is None or _user_has_or_legacy(user, CAL_GERER)
    return {'peut_modifier': gere,
            'peut_relever': gere or _user_has_or_legacy(user, CAL_RELEVE)}


def _lit_les_devis(user):
    from core.permissions import _user_has_or_legacy

    return user is None or _user_has_or_legacy(user, 'ventes_voir')


def _sans_montants(contexte):
    chiffrage = dict(contexte.get('chiffrage') or {})
    if 'economie_annee1_mad' in chiffrage:
        chiffrage['economie_annee1_mad'] = {
            'valeur': None, 'unite': 'MAD', 'source': None,
            'etat': 'non_servi', 'option': None}
        omissions = [o for o in chiffrage.get('omissions') or []
                     if o.get('grandeur') != 'economie_annee1_mad']
        chiffrage['omissions'] = omissions + [
            {'grandeur': 'economie_annee1_mad', 'motif': MOTIF_SANS_DEVIS}]
    servi = dict(contexte, chiffrage=chiffrage)
    conso = contexte.get('consommation_lead')
    if isinstance(conso, dict) and 'facture_mensuelle_mad' in conso:
        servi['consommation_lead'] = dict(conso, facture_mensuelle_mad=None)
    return servi


def _conception_servie(contexte, calepinage):
    """Le calepinage tel que le contexte le sert : sa variante (devis et
    document) quand ``contexte['variante']`` est posée, sinon lui-même.
    Copie en mémoire, jamais enregistrée."""
    variante = contexte.get('variante')
    if not variante:
        return calepinage
    servi = copy.copy(calepinage)
    servi.devis_id = variante.get('devis')
    servi.roof_layout = (contexte.get('geometrie') or {}).get(
        'roof_layout', calepinage.roof_layout)
    return servi
