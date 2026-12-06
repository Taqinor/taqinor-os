"""Le refus d'une simulation, dans SON module léger (aucune dépendance) : ``simulation.py`` le lève, et
``ventes`` le lit ici, sans jamais importer la simulation (contrat import-linter
« ventes-n-importe-pas-la-simulation-du-calepinage »)."""


class SimulationRefusee(ValueError):
    """La simulation est REFUSÉE, et le champ fautif est NOMMÉ.

    ``champ`` porte la clé à corriger sous le nom que l'écran affiche, et
    ``motif`` la phrase française à montrer SOUS ce champ (règle fondateur du
    08/09/2026 : jamais un « non enregistré » générique).
    """

    def __init__(self, message, *, champ='', manquants=None):
        super().__init__(message)
        self.champ = champ
        self.motif = message
        #: ACAL940 — toutes les lignes ``{champ, motif, cible}`` (vide : une seule).
        self.manquants = list(manquants or [])
