"""Tarea 8.11: tiros de la jugada a jugada para Tiro Ciego (sin red ni base de datos)."""
import unittest

from extractors.fetch_shots import code_of_season, game_date_of, rows_for, season_of_code, shots_by_player


def action(**kw):
    base = {"isFieldGoal": 1, "personId": 203999, "xLegacy": -12, "yLegacy": 40, "shotResult": "Made", "actionType": "2pt"}
    return {**base, **kw}


class ShotsTest(unittest.TestCase):
    def test_solo_tiros_de_campo_con_coordenadas(self):
        actions = [
            action(),
            action(shotResult="Missed", actionType="3pt", xLegacy=-230, yLegacy=30),
            action(isFieldGoal=0, actionType="freethrow"),          # tiro libre
            action(xLegacy=None),                                  # sin coordenadas
            action(personId=0),                                    # del equipo
            action(personId=1628983, xLegacy=5, yLegacy=2),
        ]
        self.assertEqual(shots_by_player(actions), {
            203999: [[-12, 40, 1, 0], [-230, 30, 0, 1]],
            1628983: [[5, 2, 1, 0]],
        })

    def test_filas_por_jugador(self):
        rows = rows_for("0022600222", "2026-27", "2026-11-30", [action()])
        self.assertEqual(rows, [{"id": "0022600222_203999", "game_id": "0022600222", "player_id": 203999,
                                 "season_id": "2026-27", "game_date": "2026-11-30", "shots": [[-12, 40, 1, 0]]}])

    def test_jornada_de_nueva_york(self):
        # 02:10 UTC del 18 de enero = 21:10 del 17 en Nueva York
        self.assertEqual(game_date_of([{"timeActual": None}, {"timeActual": "2026-01-18T02:10:42.3Z"}]), "2026-01-17")
        self.assertIsNone(game_date_of([]))

    def test_temporadas(self):
        self.assertEqual(season_of_code("25"), "2025-26")
        self.assertEqual(season_of_code("99"), "2099-00")
        self.assertEqual(code_of_season("2026-27"), "26")


if __name__ == "__main__":
    unittest.main()
