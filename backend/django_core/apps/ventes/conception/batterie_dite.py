"""Lot 69 — une batterie qui change d'une version de la conception à la suivante se DIT.

À taille égale le moteur retient toujours la même batterie ; elle ne change donc que parce que la
taille ou la consommation a changé, et l'économie annoncée au client bouge avec elle. Le changement
est rangé au déclencheur (``champ`` :data:`CHAMP_BATTERIE`) et la phrase « pourquoi » le lit :
« Batterie 5,12 kWh pour 11 panneaux → 10,24 kWh pour 17 panneaux »."""

CHAMP_BATTERIE = 'batterie_retenue'


def _utile(valeurs, blocs):
    """La capacité utile (kWh) de l'option « avec », ``None`` sans batterie ou hors modèle horaire."""
    if 'avec' not in (valeurs or {}):
        return None
    utile = ((blocs or {}).get('etude_horaire') or {}).get('batterie_kwh_utile')
    return float(utile) if utile else None


def _capacite_dite(valeurs, utile, company):
    """« 10,24 kWh » : la capacité que la fiche AFFICHE (nominale × nombre de batteries, règle du fondateur
    du 04/12) ; fiche sans nominale : « 9,2 kWh utiles », jamais une nominale déduite."""
    from decimal import Decimal

    from apps.stock.selectors import get_produit_scoped
    from apps.ventes.conception.service import _nombre_francais
    from apps.ventes.dimensionnement import capacite_utile_batterie
    from apps.ventes.horaire.batterie_lignes import capacite_nominale_batterie

    pk = (valeurs['avec'].get('batterie_produit') or {}).get('valeur')
    produit = get_produit_scoped(company, pk) if pk else None
    nominale = capacite_nominale_batterie(produit)
    pack = capacite_utile_batterie(produit, produit.nom) if nominale else None
    nombre = round(utile / pack) if pack else 0
    if nombre and abs(nombre * pack - utile) < 0.05:  # sinon la fiche a changé depuis : l'utile rangée, seule sûre
        return '%s kWh' % _nombre_francais(Decimal(str(round(nombre * nominale, 2))))
    return '%s kWh utiles' % _nombre_francais(Decimal(str(round(utile, 2))))


def batterie_changee(courante, resultat, company):
    """``[{champ, avant, apres}]`` quand l'option « avec » de ``resultat`` porte une autre capacité de batterie
    que la version ``courante`` ; ``[]`` sinon (première version, aucune batterie d'un côté). Le nombre de
    panneaux est nommé quand il a changé lui aussi."""
    if courante is None:
        return []
    cotes = [(c.valeurs or {}, _utile(c.valeurs, c.blocs)) for c in (courante, resultat)]
    (_avant, utile_avant), (_apres, utile_apres) = cotes
    if utile_avant is None or utile_apres is None or abs(utile_avant - utile_apres) < 0.05:
        return []
    comptes = [(v['avec'].get('nb_panneaux') or {}).get('valeur') for v, _u in cotes]
    dites = [_capacite_dite(v, u, company) for v, u in cotes]
    if None not in comptes and comptes[0] != comptes[1]:
        dites = ['%s pour %d panneaux' % paire for paire in zip(dites, comptes)]
    return [{'champ': CHAMP_BATTERIE, 'avant': dites[0], 'apres': dites[1]}]
