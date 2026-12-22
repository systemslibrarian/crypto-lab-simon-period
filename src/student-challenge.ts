import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import forgeCbcMacSolution from '../python/solutions/forge_cbc_mac.py?raw';
import findPeriodSolution from '../python/solutions/find_period.py?raw';
import forgeCbcMacStarter from '../python/starters/forge_cbc_mac.py?raw';
import findPeriodStarter from '../python/starters/find_period.py?raw';
import {
  BLOCK_BITS,
  CLASSICAL_QUERIES,
  INFO_LIMIT,
  MEASUREMENT_LIMIT,
  TAG_QUERY_LIMIT,
  WIDTH,
  createSimonChallenge,
  type Forgery,
} from './challenge/simon-period';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return 0; }';

const DOMAIN = 2 ** WIDTH;

const SIMON = {
  href: 'https://doi.org/10.1137/S0097539796298637',
  label: 'Simon, On the Power of Quantum Computation (SIAM Journal on Computing, 1997): the algorithm',
};
const KAPLAN = {
  href: 'https://doi.org/10.1007/978-3-662-53008-5_8',
  label: 'Kaplan, Leurent, Leverrier and Naya-Plasencia, Breaking Symmetric Cryptosystems Using Quantum Period Finding (CRYPTO 2016): period finding against CBC-MAC and other modes',
};

const DOT_NOTE =
  'y · s is the XOR of the bits of s at the places where y has a 1. In Python: bin(y & s).count("1") % 2. GF(2) is arithmetic with only 0 and 1, where 1 + 1 = 0.';

const PERIOD_API = `def recover(oracle) -> int. oracle.measure() takes nothing and returns one measurement y, a whole number from 0 to ${DOMAIN - 1}. One game allows ${MEASUREMENT_LIMIT} measurements. oracle.info() returns {"n": ${WIDTH}, "measurements": ${MEASUREMENT_LIMIT}}. Return the period as one whole number (int).`;

const FORGE_API = `def forge(oracle) -> tuple[bytes, bytes]. oracle.measure() takes nothing and returns one measurement y of f, a whole number from 0 to ${DOMAIN - 1}. The input of f is the number 32 · b + m, so the period is 32 + Δ. oracle.tag(message) returns the real tag of one message as 1 byte, once per game. oracle.info() returns n, block_bits, alpha0, alpha1 and the two limits. Return message, tag.`;

/** The shared quick reference says that recover() returns bytes. In this lab it returns one whole number. */
const QUICK_REFERENCE =
  'Follow the starter’s entry point and return annotation: <code>recover</code> returns the period as one whole number (<code>int</code>), and <code>forge</code> ends with <code>return message, tag</code>, two <code>bytes</code> values. The card above the editor gives the exact format.';

