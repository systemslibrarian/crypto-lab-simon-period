"""The Simon Period games: find a hidden period from simulated quantum measurements, then use it.

find-period: every game makes a new Even-Mansour cipher E(x) = P(x ^ k1) ^ k2 on 6 bits, with the lab's
public permutation P. The function f(x) = E(x) ^ P(x) has the hidden period k1: f(x) = f(x ^ k1) for every x.
oracle.measure() runs one simulated round of Simon's algorithm on f and returns a 6-bit number y with
y . k1 = 0. Your program returns k1.

forge-cbc-mac: every game makes a new key for a toy CBC-MAC on 5-bit blocks, MAC(a, m) = E(E(a) ^ m).
The function f(b, m) = MAC(alpha_b, m) has the period (1, delta) with delta = E(alpha0) ^ E(alpha1).
oracle.measure() gives Simon measurements of f, and oracle.tag(message) gives one ordinary tag. Your
program returns a message whose tag it never asked for, together with that tag.

This file is a separate Python version of the game on the page. It uses only the Python standard library.
"""

import secrets
from collections import namedtuple

from labkit import simon

EXERCISES = ("find-period", "forge-cbc-mac")
WIDTH = 6
BLOCK_BITS = WIDTH - 1
ALPHA0, ALPHA1 = 0, 1
MEASUREMENTS = 32
TAG_QUERIES = 1
INFO_LIMIT = 8
CLASSICAL_QUERIES = 10  # sqrt(pi/2 * 2**6) = 10.03 queries before a classical search finds a pair x, x ^ s
PUBLIC_KEY = b"public-permutation"

Target = namedtuple("Target", "f period")
Result = namedtuple("Result", "won title detail")


def even_mansour(k1, k2):
    """f(x) = E(x) ^ P(x) for the Even-Mansour cipher E(x) = P(x ^ k1) ^ k2. Its period is k1."""
    p = simon.permutation(WIDTH, PUBLIC_KEY)
    return Target([p[x ^ k1] ^ k2 ^ p[x] for x in range(1 << WIDTH)], k1)


def cbc_mac(key):
    """f(b, m) = MAC(alpha_b, m) for the two-block CBC-MAC MAC(a, m) = E(E(a) ^ m), with x = 32 * b + m."""
    e = simon.permutation(BLOCK_BITS, key)
    low = (1 << BLOCK_BITS) - 1
    first = (ALPHA0, ALPHA1)
    f = [e[e[first[x >> BLOCK_BITS]] ^ (x & low)] for x in range(1 << WIDTH)]
    return Target(f, (1 << BLOCK_BITS) | (e[ALPHA0] ^ e[ALPHA1]))


def new_target(exercise):
    """A new target with new keys."""
    if exercise == "find-period":
        k1 = 0
        while k1 == 0:
            k1 = secrets.randbelow(1 << WIDTH)
        return even_mansour(k1, secrets.randbelow(1 << WIDTH))
    return cbc_mac(secrets.token_bytes(16))


def is_period(f, s):
    """f(x) = f(x ^ s) for every input, and s is not 0."""
    return s != 0 and all(f[x] == f[x ^ s] for x in range(len(f)))


def bits(value, width=WIDTH):
    return f"{value:0{width}b} ({value})"


def read_period(answer):
    """The answer of find-period: one whole number from 0 to 63."""
    if isinstance(answer, bool):
        raise TypeError("recover(oracle) returned True or False. Return the period as a whole number (int) from 0 to 63.")
    if isinstance(answer, float) and answer.is_integer():
        answer = int(answer)  # the page receives 45.0 as the number 45, so it decides the same
    if isinstance(answer, int) and 0 <= answer < 1 << WIDTH:
        return answer
    if isinstance(answer, (int, float)):
        raise ValueError(f"The period has {WIDTH} bits: return a whole number from 0 to {(1 << WIDTH) - 1}, but your program returned {answer}.")
    if isinstance(answer, bytes):
        raise TypeError("recover(oracle) must return the period as a whole number (int), not bytes. For example: return 45.")
    if isinstance(answer, str):
        raise TypeError("recover(oracle) must return the period as a whole number (int), not text. int(text, 2) turns a bit string into a number.")
    raise TypeError("recover(oracle) must return the period as one whole number (int) from 0 to 63.")


def read_message(value, where):
    """A message of the forgery game: bytes([alpha0 or alpha1, a 5-bit block])."""
    if not isinstance(value, bytes):
        raise TypeError(f"{where} must be bytes with one byte per block, for example bytes([0, 5]).")
    if len(value) != 2:
        raise ValueError(f"{where} must be exactly 2 bytes, one per block, but it has {len(value)}.")
    first, second = value
    if first not in (ALPHA0, ALPHA1):
        raise ValueError(f"{where}: the first block must be α₀ = {ALPHA0} or α₁ = {ALPHA1} in this game, but it is {first}.")
    if second >= 1 << BLOCK_BITS:
        raise ValueError(f"{where}: the second block is a {BLOCK_BITS}-bit value from 0 to {(1 << BLOCK_BITS) - 1}, but it is {second}.")
    return first, second


def message_index(message):
    """The input x = 32 * b + m of f for the message (alpha_b, m)."""
    return ((0 if message[0] == ALPHA0 else 1) << BLOCK_BITS) | message[1]


