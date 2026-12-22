"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import contextlib
import io
import json
import subprocess
import sys
import unittest
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402
from labkit import simon  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "simon-period.json").read_text(encoding="utf-8"))
EM = FIXTURE["even_mansour"]
CBC = FIXTURE["cbc_mac"]
FILES = {"find-period": "find_period.py", "forge-cbc-mac": "forge_cbc_mac.py"}


def program(folder, exercise, replace=None):
    """Load a starter or a solution, optionally with one piece of text replaced."""
    path = ROOT / folder / FILES[exercise]
    source = path.read_text(encoding="utf-8")
    if replace:
        assert replace[0] in source, replace[0]
        source = source.replace(replace[0], replace[1], 1)
    namespace = {"__name__": "__student__"}
    exec(compile(source, str(path), "exec"), namespace)
    entry = namespace["recover" if exercise == "find-period" else "forge"]

    def quiet(offered):
        with contextlib.redirect_stdout(io.StringIO()):
            return entry(offered)

    quiet.__name__ = entry.__name__
    return quiet


def em_target():
    return oracle.even_mansour(EM["k1"], EM["k2"])


def cbc_target():
    return oracle.cbc_mac(bytes.fromhex(CBC["key_hex"]))


def play(exercise, answer_program, target):
    game = (oracle.PeriodGame if exercise == "find-period" else oracle.ForgeryGame)(target)
    offered, errors = run_game.open_oracle(game)
    answer = answer_program(offered)
    if errors:
        raise errors[0]
    return game.finish(run_game.as_sent(answer))


class FixtureTests(unittest.TestCase):
    def test_the_openssl_tables_are_reproduced(self):
        for n, table in FIXTURE["public_permutation"].items():
            self.assertEqual(simon.permutation(int(n), oracle.PUBLIC_KEY), table, n)
        self.assertEqual(simon.permutation(5, bytes.fromhex(CBC["key_hex"])), CBC["E"])
        self.assertEqual(em_target(), oracle.Target(EM["f"], EM["k1"]))
        self.assertEqual(cbc_target(), oracle.Target(CBC["f"], CBC["period"]))
        self.assertEqual([t for t in range(1, 64) if oracle.is_period(EM["f"], t)], EM["periods"])
        self.assertEqual([t for t in range(1, 64) if oracle.is_period(CBC["f"], t)], CBC["periods"])

    def test_the_measurement_distribution_is_the_exact_one(self):
        for case in (EM, CBC):
            f = case["f"]
            total = [Fraction(0)] * 64
            for seen in range(64):
                size = f.count(f[seen])
                for draw in range(size * 64):
                    answers = iter((seen, draw))
                    total[simon.measure(f, 6, lambda _bound: next(answers))] += Fraction(1, size)
            self.assertEqual(total, case["distribution_times_4096"])


class PeriodGameTests(unittest.TestCase):
    def test_info_discloses_the_width_and_the_budget_only(self):
        self.assertEqual(oracle.PeriodGame(em_target()).info(), {"n": 6, "measurements": 32})
        self.assertEqual(oracle.ForgeryGame(cbc_target()).info(), {
            "n": 6, "block_bits": 5, "alpha0": 0, "alpha1": 1, "measurements": 32, "tag_queries": 1})

    def test_every_measurement_is_orthogonal_to_the_period_and_games_are_new(self):
        game = oracle.PeriodGame(em_target())
        for _ in range(32):
            self.assertEqual(simon.dot(game.measure(), EM["k1"]), 0)
        periods = {oracle.create_game("find-period")._target.period for _ in range(30)}
        self.assertGreater(len(periods), 5)
        self.assertNotIn(0, periods)
        keys = {tuple(oracle.create_game("forge-cbc-mac")._target.f) for _ in range(5)}
        self.assertEqual(len(keys), 5)

    def test_only_the_period_wins(self):
        target = em_target()
        self.assertEqual(oracle.judge_period(EM["k1"], target, 7).title, "Period found")
        self.assertTrue(oracle.judge_period(EM["k1"], target, 7).won)
        for wrong in (0, EM["k1"] ^ 1, 63 if EM["k1"] != 63 else 62):
            result = oracle.judge_period(wrong, target, 7)
            self.assertEqual((result.won, result.title), (False, "Not the period"))

    def test_a_target_without_a_period_refuses_every_answer(self):
        control = oracle.Target(simon.permutation(6, b"no-period control"), None)
        answer = program("solutions", "find-period")(oracle.PeriodGame(control))
        self.assertFalse(oracle.is_period(control.f, answer))
        self.assertFalse(any(oracle.is_period(control.f, s) for s in range(64)))

    def test_wrong_answers_arguments_and_extra_calls_stop_the_game(self):
        game = oracle.PeriodGame(em_target())
        for wrong in (True, "45", b"\x2d", 64, -1, 2.5, [45], (45,), None):
            with self.assertRaises((TypeError, ValueError), msg=repr(wrong)):
                game.finish(wrong)
        self.assertTrue(oracle.PeriodGame(em_target()).finish(float(EM["k1"])).won)
        for call in (lambda g: g.info(1), lambda g: g.measure(5), lambda g: g.measure(None)):
            with self.assertRaises(ValueError):
                call(oracle.PeriodGame(em_target()))
        oracle.PeriodGame(em_target()).measure([])
        game = oracle.PeriodGame(em_target())
        for _ in range(oracle.INFO_LIMIT):
            game.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            game.info()
        for _ in range(oracle.MEASUREMENTS):
            game.measure()
        with self.assertRaisesRegex(RuntimeError, "allows 32 measurements"):
            game.measure()


