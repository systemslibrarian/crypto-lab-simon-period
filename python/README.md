# Simon Period Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-simon-period/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/find_period.py` and read it. It asks for one measurement and prints it.
2. Run it. It returns 0, which is never a period, so it wins no games yet.

   ```sh
   python3 run_game.py starters/find_period.py
   ```

3. Change the program until it wins. Then do the same with `starters/forge_cbc_mac.py`.

On Windows, type `py` instead of `python3`.

## The idea

A function f has the period s when f(x) = f(x XOR s) for every input x, and s is not 0. Simon's
algorithm is a quantum circuit. Each run of it makes one query to f and gives back one 6-bit number y
with y · s = 0. Here y · s is the XOR of the bits of s at the places where y has a 1. In Python:
`bin(y & s).count("1") % 2`. So every measurement is one linear equation about s over GF(2), the
arithmetic with only 0 and 1 where 1 + 1 = 0. Five independent equations leave two solutions,
0 and s. The period is the one that is not 0.

The quantum computer is simulated: the kit and the page compute the exact probabilities of every
outcome and draw one. A measurement y = 0, or one that is a mix of earlier ones, adds nothing new.

## The two exercises

| File | Your program receives | It must return |
| --- | --- | --- |
| `find_period.py` | measurements of f(x) = E(x) XOR P(x) for a 6-bit Even-Mansour cipher E(x) = P(x XOR k1) XOR k2 | the period k1 as one whole number (`int`) from 1 to 63 |
| `forge_cbc_mac.py` | measurements of f(b, m) = MAC(alpha_b, m) for a toy CBC-MAC, and one real tag | a message and its tag, `return message, tag` |

**find-period.** `oracle.measure()` takes nothing and returns one measurement y, a whole number
from 0 to 63. When a number is written as 6 bits, as in the result of a game, the first bit is bit 5
(worth 32) and the last is bit 0 (worth 1). `oracle.info()` returns
`{"n": 6, "measurements": 32}`. You win when your number is the period of f. The game checks it on
all 64 inputs. P is a fixed public permutation; k1 and k2 are new in every game. f has exactly one
period, k1.

**forge-cbc-mac.** The MAC of a two-block message is MAC(m1, m2) = E(E(m1) XOR m2), where E is a
secret 5-bit permutation made from a new 16-byte key in every game. A message is
`bytes([first, second])`: the first block is alpha0 = 0 or alpha1 = 1, the second block is a number
from 0 to 31. A tag is `bytes([t])` with t from 0 to 31. The input of f is the 6-bit number
32 * b + m: bit 5 is b and bits 4 to 0 are m. The period of f is (1, delta) with
delta = E(alpha0) XOR E(alpha1), so as a number it is 32 + delta.

The starter calls `recover(oracle)`. Paste your program from the first exercise into it: f has a
period here too, and the same program finds it. The game runs `forge`.

- `oracle.measure()` returns one measurement of f, as above.
- `oracle.tag(message)` returns the real tag of one message, as 1 byte. You may call it once.
- `oracle.info()` returns `{"n": 6, "block_bits": 5, "alpha0": 0, "alpha1": 1, "measurements": 32, "tag_queries": 1}`.

You win when your message is not the one that you sent to `oracle.tag()`, and the MAC gives it
exactly your tag.

**Limits in both games.** 32 measurements per game, `oracle.info()` up to 8 times, and in the
forgery game 1 tag query. An argument to `info()` or `measure()`, one call too many, a message or tag in
the wrong format, or a wrong return type stops the game as an error. It is never counted as a win.

**How often can you win without the idea?** A guessed period is right in 1 game of 63. A guessed
delta is right in 1 game of 31. A guessed tag does a little better than 1 in 32: for the message
(alpha, m), the tag alpha XOR m is right in 1 game of 16, because E(E(alpha) XOR m) = alpha XOR m
whenever E(alpha) = alpha XOR m, and also by chance. The best program without the period wins about
1 game in 15. A classical search that could compute f
would need about 10 queries on average to find a pair x, x XOR s with the same output at this size. Simon's method needs
about 7 measurements. The gap is small at 6 bits; it grows quickly with the width.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the two targets and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: the toy permutation, the simulated measurement and small helper functions. You do not
  need to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

These are 5- and 6-bit teaching toys, and the quantum computer is a simulation. The attack needs
an attacker who can query the keyed cipher or MAC in superposition. No deployed system offers that.