def read_tag(value):
    if not isinstance(value, bytes) or len(value) != 1:
        raise TypeError("The tag must be exactly 1 byte, for example bytes([17]), as oracle.tag() returns it.")
    if value[0] >= 1 << BLOCK_BITS:
        raise ValueError(f"The tag is a {BLOCK_BITS}-bit value from 0 to {(1 << BLOCK_BITS) - 1}, but it is {value[0]}.")
    return value[0]


def read_forgery(answer):
    """The answer of forge-cbc-mac: (message, tag), or the same two values named message and tag."""
    shape = ("forge(oracle) must return two bytes values: return message, tag. "
             "The message is bytes([first_block, second_block]) and the tag is bytes([t]).")
    if isinstance(answer, tuple) and len(answer) == 2:
        message, tag = answer
    elif isinstance(answer, dict) and len(answer) == 2 and set(answer) == {"message", "tag"}:
        message, tag = answer["message"], answer["tag"]
    else:
        raise TypeError(shape)
    return read_message(message, "The forged message"), read_tag(tag)


def judge_period(answer, target, measurements):
    """Name the first thing that went wrong, as the page does."""
    if is_period(target.f, answer):
        return Result(True, "Period found", f"s = {bits(answer)} is the hidden period. You used {measurements} measurements; "
                      f"a classical search for a pair x, x ^ s with the same output needs about {CLASSICAL_QUERIES} queries of f.")
    if answer == 0:
        return Result(False, "Not the period", f"0 is never a period. In this game the period was {bits(target.period)}.")
    return Result(False, "Not the period", f"{answer} is not a period. In this game the period was {bits(target.period)}.")


def judge_forgery(message, tag, target, queried):
    if queried is not None and message_index(queried) == message_index(message):
        return Result(False, "Not a new message", f"you asked for the tag of bytes({list(message)})")
    real = target.f[message_index(message)]
    if real != tag:
        delta = target.period & ((1 << BLOCK_BITS) - 1)
        return Result(False, "The tag does not verify", f"the real tag is {real}, not {tag}; delta was {bits(delta, BLOCK_BITS)}")
    return Result(True, "Forgery accepted", f"bytes({list(message)}) has the tag {tag}, and you never asked for it")


def _no_argument(arguments):
    """oracle.f() with nothing, as the page sees it: no value, or one empty list or tuple."""
    return arguments == () or (len(arguments) == 1 and isinstance(arguments[0], (list, tuple)) and len(arguments[0]) == 0)


class PeriodGame:
    """One fresh find-period game. Your program receives this object as `oracle`."""

    _exercise = "find-period"

    def __init__(self, target=None, randbelow=secrets.randbelow):
        self._target = target or new_target(self._exercise)
        self._randbelow = randbelow
        self._info_calls = 0
        self._measurements = 0

    def _public(self):
        return {"n": WIDTH, "measurements": MEASUREMENTS}

    def info(self, *arguments):
        """The public facts of this game. No secret is in them."""
        if not _no_argument(arguments):
            raise ValueError("Call oracle.info() with nothing between the parentheses.")
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to oracle.info().")
        return self._public()

    def measure(self, *arguments):
        """One simulated round of Simon's algorithm on f. Returns y, a whole number from 0 to 63."""
        if not _no_argument(arguments):
            raise ValueError("Call oracle.measure() with nothing between the parentheses.")
        self._measurements += 1
        if self._measurements > MEASUREMENTS:
            raise RuntimeError(f"This game allows {MEASUREMENTS} measurements, and your program asked for measurement number {self._measurements}.")
        return simon.measure(self._target.f, WIDTH, self._randbelow)

    def finish(self, answer):
        return judge_period(read_period(answer), self._target, self._measurements)


class ForgeryGame(PeriodGame):
    """One fresh forge-cbc-mac game. Your program receives this object as `oracle`."""

    _exercise = "forge-cbc-mac"

    def __init__(self, target=None, randbelow=secrets.randbelow):
        super().__init__(target, randbelow)
        self._tag_queries = 0
        self._queried = None

    def _public(self):
        return {"n": WIDTH, "block_bits": BLOCK_BITS, "alpha0": ALPHA0, "alpha1": ALPHA1,
                "measurements": MEASUREMENTS, "tag_queries": TAG_QUERIES}

    def tag(self, *arguments):
        """The real tag of one message bytes([alpha0 or alpha1, block]). Returns bytes([tag]). One call per game."""
        self._tag_queries += 1
        if self._tag_queries > TAG_QUERIES:
            raise RuntimeError(f"This game allows {TAG_QUERIES} call to oracle.tag(). Use the period to make the second tag yourself.")
        if len(arguments) != 1:
            raise TypeError("The message for oracle.tag() must be bytes with one byte per block, for example bytes([0, 5]).")
        message = read_message(arguments[0], "The message for oracle.tag()")
        self._queried = message
        return bytes([self._target.f[message_index(message)]])

    def finish(self, answer):
        message, tag = read_forgery(answer)
        return judge_forgery(message, tag, self._target, self._queried)


def create_game(exercise):
    if exercise == "find-period":
        return PeriodGame()
    if exercise == "forge-cbc-mac":
        return ForgeryGame()
    raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