class ForgeryGameTests(unittest.TestCase):
    def test_the_fixture_forgery_wins_and_each_condition_matters(self):
        queried, forged = bytes(CBC["queried_message"]), bytes(CBC["forged_message"])
        game = oracle.ForgeryGame(cbc_target())
        self.assertEqual(game.tag(queried), bytes([CBC["queried_tag"]]))
        self.assertEqual(game.finish((forged, bytes([CBC["forged_tag"]]))).title, "Forgery accepted")

        def judge(message, tag, asked=queried):
            return oracle.judge_forgery(oracle.read_message(message, "m"), tag, cbc_target(), oracle.read_message(asked, "m")).title

        self.assertEqual(judge(queried, CBC["queried_tag"]), "Not a new message")
        self.assertEqual(judge(forged, CBC["queried_tag"] ^ 1), "The tag does not verify")
        self.assertEqual(judge(bytes([1, CBC["queried_message"][1]]), CBC["queried_tag"]), "The tag does not verify")
        self.assertEqual(judge(forged, CBC["forged_tag"], asked=forged), "Not a new message")
        # Without any tag query every message is new; the tag still has to be right.
        self.assertTrue(oracle.ForgeryGame(cbc_target()).finish((forged, bytes([CBC["forged_tag"]]))).won)
        # The other direction works too: the tag of (alpha1, m) belongs to (alpha0, m XOR delta).
        game = oracle.ForgeryGame(cbc_target())
        tag = game.tag(bytes([1, 9]))
        self.assertTrue(game.finish({"message": bytes([0, 9 ^ CBC["delta"]]), "tag": tag}).won)

    def test_wrong_answers_messages_and_extra_tag_queries_stop_the_game(self):
        game = oracle.ForgeryGame(cbc_target())
        good = bytes([1, 3])
        for wrong in ([good, b"\x01"], (good,), {"message": good, "tag": b"\x01", "x": b""}, (b"\x01", b"\x01"),
                      (good + b"\x00", b"\x01"), (bytes([2, 3]), b"\x01"), (bytes([1, 32]), b"\x01"),
                      (good, b"\x01\x02"), (good, bytes([32])), ("ab", b"\x01"), (good, 1), 7):
            with self.assertRaises((TypeError, ValueError), msg=repr(wrong)):
                game.finish(wrong)
        with self.assertRaisesRegex(ValueError, "must be exactly 2 bytes, one per block, but it has 3"):
            oracle.ForgeryGame(cbc_target()).finish((bytes([1, 3, 0]), b"\x01"))
        for message in (bytes([2, 0]), bytes([0, 32]), b"\x00", [0, 1], "a"):
            with self.assertRaises((TypeError, ValueError), msg=repr(message)):
                oracle.ForgeryGame(cbc_target()).tag(message)
        with self.assertRaises(TypeError):
            oracle.ForgeryGame(cbc_target()).tag(b"\x00", b"\x01")
        game = oracle.ForgeryGame(cbc_target())
        game.tag(bytes([0, 1]))
        with self.assertRaisesRegex(RuntimeError, "1 call to oracle.tag"):
            game.tag(bytes([0, 2]))
        # After all 33 allowed calls the next one is refused with the same words as on the page.
        for _ in range(oracle.MEASUREMENTS):
            game.measure()
        with self.assertRaisesRegex(RuntimeError, "allows 32 measurements, and your program asked for measurement number 33"):
            game.measure()


class ProgramTests(unittest.TestCase):
    def test_solutions_win_fresh_games_and_starters_and_controls_do_not(self):
        for exercise in oracle.EXERCISES:
            for _ in range(3):
                self.assertTrue(run_game.play(program("solutions", exercise), exercise).won, exercise)
                self.assertFalse(run_game.play(program("starters", exercise), exercise).won, exercise)
        for _ in range(10):
            lost = run_game.play(program("solutions", "find-period", ("s = 1 << free", "s = 0")), "find-period")
            self.assertEqual((lost.won, lost.title), (False, "Not the period"))
            lost = run_game.play(program("solutions", "forge-cbc-mac", ("m ^ delta])", "m])")), "forge-cbc-mac")
            self.assertEqual((lost.won, lost.title), (False, "The tag does not verify"))

    def test_the_oracle_offers_this_game_only_and_the_first_broken_rule_ends_it(self):
        offered, _ = run_game.open_oracle(oracle.PeriodGame(em_target()))
        self.assertEqual(repr(offered), "<oracle: info, measure>")
        with self.assertRaisesRegex(AttributeError, "no method 'tag'"):
            offered.tag
        offered, _ = run_game.open_oracle(oracle.ForgeryGame(cbc_target()))
        self.assertEqual(repr(offered), "<oracle: info, measure, tag>")

        def stubborn(oracle_):
            try:
                oracle_.measure(1)
            except ValueError:
                pass
            return program("solutions", "find-period")(oracle_)

        with self.assertRaisesRegex(ValueError, "nothing between the parentheses"):
            play("find-period", stubborn, em_target())

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, name, line in (
            ("solutions", "find_period.py", "find-period: 1/1 wins"),
            ("solutions", "forge_cbc_mac.py", "forge-cbc-mac: 1/1 wins"),
            ("starters", "find_period.py", "find-period: 0/1 wins"),
            ("starters", "forge_cbc_mac.py", "forge-cbc-mac: 0/1 wins"),
        ):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / name), "--trials", "1"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