export const findPeriod: StudentExercise<number | Forgery> = {
  id: 'simon-find-period',
  label: 'Find the period of Even-Mansour from measurements',
  description:
    'The function f(x) = E(x) ⊕ P(x) of the toy Even-Mansour cipher repeats with a secret period s: f(x) = f(x ⊕ s) for every x. Every measurement y obeys y · s = 0. Solve these equations for s.',
  inputHint: `Return the period as one whole number from 1 to ${DOMAIN - 1}. When the page writes a number as ${WIDTH} bits, the first bit is bit 5 (worth 32) and the last is bit 0 (worth 1).`,
  apiHint: PERIOD_API,
  metric: {
    kind: 'recovery',
    explanation: `Success is the share of fresh games in which your number was the period of f. The lab checks it with its own test on all ${DOMAIN} inputs. The result is about this lab’s ${WIDTH}-bit toy cipher and its simulated quantum computer. It says nothing about AES or about a real quantum computer.`,
  },
  card: {
    construction: `Even-Mansour on ${WIDTH} bits: E(x) = P(x ⊕ k₁) ⊕ k₂. P is the lab’s fixed public permutation, and k₁ and k₂ are secret. The function f(x) = E(x) ⊕ P(x) has exactly one period, k₁. At ${WIDTH} bits, f also has outputs that repeat by accident for every key, so some measurements come up more often than others.`,
    game: 'Each call to oracle.measure() runs one round of the circuit at the top of this page on f: superposition, one query, interference, measurement. You receive the measured y and nothing else. Return the period s.',
    budget: `${MEASUREMENT_LIMIT} measurements per game. The worked program needs about 7. oracle.info() is free, up to ${INFO_LIMIT} calls. This game has no way to compute f itself. You return one number per game.`,
    predict: `Before you run, decide how many measurements you need on average, and how often a random guess from 1 to ${DOMAIN - 1} would be right.`,
    notes: [
      DOT_NOTE,
      `A classical search that can compute f needs about ${CLASSICAL_QUERIES} queries on average at ${WIDTH} bits before it finds a pair x, x ⊕ s with the same output. Simon’s method needs about 7 measurements. At this size the gap is small. It grows quickly with the width: about n measurements against about 2^(n/2) queries.`,
    ],
    links: [SIMON, KAPLAN],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: findPeriodStarter, apiHint: PERIOD_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: findPeriodSolution,
    title: 'Gaussian elimination over GF(2)',
    prediction: `Every fresh game is won: 100% success, with about 7 measurements per game. The chance that ${MEASUREMENT_LIMIT} measurements are not enough is below 2 in a million.`,
    explanation: `Every measurement y satisfies y · s = 0, so each one is a linear equation about s. The program keeps the equations reduced, skips the ones that add nothing, and stops at ${WIDTH - 1} independent equations. Then exactly two values solve all of them: 0 and s. A period is never 0, so the answer is the other one. The number of measurements grows like the width n, not like 2^(n/2). The lab’s control target is a random permutation with no period. There the same program still finds a vector after ${WIDTH - 1} equations, but the check against f refuses it, because there is no hidden structure for the measurements to describe. That is the fix that the page describes: remove the hidden period.`,
  },
  createGame: () => createSimonChallenge('find-period'),
};

export const forgeCbcMac: StudentExercise<number | Forgery> = {
  id: 'simon-forge-cbc-mac',
  label: 'Forge a CBC-MAC tag with the period',
  description:
    'This is the lab’s toy CBC-MAC on 5-bit blocks. The function f(b, m) = MAC(α_b ‖ m) has the period (1, Δ). Find it with measurements, then put a real tag on a message that you never asked about.',
  inputHint: `Return message, tag. The message is bytes([first block, second block]): the first block is 0 (α₀) or 1 (α₁), the second block is 0 to ${2 ** BLOCK_BITS - 1}. The tag is bytes([t]) with t from 0 to ${2 ** BLOCK_BITS - 1}.`,
  apiHint: FORGE_API,
  metric: {
    kind: 'forgery',
    explanation: `Success is the share of fresh games in which your message was new and the lab’s CBC-MAC gave it exactly your tag. The result is about this lab’s ${BLOCK_BITS}-bit toy MAC. It says nothing about a real CBC-MAC with 128-bit blocks.`,
  },
  card: {
    construction: `Two-block CBC-MAC: MAC(m₁ ‖ m₂) = E(E(m₁) ⊕ m₂). E is a secret ${BLOCK_BITS}-bit permutation, made from a new 16-byte key in every game. The first block is α₀ = 0 or α₁ = 1. Then f(b, m) = MAC(α_b ‖ m) satisfies f(b ⊕ 1, m ⊕ Δ) = f(b, m), with Δ = E(α₀) ⊕ E(α₁).`,
    game: `oracle.measure() runs one round of the circuit on f and returns a ${WIDTH}-bit y. oracle.tag(message) gives you the real tag of one message. Return a different message with a tag that the lab’s MAC accepts.`,
    budget: `${MEASUREMENT_LIMIT} measurements and ${TAG_QUERY_LIMIT} tag query per game. oracle.info() is free, up to ${INFO_LIMIT} calls. You return one forgery per game.`,
    predict: 'Before you run, decide how often you would win without the period, by guessing a tag or by guessing Δ.',
    notes: [
      'The starter calls recover(oracle). Paste your program from the first exercise into it: f has a period here too, and the same program finds it.',
      `The period s is a ${WIDTH}-bit number whose bit 5 is 1. Its bits 4 to 0 are Δ: s & 31 in Python.`,
      `Classically you would ask for about ${CLASSICAL_QUERIES} tags until two messages share one. This game gives you ${TAG_QUERY_LIMIT} tag query, so Δ has to come from the measurements.`,
    ],
    links: [KAPLAN],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: forgeCbcMacStarter, apiHint: FORGE_API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: forgeCbcMacSolution,
    title: 'Move a real tag with Δ',
    prediction: 'Every fresh game is won: 100% success. A program without the period wins at most about 1 game in 15. A guessed Δ is right in 1 game of 31. A guessed tag does a little better: for the message α ‖ m, the tag α ⊕ m is right in 1 game of 16, because E(E(α) ⊕ m) = α ⊕ m whenever E(α) = α ⊕ m, and also by chance.',
    explanation:
      'The program finds the period as in the first exercise. Its bits 4 to 0 are Δ. It asks for the tag t of α₀ ‖ m. Then MAC(α₁ ‖ m ⊕ Δ) = E(E(α₁) ⊕ m ⊕ E(α₀) ⊕ E(α₁)) = E(E(α₀) ⊕ m) = t, so the same tag fits a message that was never sent. The key itself is never found. The attack needs superposition access to the keyed MAC, which no deployed system offers. The defence is a design that gives the attacker no function with a period. On the lab’s control target, a random permutation without a period, the equations reach rank 6 and only s = 0 is left.',
  },
  createGame: () => createSimonChallenge('forge-cbc-mac'),
};

