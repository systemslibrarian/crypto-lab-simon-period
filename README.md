# crypto-lab-simon-period

## What It Is

**Simon's algorithm** (Daniel Simon, FOCS 1994 / SICOMP 1997) finds the hidden period of a black-box function using exponentially fewer queries than any classical algorithm can. Given `f` with the promise that `f(x) = f(y)` exactly when `y = x` or `y = x ⊕ s` for a nonzero period `s`, it recovers the `n`-bit secret `s` in **O(n)** quantum queries where the best classical attack needs **Θ(2^(n/2))**. It was the first proven exponential quantum separation for a decision-style problem, and the direct inspiration for Shor's algorithm, presented at the same conference (Simon at FOCS 1994 pp. 116–123, Shor immediately after at pp. 124–134).

It is also, since 2010, a working attack on symmetric cryptography. **Kuwakado and Morii (ISITA 2012)** observed that the Even-Mansour cipher `E(x) = P(x ⊕ k₁) ⊕ k₂` — provably secure to 2^(n/2) classical queries — makes `f(x) = E(x) ⊕ P(x)` periodic with period `k₁`, so the whitening key *is* a hidden period. **Kaplan, Leurent, Leverrier and Naya-Plasencia (CRYPTO 2016)** turned the same observation into forgeries against CBC-MAC, PMAC, GMAC, OCB and GCM. This is the quantum threat to symmetric crypto that Grover does not describe — and one that key length cannot answer: Simon's cost is O(n), so doubling the width roughly doubles the queries instead of squaring them, and no key size restores exponential security.

This demo runs the algorithm as a **full amplitude-level statevector simulation**, accurate to floating-point precision: a real `H⊗ⁿ`, a real unitary XOR oracle, and 2^(n+m) *real* amplitudes in one `Float64Array` — no imaginary part, because no gate in Simon's circuit has one. It could have sampled from the algorithm's known output distribution in one line, and that would have been a lie for most Even-Mansour keys, which collide by accident on top of the period; only an amplitude-level simulation reproduces the skew that causes. Whether a *particular* key does is a fact about that key, so the page computes and prints it per instance rather than asserting it (a complete census over the fixed public permutation finds 2 of the 15 possible k₁ at n = 4 make f exactly 2-to-1). Two of the four targets are real constructions with real consequences: the recovered Even-Mansour key is used to predict a fresh ciphertext, and the recovered CBC-MAC period is used to forge a tag on a message that was never queried, both checked against the real construction.

A **Challenge** at the end of the page lets students write the classical half of the attack themselves in Python: their program asks the simulator for measurements, solves the GF(2) equations for the period of the lab's Even-Mansour function, and then uses the period of the toy CBC-MAC to forge a tag. The page measures how often the program wins over fresh games.

**This is not production cryptography.** A 4-to-6-bit block cipher is broken by definition — the whole codebook is on screen. The point is that the quantum cost grows like `n` while the classical cost grows like `2^(n/2)`, and that gap is real at every size.

The security model on display is the **Q2 model**: the attacker may query the *keyed* primitive in superposition. That is a strong assumption — no deployed system offers it — and the demo says so in-page rather than burying it.

## Exhibits

