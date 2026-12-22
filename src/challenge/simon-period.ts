/**
 * Challenge game: recover the hidden period of the lab's Even-Mansour function from Simon
 * measurements, then use the same idea to forge a tag of the lab's toy CBC-MAC.
 *
 * The quantum part is the lab's own statevector simulation: every measurement is one complete
 * round of `simonRound` on the target's function table. The student's program sees only the
 * measured outcomes and, in the forgery game, one ordinary tag. Every game builds a new target with
 * new keys through the lab's own `makeEvenMansourTarget` and `makeCbcMacTarget`, and the answer is
 * judged with the lab's own `verifyPeriod` and the lab's own MAC table. Nothing here re-implements
 * the constructions.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type KitMethod,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { makeCbcMacTarget, makeEvenMansourTarget, type Target } from '../crypto/targets';
import { toBits } from '../math/gf2';
import { simonRound, verifyPeriod } from '../quantum/simon';

export type SimonExercise = 'find-period' | 'forge-cbc-mac';

/** Every target in the Challenge has 6 input bits, the largest width of the lab. */
export const WIDTH = 6;
/** The CBC-MAC block: one selector bit plus a 5-bit block make the 6-bit input. */
export const BLOCK_BITS = WIDTH - 1;
/** The two public first blocks of the lab's CBC-MAC target. */
export const ALPHA0 = 0;
export const ALPHA1 = 1;
/** Measurements per game. The worked program needs about 7. */
export const MEASUREMENT_LIMIT = 32;
/** Ordinary tag queries per game in the forgery exercise. */
export const TAG_QUERY_LIMIT = 1;
/** `oracle.info()` is free and always returns the same values within one game. */
export const INFO_LIMIT = 8;
/**
 * The shared runner's own cap on counted calls. It is one above the most that a game allows, so the
 * game's own limits always refuse first, with the same words as the Python kit.
 */
export const BACKSTOP = MEASUREMENT_LIMIT + TAG_QUERY_LIMIT + 1;
/** The lab's expected classical cost at 6 bits: sqrt(pi/2 * 2^6) = 10.03 queries before a repeat gives the period. */
export const CLASSICAL_QUERIES = Math.round(Math.sqrt((Math.PI / 2) * 2 ** WIDTH));

/** A uniform number in [0, 1). The measurements use two per round. */
export type Uniform = () => number;

const systemUniform: Uniform = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

const bits = (value: number, width = WIDTH): string => `${toBits(value, width)} (${value})`;

/** One two-block message of the forgery game: a first block α₀ or α₁, then a 5-bit block. */
export interface Message {
  readonly first: number;
  readonly second: number;
  /** The input x = 32 · b + m of the lab's function f(b, m) = MAC(α_b ‖ m). */
  readonly index: number;
}

export interface Forgery {
  readonly message: Message;
  readonly tag: number;
}

const messageText = (message: Message): string => `bytes([${message.first}, ${message.second}])`;

/** Read one message, as `tag()` receives it and as `forge()` returns it. */
export function readMessage(value: unknown, where: string): Message {
  if (!(value instanceof Uint8Array)) {
    throw new Error(`${where} must be bytes with one byte per block, for example bytes([0, 5]).`);
  }
  if (value.length !== 2) {
    throw new Error(`${where} must be exactly 2 bytes, one per block, but it has ${value.length}.`);
  }
  const first = value[0]!;
  const second = value[1]!;
  if (first !== ALPHA0 && first !== ALPHA1) {
    throw new Error(`${where}: the first block must be α₀ = ${ALPHA0} or α₁ = ${ALPHA1} in this game, but it is ${first}.`);
  }
  if (second >= 2 ** BLOCK_BITS) {
    throw new Error(`${where}: the second block is a ${BLOCK_BITS}-bit value from 0 to ${2 ** BLOCK_BITS - 1}, but it is ${second}.`);
  }
  const selector = first === ALPHA0 ? 0 : 1;
  return { first, second, index: (selector << BLOCK_BITS) | second };
}

function readTag(value: unknown): number {
  if (!(value instanceof Uint8Array) || value.length !== 1) {
    throw new Error('The tag must be exactly 1 byte, for example bytes([17]), as oracle.tag() returns it.');
  }
  if (value[0]! >= 2 ** BLOCK_BITS) {
    throw new Error(`The tag is a ${BLOCK_BITS}-bit value from 0 to ${2 ** BLOCK_BITS - 1}, but it is ${value[0]}.`);
  }
  return value[0]!;
}

/** The answer of the first exercise: one whole number from 0 to 63. */
export function readPeriod(raw: unknown): number {
  if (typeof raw === 'boolean') {
    throw new Error('recover(oracle) returned True or False. Return the period as a whole number (int) from 0 to 63.');
  }
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < 2 ** WIDTH) return raw;
  if (typeof raw === 'number') {
    throw new Error(`The period has ${WIDTH} bits: return a whole number from 0 to ${2 ** WIDTH - 1}, but your program returned ${raw}.`);
  }
  if (raw instanceof Uint8Array) {
    throw new Error('recover(oracle) must return the period as a whole number (int), not bytes. For example: return 45.');
  }
  if (typeof raw === 'string') {
    throw new Error('recover(oracle) must return the period as a whole number (int), not text. int(text, 2) turns a bit string into a number.');
  }
  throw new Error('recover(oracle) must return the period as one whole number (int) from 0 to 63.');
}

