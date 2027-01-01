"""Validateurs des champs de ``Lead``, sortis de ``models.py`` (L5F-052).

Corps inchangés ; ``apps.crm.models`` les ré-exporte (les migrations les
désignent par ``apps.crm.models.valider_*``). Aucun modèle n'est importé ici.
"""


def _valider_entiers_distincts(valeur, borne_max, message):
    from django.core.exceptions import ValidationError
    if valeur in (None, []):
        return
    if not isinstance(valeur, list):
        raise ValidationError(message)
    for x in valeur:
        if isinstance(x, bool) or not isinstance(x, int) \
                or not 1 <= x <= borne_max:
            raise ValidationError(message)
    if len(set(valeur)) != len(valeur):
        raise ValidationError(message)


def valider_jours_ouverture(valeur):
    """CIQ401 — ``Lead.jours_ouverture`` : entiers 1 (lundi) à 7 (dimanche),
    distincts. Vide = question pas encore posée."""
    _valider_entiers_distincts(
        valeur, 7, "« Jours d'ouverture » : une liste de jours distincts, "
        'chacun entre 1 (lundi) et 7 (dimanche).')


def valider_fermeture_mois(valeur):
    """CIQ401 — ``Lead.fermeture_mois`` : entiers 1-12 distincts."""
    _valider_entiers_distincts(
        valeur, 12, '« Mois de fermeture » : une liste de mois distincts, '
        'chacun entre 1 et 12.')


#: CIQ401 (contrat CIQ1 ``lead_pro.json``) — vocabulaire de la provenance
#: d'un relevé mensuel de consommation.
RELEVE_CONSO_SOURCES = ('declare', 'lu_sur_facture', 'ocr_confirme')

#: Clés d'un mois du relevé (toutes facultatives sauf ``mois`` et ``kwh``).
RELEVE_CONSO_CLES_MOIS = (
    'mois', 'kwh', 'kwh_pointe', 'kwh_pleines', 'kwh_creuses',
    'puissance_atteinte_kva', 'cos_phi')


def valider_releve_conso(valeur):
    """CIQ401 — ``Lead.releve_conso`` = {mois: [{mois 'AAAA-MM', kwh ≥ 0,
    registres MT facultatifs ≥ 0, cos_phi facultatif}], source}.

    Au plus 12 mois DISTINCTS (les 12 factures ne sont jamais exigées,
    W5-VB-07 : un seul mois est une réponse valable).
    """
    import re
    from decimal import Decimal, InvalidOperation
    from django.core.exceptions import ValidationError
    if valeur is None:
        return
    message = ('« Relevé de consommation » : au plus 12 mois distincts '
               '(AAAA-MM), chacun avec des kWh positifs ou nuls.')
    if not isinstance(valeur, dict):
        raise ValidationError(message)
    if set(valeur) - {'mois', 'source'}:
        raise ValidationError(message)
    source = valeur.get('source')
    if source is not None and source not in RELEVE_CONSO_SOURCES:
        raise ValidationError(message)
    mois = valeur.get('mois')
    if not isinstance(mois, list) or len(mois) > 12:
        raise ValidationError(message)
    vus = set()
    for ligne in mois:
        if not isinstance(ligne, dict) or set(ligne) - set(
                RELEVE_CONSO_CLES_MOIS):
            raise ValidationError(message)
        cle = ligne.get('mois')
        if not isinstance(cle, str) or not re.fullmatch(
                r'\d{4}-(0[1-9]|1[0-2])', cle) or cle in vus:
            raise ValidationError(message)
        vus.add(cle)
        for champ in RELEVE_CONSO_CLES_MOIS[1:]:
            brut = ligne.get(champ)
            if brut is None:
                if champ == 'kwh':
                    raise ValidationError(message)
                continue
            if isinstance(brut, bool):
                raise ValidationError(message)
            try:
                nombre = Decimal(str(brut))
            except (InvalidOperation, ValueError):
                raise ValidationError(message)
            if not nombre.is_finite() or nombre < 0:
                raise ValidationError(message)
            if champ == 'cos_phi' and not 0 < nombre <= 1:
                raise ValidationError(message)