export function mountSimonChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [findPeriod, forgeCbcMac],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover a hidden period from simulated quantum measurements, then use a period to forge a MAC tag.',
    intro:
      `Above, the page ran Simon’s algorithm for you. Now you write its classical half yourself in Python. Your program asks for measurements, and each one is a linear equation about a secret ${WIDTH}-bit period. You solve the equations, and then you use the period of the toy CBC-MAC to forge a tag.`,
    rules: `Every game builds a new ${WIDTH}-bit target with new keys, using the lab’s own code. One measurement is one complete round of the circuit in the lab’s simulator. You may ask for ${MEASUREMENT_LIMIT} measurements per game, and the forgery game also gives you ${TAG_QUERY_LIMIT} tag query: the real tag of one message. You win the first exercise when your number is the period of f, checked on all ${DOMAIN} inputs. You win the second when your message is new and the lab’s CBC-MAC gives it your tag. An exception, one call too many, a wrong return type or a timeout stops the run as an error. It is never counted as a win.`,
    runtimeHint:
      'Every game starts your program again from the beginning, with new keys. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds is stopped, and the next run starts clean.',
    traceHint:
      'This shows every oracle call of the last game and what your program received: info(), each measurement and the tag. The keys and the period are never shown to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Write down how many measurements you expect to need, and how often a random guess wins each exercise.',
        'Run the first starter with Step one. Check that the measurement it prints shares an even number of 1 bits with the period that the result shows.',
        'Write the elimination over GF(2). Count how many measurements added nothing, and explain why some do.',
        'Use the period to forge a tag, and compare your measured success with your prediction.',
        `At the top of the page, choose the target "No period (control)" and press "Run to a verdict". Explain why its rank reaches ${WIDTH}, and what that means for someone who designs a MAC.`,
      ],
      handIn: 'Hand in your two programs, the exported results and two sentences that answer the last step.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'simon-period-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'simon-period-challenge.json',
    onMount: (mounted) => {
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('return annotation')) item.innerHTML = QUICK_REFERENCE;
        else if (text.includes('byte format on the card')) item.remove();
      }
      // The section and the box inside it carry the same name. A screen reader needs two different names.
      const printed = mounted.querySelector('#student-output');
      printed?.removeAttribute('aria-labelledby');
      printed?.setAttribute('aria-label', 'Printed text');
    },
  });
}