/** The answer of the second exercise. The page turns `return message, tag` into { message, tag }. */
export function readForgery(raw: unknown): Forgery {
  const shape = 'forge(oracle) must return two bytes values: return message, tag. The message is bytes([first_block, second_block]) and the tag is bytes([t]).';
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw instanceof Uint8Array) throw new Error(shape);
  const keys = Object.keys(raw);
  if (keys.length !== 2 || !keys.includes('message') || !keys.includes('tag')) throw new Error(shape);
  const { message, tag } = raw as { message: unknown; tag: unknown };
  return { message: readMessage(message, 'The forged message'), tag: readTag(tag) };
}

export interface PeriodEvaluation {
  /** f(x) = f(x ⊕ s) for all 64 inputs and s ≠ 0: the lab's own `verifyPeriod`. */
  readonly isPeriod: boolean;
  readonly won: boolean;
  /** The first input where f(x) and f(x ⊕ s) differ, or null. */
  readonly failure: { readonly x: number } | null;
}

/** Judge a claimed period with the lab's fail-closed check over the whole domain. */
export function evaluatePeriod(answer: number, target: Target): PeriodEvaluation {
  const verdict = verifyPeriod(target.table, target.n, answer);
  return {
    isPeriod: verdict.holds,
    won: verdict.holds,
    failure: verdict.firstFailure ? { x: verdict.firstFailure.x } : null,
  };
}

/** Say what happened in plain words, naming the first condition that failed. */
export function explainPeriod(
  result: PeriodEvaluation,
  answer: number,
  target: Target,
  measurements: number,
): { readonly title: string; readonly detail: string } {
  const period = target.truePeriod ?? 0;
  if (result.won) {
    return {
      title: 'Period found',
      detail: `s = ${bits(answer)} is the hidden period: f(x) = f(x ⊕ s) holds for all ${2 ** WIDTH} inputs. It is the key k₁ of this game’s Even-Mansour cipher. You used ${measurements} ${measurements === 1 ? 'measurement' : 'measurements'}. A classical search for a pair x, x ⊕ s with the same output needs about ${CLASSICAL_QUERIES} queries of f on average at this size.`,
    };
  }
  if (answer === 0) {
    return {
      title: 'Not the period',
      detail: `0 is never a period. s = 0 solves every equation y · s = 0, so it is always one of the solutions. The period is the other one. In this game the period was ${bits(period)}.`,
    };
  }
  const x = result.failure?.x ?? 0;
  return {
    title: 'Not the period',
    detail: `f(${toBits(x, WIDTH)}) and f(${toBits(x, WIDTH)} ⊕ ${toBits(answer, WIDTH)}) are different, so ${answer} is not a period. In this game the period was ${bits(period)}. Keep measuring until you have ${WIDTH - 1} independent equations.`,
  };
}

export interface ForgeryEvaluation {
  /** The message was never sent to `tag()`. */
  readonly fresh: boolean;
  /** The lab's CBC-MAC gives the message exactly this tag. */
  readonly verifies: boolean;
  readonly won: boolean;
  readonly realTag: number;
}

/** Check a forgery against the lab's MAC table. `queried` is the message sent to `tag()`, if any. */
export function evaluateForgery(forgery: Forgery, target: Target, queried: Message | null): ForgeryEvaluation {
  const fresh = queried === null || queried.index !== forgery.message.index;
  const realTag = target.table[forgery.message.index]!;
  const verifies = realTag === forgery.tag;
  return { fresh, verifies, won: fresh && verifies, realTag };
}

export function explainForgery(
  result: ForgeryEvaluation,
  forgery: Forgery,
  target: Target,
  measurements: number,
): { readonly title: string; readonly detail: string } {
  const period = target.truePeriod ?? 0;
  const delta = period & (2 ** BLOCK_BITS - 1);
  if (result.won) {
    return {
      title: 'Forgery accepted',
      detail: `The lab’s CBC-MAC gives ${messageText(forgery.message)} the tag ${forgery.tag}, and your program never asked for the tag of this message. You used ${measurements} ${measurements === 1 ? 'measurement' : 'measurements'} and at most ${TAG_QUERY_LIMIT} tag query. A classical search for two messages with the same tag needs about ${CLASSICAL_QUERIES} tag queries on average at this size.`,
    };
  }
  if (!result.fresh) {
    return {
      title: 'Not a new message',
      detail: `Your program asked for the tag of ${messageText(forgery.message)}. A forgery must carry a message whose tag the oracle never gave you.`,
    };
  }
  return {
    title: 'The tag does not verify',
    detail: `The real tag of ${messageText(forgery.message)} is ${result.realTag}, not ${forgery.tag}. In this game Δ = E(α₀) ⊕ E(α₁) was ${bits(delta, BLOCK_BITS)}, so the period was ${bits(period)}.`,
  };
}