def normaliser_releve_conso(valeur):
    """Forme servie du relevé : décimaux en texte à 2 décimales (comme un
    ``DecimalField``), ``source`` = ``declare`` si absente. Idempotente : un
    GET renvoyé tel quel donne le même objet."""
    from decimal import Decimal
    if valeur is None:
        return None
    lignes = []
    for ligne in valeur.get('mois') or []:
        propre = {'mois': ligne['mois']}
        for champ in RELEVE_CONSO_CLES_MOIS[1:]:
            brut = ligne.get(champ)
            propre[champ] = (None if brut is None else str(
                Decimal(str(brut)).quantize(Decimal('0.01'))))
        lignes.append(propre)
    lignes.sort(key=lambda ligne: ligne['mois'])
    return {'mois': lignes, 'source': valeur.get('source') or 'declare'}


#: CIQ402 (contrat CIQ8 ``client_entreprise.json``, D-CIQ-11) — ce que chaque
#: étape EXIGE d'une entreprise : rien ne bloque un devis ; l'acceptation en
#: ligne exige la raison sociale et l'ICE ; la facture exige l'ICE.
IDENTITE_ENTREPRISE_REQUIS_POUR = {
    'devis': [],
    'acceptation_en_ligne': ['raison_sociale', 'ice'],
    'facture': ['ice'],
}


def identite_entreprise(*, entreprise, raison_sociale, raison_a_confirmer,
                        ice, rc, if_fiscal, adresse_siege, adresse):
    """CIQ402 — le bloc ``identite_entreprise`` (contrat CIQ8), pur.

    Particulier : forme « complète » sans exigence (règle du contrat). Pour
    une entreprise, ``manquants`` suit l'ordre raison_sociale, ice, rc,
    if_fiscal, adresse_siege — le siège ne manque que si AUCUNE adresse
    n'existe (le document retombe sur l'adresse du site).
    """
    def _vide(valeur):
        return valeur is None or not str(valeur).strip()

    if not entreprise:
        return {
            'type_client': 'particulier', 'complete': True, 'manquants': [],
            'requis_pour': {cle: [] for cle in
                            IDENTITE_ENTREPRISE_REQUIS_POUR},
        }
    manquants = []
    if raison_a_confirmer or _vide(raison_sociale):
        manquants.append('raison_sociale')
    for cle, valeur in (('ice', ice), ('rc', rc), ('if_fiscal', if_fiscal)):
        if _vide(valeur):
            manquants.append(cle)
    if _vide(adresse_siege) and _vide(adresse):
        manquants.append('adresse_siege')
    return {
        'type_client': 'entreprise',
        'complete': not manquants,
        'manquants': manquants,
        'requis_pour': {cle: list(v) for cle, v in
                        IDENTITE_ENTREPRISE_REQUIS_POUR.items()},
    }


def valider_facture_tranche_declaree(valeur):
    """CIQ401 / D-CIQ-19 — {min_mad, max_mad (null = tranche OUVERTE),
    libelle, source}. Une tranche n'est jamais un montant."""
    from decimal import Decimal, InvalidOperation
    from django.core.exceptions import ValidationError
    if valeur is None:
        return
    message = ('« Tranche de facture déclarée » : {min_mad, max_mad (vide '
               'si la tranche est ouverte), libelle, source}.')
    if not isinstance(valeur, dict) or set(valeur) - {
            'min_mad', 'max_mad', 'libelle', 'source'}:
        raise ValidationError(message)
    bornes = []
    for champ in ('min_mad', 'max_mad'):
        brut = valeur.get(champ)
        if brut is None:
            if champ == 'min_mad':
                raise ValidationError(message)
            bornes.append(None)
            continue
        if isinstance(brut, bool):
            raise ValidationError(message)
        try:
            nombre = Decimal(str(brut))
        except (InvalidOperation, ValueError):
            raise ValidationError(message)
        if not nombre.is_finite() or nombre < 0:
            raise ValidationError(message)
        bornes.append(nombre)
    if bornes[1] is not None and bornes[1] < bornes[0]:
        raise ValidationError(message)
    if valeur.get('source') not in (None, 'meta', 'site_web', 'declare'):
        raise ValidationError(message)