1. **Run Simon's algorithm** — four targets (Even-Mansour, CBC-MAC, a textbook 2-to-1 function, and a random permutation with no period at all) at 4, 5 or 6 bits. Each press of *Measure* runs one complete round — one superposition query, one interference step, one measurement — and appends one linear equation about the secret. The rank meter fills, the candidate count halves, and when the rank hits `n−1` the period is forced.
2. **The consequence, executed** — recovering the period is not the end. For Even-Mansour the demo derives `k₂ = E(0) ⊕ P(k₁)` from a single classical query and predicts a block it never encrypted; for CBC-MAC it forges a tag on a message it never sent. Both are compared byte-for-byte against the real construction, with a ✓ or ✗ per row.
3. **Why at least half the answers vanish** — the interference grid. Every one of the 2ⁿ outcomes is drawn with the sign of its amplitude, before and after the final Hadamard, and the cancelled ones read `0`. Select any outcome and *every* contributing path is computed independently and added in front of you — two for a clean pair, more where the function collided by accident, one for the injective control, where nothing cancels at all: `+1 + −1 = 0` is why that outcome is impossible, not merely unlikely.
4. **The equations, and what they pin down** — the measurement log, each entry marked *NEW*, *REDUNDANT*, or *y = 0, NO INFO*; the live row-reduced GF(2) matrix with its pivots; and the shrinking list of periods still consistent with everything measured.
5. **Count the queries** — a measured race. The classical attacker runs a real birthday collision search against the same table the circuit queries; the quantum side runs complete Simon rounds. Forty trials per width, both counting oracle queries the same way. Nothing here is a plotted curve.
6. **Grover, Simon, Shor** — what each one needs, what it gives, what victim it has, and what you do about it, including the access assumption that makes Simon the hardest of the three to actually mount.
7. **What this actually breaks** — Even-Mansour and CBC-MAC (live above), plus 3-round Feistel and quantum slide attacks (described and cited, not implemented), and an honest note that the countermeasure is removing algebraic self-similarity, not lengthening keys.
8. **Challenge** — write the attack yourself in Python, in the page: recover the Even-Mansour period from simulated measurements, then forge a CBC-MAC tag with a period, and measure your success rate over 10 to 20 fresh games. See [Challenge](#challenge-find-the-period-and-forge-a-tag-in-python) below.

## When to Use It

- **Explaining why "double the key length" is an incomplete answer.** Grover's quadratic speedup is the entire basis of that advice. Simon's exponential speedup ignores key length completely: it attacks structure, and a 512-bit Even-Mansour key falls just as fast as a 64-bit one.
- **Evaluating a mode or MAC for quantum resistance.** The question to ask is not "how long is the key" but "can an attacker build a periodic function out of this primitive?" Every construction in the Kaplan et al. paper failed exactly that test.
- **Teaching quantum interference.** Simon's is the smallest algorithm where destructive interference is the whole mechanism and can be shown as arithmetic rather than asserted as magic.
- **Understanding where Shor came from.** The two share the hidden-period shape — Simon solves the hidden-subgroup problem over (Z₂)ⁿ with Hadamards, Shor's period finding works over cyclic arithmetic groups with the quantum Fourier transform. Simon supplied the conceptual path, but they solve different group structures; Shor is a sibling, not Simon with one gate swapped.
- **When NOT to use it:** do **not** use this as evidence that AES or HMAC are quantum-broken — they are not, and neither has the structure Simon needs. And do not treat the Q2 model as a description of any deployed system; it is a strong assumption that the literature adopts deliberately, and an attack that needs it is not an attack you can mount today.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-simon-period](https://systemslibrarian.github.io/crypto-lab-simon-period/)**

It opens on Even-Mansour with a fresh key. Press *Run to a verdict* and watch seven or so queries turn into a full key recovery and a correctly predicted ciphertext block. From there: click any cell in the interference grid to see the two amplitudes that cancelled it, switch to CBC-MAC and forge a tag, switch to the control target and watch the algorithm correctly report that there is nothing to find, or run the query race and get numbers produced by 240 complete attacks rather than by a formula.

## Challenge: Find the Period and Forge a Tag in Python

The [Challenge panel](https://systemslibrarian.github.io/crypto-lab-simon-period/#challenge) lets
students write and run Python in the page. It has two exercises at advanced level. The quantum part
is the lab's own statevector simulation: one call to `oracle.measure()` is one complete round of the
circuit on the target's function, and the program receives only the measured number `y`. Every
measurement satisfies `y · s = 0` over GF(2), so the program's job is the linear algebra.

| Exercise | What the program receives | What it must return |
| --- | --- | --- |
| Find the period | measurements of `f(x) = E(x) ⊕ P(x)` for a new 6-bit Even-Mansour key in every game | the period `k₁` as one whole number (`int`) |
| Forge a CBC-MAC tag | measurements of `f(b, m) = MAC(α_b ‖ m)` for a new 5-bit CBC-MAC key, and one real tag | a message it never asked about, and that message's tag: `return message, tag` |

A game allows 32 measurements, 8 free calls to `oracle.info()` and, in the forgery game, 1 tag
query. The first exercise is won when the returned number is a period of `f`, checked with the
lab's own `verifyPeriod` on all 64 inputs. The second is won when the message is new (it is not the
message sent to `oracle.tag()`) and the lab's CBC-MAC gives it exactly the returned tag. A message is
`bytes([first block, second block])` with first block `α₀ = 0` or `α₁ = 1`, and a tag is one byte from
0 to 31. An exception, a wrong return type, one call too many or a timeout stops the run as an error
and is never counted as a win.

Predicted results, derived from the construction rather than measured: the two worked solutions win
every game and need about 7 measurements per game. Because the measurements span exactly the
space orthogonal to the period, 32 measurements fail to pin it down with probability below 2 in a
million for every Even-Mansour key (the largest share of one hyperplane is 19/32). The starters win
none, and so do the two controls: the period program with the free bit left at 0, and the forgery
that forgets `Δ`. A guess wins about 1 game in 63 (period). In the forgery a guessed `Δ` wins 1 game in 31,
but the best guess of a tag wins 1 game in 16: for the message `α ‖ m` the tag `α ⊕ m` is right twice as
often as 1 in 32, because `E(E(α) ⊕ m) = α ⊕ m` whenever `E(α) = α ⊕ m`. The best program without the
period wins about 1 game in 15. At 6 bits a classical search for a pair `x`, `x ⊕ s` with the same
output needs about 10 queries, so the gap is small here; the game offers no classical oracle for `f`,
and only one tag query. On the lab's control
target, which has no period, the worked program still names a vector after 5 equations, and `f`
refuses it.

The rules of the game are in `src/challenge/simon-period.ts`; it uses `makeEvenMansourTarget`,
`makeCbcMacTarget`, `simonRound` and `verifyPeriod` from the lab itself. Python runs in the browser
with Pyodide, which is served from this site and is loaded only after the first run.

**Python kit.** The panel links to `simon-period-python-kit.zip`, which plays the same games on your
own computer. It needs Python 3.10 or newer and nothing else. It has its own Python version of the
toy permutation, the two targets and an exact Simon measurement. Its source is in
[`python/`](python/), with its own [README](python/README.md).

## What Can Go Wrong

Real failure modes — in the attack, and in the constructions that must resist it.

- **Reading Grover's bound as the whole quantum story.** "Symmetric crypto only loses half its bits" is true of exhaustive key search and false of structured constructions. Even-Mansour's classical 2^(n/2) proof is tight and correct; it simply does not survive superposition access, and no amount of key length repairs it.
- **Trusting the linear algebra without checking.** The system can name a candidate that is not a period — accidental collisions and unlucky draws both cause it. This demo verifies every candidate against `f` over the whole domain before reporting it, and shows a rejected candidate on screen rather than silently retrying. Simon's algorithm is Las Vegas; treating it as deterministic is how you publish a wrong key.
- **Assuming the textbook promise holds.** Even-Mansour's `f` is *not* exactly 2-to-1 — at n = 6 accidental collisions are near-certain, and the demo reports how many. The attack survives because every preimage class is still a union of `s`-cosets, so the cancellation is unaffected; what changes is that the surviving outcomes are no longer uniformly distributed, so you need a few more queries. Getting this wrong in either direction — assuming it breaks the attack, or assuming it does not matter — misstates the result.
- **Mistaking "no period found" for "the algorithm failed".** Rank `n` is a proof that no non-zero period exists. The control target on this page produces it every time, and the demo reports it as a positive result rather than a timeout.
- **Building a mode whose masks are XOR offsets.** That is the shape Simon eats. OCB's offsets, GCM's `Eₖ(0)` multiplier, CBC-MAC's chaining, Even-Mansour's whitening, a self-similar key schedule — each is a place where an attacker can construct a periodic function.

## Real-World Usage

- **Even-Mansour and its descendants.** The minimal block-cipher construction, and the pattern behind the Elephant AEAD family, Chaskey's Even-Mansour-like core, and every "public permutation plus whitening" design. Kuwakado and Morii's 2012 result is why quantum security claims for these are stated in the Q1 model.
- **CBC-MAC, PMAC, GMAC, OCB and GCM.** Kaplan et al. give Simon-based forgeries against all of them. GCM sits in TLS 1.3's one mandatory-to-implement cipher suite (RFC 9846) and is the workhorse AEAD of the deployed web, which is why this result gets cited in quantum-readiness assessments even though it needs Q2 access.
- **3-round Feistel.** Luby-Rackoff proves a 3-round Feistel with random round functions is a secure pseudorandom permutation classically. Kuwakado and Morii's 2010 paper distinguishes it from random in O(n) quantum queries — one of the cleanest examples of a classical proof that does not transfer.
- **Slide attacks.** Bonnetain, Naya-Plasencia and Schrottenloher recast the classical 2^(n/2) slide attack as a period-finding problem, making it polynomial. Self-similar key schedules — historically a mild design smell — become a fatal one.
- **Post-quantum evaluation criteria.** Superposition-query (Q2) security shows up as an explicit question in modern mode-design papers and standards evaluations largely because of the Kaplan et al. line of work — it is the reason "quantum security" for symmetric crypto means more than Grover's square root.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-simon-period
cd crypto-lab-simon-period
npm install
npm run dev
```

`npm test` runs the unit suite; `npm run test:e2e` builds and serves the production bundle and runs the browser suite against it — the functional claims spec and the accessibility gate.

**Functional browser gate:** `e2e/claims.spec.ts` drives every target and asserts what the page says, checked against the GF(2) arithmetic redone inside the test rather than against constants. The period in the verdict must be the whitening key the secret panel is holding; the recovered Even-Mansour key must reproduce the cipher's own answer for a block it never queried; the forged CBC-MAC tag must equal what the real MAC returns for a message never queried; every outcome the interference grid cancels with `y·s = 1` must really cancel and every surviving outcome must satisfy `y·s = 0`; the per-outcome arithmetic panel's signs must each be `(−1)^(x·y)` and its printed sum must be the sum of its printed terms, with the contributing inputs paired by `s`; every measured equation must satisfy `y·s = 0`; the rank must be monotone and climb only on rows flagged NEW; and the race's headline ratio must be the two measured means beside it, with the printed birthday scale equal to `2^(n/2) = sqrt(2^n)` and the printed expectation equal to `sqrt(π/2 · 2^n)`. The no-period control must prove absence exhaustively — all `2^n − 1` candidates tested, none holding. Uncaught page exceptions fail the run.

The same spec gates the counters, the failure paths and the page's state discipline. The query tally must split exactly into the equations that raised the rank and the ones that taught nothing, at every stage of a run and not only at the end; the rank must agree across all four surfaces that report it, including the rank meter's screen-reader label; the candidate count must be the `2^(n−rank) − 1` the rank forces rather than a separately tracked number; and the grids' own notes must count the cells actually painted. A candidate `f` refuses must be reported as rejected and named, with nothing claimed recovered while it stands. No verdict may outlive its input: taking a new secret or changing target must retire the verdict, the exploit panel, the equation log and both grids rather than leave a stale one standing, and no control may be left silently dead by a completed run. A break verdict must state the model it holds in — `Broken in the Q2 model only` — and the keyless target's verdict must not. The race is gated on being measured rather than plotted: against the control, whose permutation never collides, the classical mean must equal the domain size exactly (16, 32, 64), and a target switch landing mid-race must neither retarget nor relabel the run already under way.

## Build & Verify

```bash
npm test                          # unit tests and the Python kit tests
npm run build                     # reading check, type check and production build
npm run test:e2e                  # browser and accessibility tests on that build
npm run test:challenge-mutations  # proves that the Challenge tests notice a broken rule
```

- **89 unit tests** (Vitest, colocated in `src/`), 9 of them for the Challenge.
- **19 tests for the Python kit**, which has its own separate Python version of the game.
- **39 browser tests**: the claims spec, the accessibility gate (which now also scans a finished and a
  stopped Challenge) and 15 Challenge tests that run real Python in the page.
- **52 deliberate mistakes** in the rules of the Challenge, applied one at a time. Each one changes
  the production build and makes a named test fail. The measured hashes are in
  `mutation-evidence-challenge.json`.

`python/fixtures/simon-period.json` holds the public permutations, an Even-Mansour and a CBC-MAC
function with fixed keys, and their exact measurement distributions. The page and the kit must both
reproduce them. They were computed with the OpenSSL command line and Python integers, not with this
lab's code.

The unit suite includes these known-answer tests:

| KAT | Source | File |
| --- | --- | --- |
| Simon's measurement distribution is exactly uniform over `s⊥` and exactly zero elsewhere — checked for every `n` from 2 to 6 and every one of the 2ⁿ−1 possible periods | Simon, *On the Power of Quantum Computation*, SICOMP 1997, §4 | `src/quantum/simon.test.ts` |
| The post-Hadamard amplitude equals `(−1)^(x₀·y)(1 + (−1)^(s·y)) / √(2^(n+1))`, term for term | standard derivation (Nielsen & Chuang, *Quantum Computation and Quantum Information*) | `src/quantum/simon.test.ts` |
| Deferred measurement: reading the output register does not change the input-register distribution | deferred-measurement principle | `src/quantum/simon.test.ts` |
| `f(x) = E(x) ⊕ P(x)` has period exactly `k₁`, over the whole domain, for every width and key | Kuwakado & Morii, ISITA 2012 | `src/crypto/targets.test.ts` |
| CBC-MAC's `f(b, m) = MAC(α_b ‖ m)` has the affine period `(1 ‖ Eₖ(α₀) ⊕ Eₖ(α₁))`, and is exactly 2-to-1 | Kaplan, Leurent, Leverrier & Naya-Plasencia, CRYPTO 2016 | `src/crypto/targets.test.ts` |
| Classical period finding reads about `√(π/2 · 2ⁿ)` ≈ `1.25 · 2^(n/2)` **distinct** inputs before the period is found on a 2-to-1 function — measured over 400 seeded runs at each of n = 4, 5, 6: means 5.12, 7.32, 10.00 against the formula's 5.01, 7.09, 10.03, inside a ±15% window | exact expectation of drawing distinct inputs until one pair `{x, x ⊕ s}` is complete — 5.09, 7.14, 10.07 at n = 4, 5, 6; `2^(n/2)` is the scale, not the count, because the search samples without replacement | `src/classical/race.test.ts` |

Beyond the KATs, the suite pins the claims the page makes on screen: that the oracle is unitary and Hadamard is its own inverse; that measurements are orthogonal to the period **even when `f` has accidental collisions on top of it** (the precise reason the attack survives real constructions, asserted to 13 decimal places); that Even-Mansour at n = 6 really does collide accidentally, so the honesty note describes something real; that a full key recovery and a MAC forgery both succeed against the genuine construction and both **fail** when handed a wrong period; that an injective function drives the rank to `n` and leaves zero candidates; that Simon's mean query count sits between `n−1` and `n+3` at every width while the classical mean grows; and that the printed equation `s₅ ⊕ s₃ ⊕ s₂ ⊕ s₀ = 0` selects precisely the bits its vector sets, for all 64 vectors.

**Accessibility is gated in CI.** `@axe-core/playwright` scans the production build for WCAG 2.1 A/AA violations in both themes and at a 380px viewport, after a spec that drives every exhibit into its post-interaction states — all four targets, all three widths, the broken / no-period / in-progress verdicts, the secret reveal, both the cancelled and surviving forms of the arithmetic panel, and the measured race. Zero violations, or the deploy does not run.

## Performance

Everything runs on the main thread with no backend. The statevector holds 2^(n+m) doubles — 4,096 at the largest setting — and one Simon round is `n` Hadamard sweeps, one oracle permutation and two marginals, all of it microseconds. The heaviest action on the page is the query race: 240 complete attacks over 120 freshly built targets — one target per trial, each from a SHA-256-seeded Fisher-Yates shuffle, attacked once classically and once quantumly, on the order of a second. The cost of the simulation doubles with every qubit added, which is the honest reason the demo stops at six.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original Simon's algorithm paper.** D. R. Simon. On the Power of Quantum Computation. SIAM Journal on Computing 26(5), 1474–1483, 1997. [doi:10.1137/S0097539796298637](https://doi.org/10.1137/S0097539796298637). Defines the hidden-period problem and the quantum algorithm that solves it exponentially faster than any classical probabilistic algorithm; each press of Measure in this lab runs one round of it, and Shor's factoring algorithm drew on it.
- **Quantum forgeries against CBC-MAC and other modes.** M. Kaplan, G. Leurent, A. Leverrier, M. Naya-Plasencia. Breaking Symmetric Cryptosystems Using Quantum Period Finding. Advances in Cryptology – CRYPTO 2016, LNCS 9815, 207–237, 2016. [doi:10.1007/978-3-662-53008-5_8](https://doi.org/10.1007/978-3-662-53008-5_8). Turns Simon's algorithm into forgeries against CBC-MAC, PMAC, GMAC, OCB and GCM for an attacker with superposition queries; the CBC-MAC period this lab recovers and the forgery in the Challenge follow it.
- **Quantum distinguisher for the 3-round Feistel cipher.** H. Kuwakado, M. Morii. Quantum Distinguisher Between the 3-Round Feistel Cipher and the Random Permutation. IEEE International Symposium on Information Theory (ISIT 2010), 2682–2685, 2010. [doi:10.1109/ISIT.2010.5513654](https://doi.org/10.1109/ISIT.2010.5513654). The first use of Simon's algorithm in cryptanalysis: a polynomial-time quantum distinguisher for a Feistel construction that no polynomial classical algorithm can tell from a random permutation, the 3-round Feistel card under What this actually breaks.
- **Quantum slide attacks.** X. Bonnetain, M. Naya-Plasencia, A. Schrottenloher. On Quantum Slide Attacks. Selected Areas in Cryptography – SAC 2019, LNCS 11959, 492–519, 2020. [doi:10.1007/978-3-030-38471-5_20](https://doi.org/10.1007/978-3-030-38471-5_20). Slide attacks on ciphers with identical rounds written as quantum period finding, the slide-attack card under What this actually breaks.
- **Simon's algorithm without superposition queries.** X. Bonnetain, A. Hosoyamada, M. Naya-Plasencia, Y. Sasaki, A. Schrottenloher. Quantum Attacks Without Superposition Queries: The Offline Simon's Algorithm. Advances in Cryptology – ASIACRYPT 2019, LNCS 11921, 552–583, 2019. [doi:10.1007/978-3-030-34578-5_20](https://doi.org/10.1007/978-3-030-34578-5_20). Attacks built on Simon's algorithm that query the keyed primitive only classically, the weaker setting that the page's note on the Q2 model sets apart from the superposition access these exhibits assume.
- **Cost of quantum period finding in practice.** X. Bonnetain, S. Jaques. Quantum Period Finding against Symmetric Primitives in Practice. IACR Transactions on Cryptographic Hardware and Embedded Systems 2022(1), 1–27, 2021. [doi:10.46586/tches.v2022.i1.1-27](https://doi.org/10.46586/tches.v2022.i1.1-27). Complete quantum circuits for the offline Simon's algorithm and their estimated cost against Chaskey, PRINCE and Elephant: the circuit, qubit and gate cost that this lab's query counts leave out.
- **HMAC construction reference.** H. Krawczyk, M. Bellare, R. Canetti. HMAC: Keyed-Hashing for Message Authentication. RFC 2104, 1997. [doi:10.17487/RFC2104](https://doi.org/10.17487/RFC2104). The keyed-hash authentication construction for the separate control context.
- **TLS 1.3 application context.** E. Rescorla. The Transport Layer Security (TLS) Protocol Version 1.3. RFC 9846, RFC Editor, 2026. [doi:10.17487/RFC9846](https://doi.org/10.17487/RFC9846). The protocol specification for the separately discussed TLS application context.

<!-- END GENERATED FURTHER READING -->

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Shor](https://systemslibrarian.github.io/crypto-lab-shor/)
- [Grover](https://systemslibrarian.github.io/crypto-lab-grover/)
- [Harvest Timeline](https://systemslibrarian.github.io/crypto-lab-harvest-timeline/)
- [MAC Race](https://systemslibrarian.github.io/crypto-lab-mac-race/)
- [AES Modes](https://systemslibrarian.github.io/crypto-lab-aes-modes/)

<!-- END GENERATED RELATED DEMOS -->

The page and these two lists share `src/reading.json` and `src/related.json`. Run `npm run reading:write` after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