export interface SimonGameOptions {
  /** A fixed target for tests. Real games always build a new one with new keys. */
  readonly target?: Target;
  /** Fixed measurement randomness for tests. Real games use the platform's generator. */
  readonly random?: Uniform;
}

/** A new target with new keys, built by the lab's own code. */
export function newTarget(exercise: SimonExercise): Promise<Target> {
  return exercise === 'find-period' ? makeEvenMansourTarget(WIDTH) : makeCbcMacTarget(WIDTH);
}

/** What `oracle.info()` returns. It holds no secret. */
export function publicInfo(exercise: SimonExercise): WireValue {
  return exercise === 'find-period'
    ? { n: WIDTH, measurements: MEASUREMENT_LIMIT }
    : {
      n: WIDTH,
      block_bits: BLOCK_BITS,
      alpha0: ALPHA0,
      alpha1: ALPHA1,
      measurements: MEASUREMENT_LIMIT,
      tag_queries: TAG_QUERY_LIMIT,
    };
}

const isEmpty = (argument: unknown): boolean => Array.isArray(argument) && argument.length === 0;

/** One fresh game for the browser Challenge. */
export async function createSimonChallenge(
  exercise: SimonExercise,
  options: SimonGameOptions = {},
): Promise<StudentGame<number | Forgery>> {
  const target = options.target ?? await newTarget(exercise);
  const random = options.random ?? systemUniform;
  const info = publicInfo(exercise);
  let infoCalls = 0;
  let measurements = 0;
  let tagQueries = 0;
  let queried: Message | null = null;

  const methods: Record<string, KitMethod> = {
    info: {
      counted: false,
      run(argument: unknown): WireValue {
        if (!isEmpty(argument)) throw new Error('Call oracle.info() with nothing between the parentheses.');
        infoCalls += 1;
        if (infoCalls > INFO_LIMIT) throw new Error(`This game allows at most ${INFO_LIMIT} calls to oracle.info().`);
        return info;
      },
    },
    measure: {
      counted: true,
      run(argument: unknown): WireValue {
        if (!isEmpty(argument)) throw new Error('Call oracle.measure() with nothing between the parentheses.');
        measurements += 1;
        if (measurements > MEASUREMENT_LIMIT) {
          throw new Error(`This game allows ${MEASUREMENT_LIMIT} measurements, and your program asked for measurement number ${measurements}.`);
        }
        return simonRound(target.table, target.n, target.m, random(), random()).measured;
      },
    },
  };
  if (exercise === 'forge-cbc-mac') {
    methods.tag = {
      counted: true,
      run(argument: unknown): WireValue {
        tagQueries += 1;
        if (tagQueries > TAG_QUERY_LIMIT) {
          throw new Error(`This game allows ${TAG_QUERY_LIMIT} call to oracle.tag(). Use the period to make the second tag yourself.`);
        }
        const message = readMessage(argument, 'The message for oracle.tag()');
        queried = message;
        return Uint8Array.of(target.table[message.index]!);
      },
    };
  }

  if (exercise === 'find-period') {
    return createBudgetedGame<number>({
      // The method limits above decide first. The shared budget is only a backstop.
      budget: BACKSTOP,
      publicLimit: INFO_LIMIT + 1,
      methods,
      parseResult: readPeriod,
      judge(answer: number): KitJudgement {
        const result = evaluatePeriod(answer, target);
        return {
          won: result.won,
          ...explainPeriod(result, answer, target, measurements),
          record: {
            exercise,
            width: WIDTH,
            period: target.truePeriod,
            answer,
            answer_is_period: result.isPeriod,
            measurements,
          },
        };
      },
    }) as StudentGame<number | Forgery>;
  }

  return createBudgetedGame<Forgery>({
    budget: BACKSTOP,
    publicLimit: INFO_LIMIT + 1,
    methods,
    parseResult: readForgery,
    judge(answer: Forgery): KitJudgement {
      const result = evaluateForgery(answer, target, queried);
      const period = target.truePeriod ?? 0;
      const sent = queried as Message | null;
      return {
        won: result.won,
        ...explainForgery(result, answer, target, measurements),
        record: {
          exercise,
          width: WIDTH,
          period,
          delta: period & (2 ** BLOCK_BITS - 1),
          measurements,
          tag_queries: tagQueries,
          queried_message: sent ? [sent.first, sent.second] : null,
          forged_message: [answer.message.first, answer.message.second],
          forged_tag: answer.tag,
          real_tag: result.realTag,
          fresh_message: result.fresh,
          tag_verifies: result.verifies,
        },
      };
    },
  }) as StudentGame<number | Forgery>;
}
