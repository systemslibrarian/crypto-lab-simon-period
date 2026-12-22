import { readFileSync } from 'node:fs';
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { derivePermutation, publicPermutation } from '../crypto/prp';
import { makeCbcMacTarget, makeEvenMansourTarget, makeNoPeriodTarget, makeTextbookTarget, type Target } from '../crypto/targets';
import { candidatePeriods, dot, insert, newSystem, rank } from '../math/gf2';
import { simonDistribution, simonRound } from '../quantum/simon';
import {
  ALPHA0,
  ALPHA1,
  BLOCK_BITS,
  CLASSICAL_QUERIES,
  INFO_LIMIT,
  MEASUREMENT_LIMIT,
  TAG_QUERY_LIMIT,
  WIDTH,
  createSimonChallenge,
  evaluateForgery,
  evaluatePeriod,
  explainForgery,
  explainPeriod,
  newTarget,
  publicInfo,
  readForgery,
  readMessage,
  type Forgery,
  type SimonExercise,
} from './simon-period';

/** Values computed with the OpenSSL command line and Python integers, independently of src/ and python/. */
const fixture = JSON.parse(
  readFileSync(new URL('../../python/fixtures/simon-period.json', import.meta.url), 'utf8'),
) as {
  public_permutation: Record<'4' | '5' | '6', number[]>;
  even_mansour: { k1: number; k2: number; f: number[]; periods: number[]; distribution_times_4096: number[] };
  cbc_mac: {
    key_hex: string; E: number[]; delta: number; period: number; f: number[]; periods: number[];
    distribution_times_4096: number[]; queried_message: number[]; queried_tag: number; forged_message: number[]; forged_tag: number;
  };
};
const EM = fixture.even_mansour;
const CBC = fixture.cbc_mac;
const keyBytes = Uint8Array.from(CBC.key_hex.match(/../g)!, (pair) => parseInt(pair, 16));

afterEach(() => vi.restoreAllMocks());

/** The lab's own target builders, with the keys of the fixture instead of fresh random ones. */
async function fixtureEvenMansour(): Promise<Target> {
  const words = [EM.k1, EM.k2];
  vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
    (array as unknown as Uint32Array)[0] = words.shift()!;
    return array;
  });
  const target = await makeEvenMansourTarget(WIDTH);
  vi.restoreAllMocks();
  return target;
}

async function fixtureCbcMac(): Promise<Target> {
  vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
    (array as unknown as Uint8Array).set(keyBytes);
    return array;
  });
  const target = await makeCbcMacTarget(WIDTH);
  vi.restoreAllMocks();
  return target;
}

type Game = StudentGame<number | Forgery>;
const call = async (game: Game, method: string, argument: unknown = []): Promise<unknown> => game.oracles[method]!(argument);

/** The worked program's idea, with the lab's own GF(2) code: measure until rank n − 1, take the non-zero solution. */
async function solve(game: Game): Promise<{ period: number; free: number }> {
  let system = newSystem(WIDTH);
  while (rank(system) < WIDTH - 1) system = insert(system, (await call(game, 'measure')) as number).system;
  const free = [...Array(WIDTH).keys()].find((bit) => !system.pivots.includes(bit))!;
  return { period: candidatePeriods(system)[0]!, free };
}

async function forgeWith(game: Game, useDelta = true): Promise<Forgery> {
  const { period } = await solve(game);
  const delta = useDelta ? period & (2 ** BLOCK_BITS - 1) : 0;
  const tag = await call(game, 'tag', Uint8Array.of(ALPHA0, 5));
  return game.parseResult({ message: Uint8Array.of(ALPHA1, 5 ^ delta), tag }) as Forgery;
}

const forgery = (first: number, second: number, tag: number): Forgery =>
  readForgery({ message: Uint8Array.of(first, second), tag: Uint8Array.of(tag) });

describe('Simon Period Challenge', () => {
  it('pins the width, the limits and what info() discloses', async () => {
    expect([WIDTH, BLOCK_BITS, ALPHA0, ALPHA1]).toEqual([6, 5, 0, 1]);
    expect([MEASUREMENT_LIMIT, TAG_QUERY_LIMIT, INFO_LIMIT, CLASSICAL_QUERIES]).toEqual([32, 1, 8, 10]);
    expect(publicInfo('find-period')).toEqual({ n: 6, measurements: 32 });
    expect(publicInfo('forge-cbc-mac')).toEqual({ n: 6, block_bits: 5, alpha0: 0, alpha1: 1, measurements: 32, tag_queries: 1 });
    const period = await createSimonChallenge('find-period', { target: await fixtureEvenMansour() });
    expect(await call(period, 'info')).toEqual({ n: 6, measurements: 32 });
    expect(Object.keys(period.oracles).sort()).toEqual(['info', 'measure']);
    const mac = await createSimonChallenge('forge-cbc-mac', { target: await fixtureCbcMac() });
    expect(await call(mac, 'info')).toEqual(publicInfo('forge-cbc-mac'));
    expect(Object.keys(mac.oracles).sort()).toEqual(['info', 'measure', 'tag']);
  });

  it('reproduces the OpenSSL fixture with the lab’s own targets and simulator', async () => {
    for (const n of [4, 5, 6] as const) expect([...(await publicPermutation(n)).table]).toEqual(fixture.public_permutation[n]);
    expect([...(await derivePermutation(5, keyBytes)).table]).toEqual(CBC.E);

    const em = await fixtureEvenMansour();
    expect([...em.table]).toEqual(EM.f);
    expect(em.truePeriod).toBe(EM.k1);
    const cbc = await fixtureCbcMac();
    expect([...cbc.table]).toEqual(CBC.f);
    expect(cbc.truePeriod).toBe(CBC.period);
    expect(CBC.period).toBe(32 | CBC.delta);

    for (const [target, wanted] of [[em, EM.distribution_times_4096], [cbc, CBC.distribution_times_4096]] as const) {
      const exact = simonDistribution(target.table, target.n, target.m);
      exact.forEach((p, y) => expect(p * 4096).toBeCloseTo(wanted[y]!, 9));
    }
    expect(evaluatePeriod(EM.k1, em)).toMatchObject({ won: true, isPeriod: true });
    const fixed = forgery(CBC.forged_message[0]!, CBC.forged_message[1]!, CBC.forged_tag);
    const asked = readMessage(Uint8Array.from(CBC.queried_message), 'm');
    expect(evaluateForgery(fixed, cbc, asked)).toMatchObject({ fresh: true, verifies: true, won: true });
    expect(CBC.queried_tag).toBe(CBC.forged_tag);
  });

  it('wins fresh games with the worked logic, and the control never wins', async () => {
    for (let trial = 0; trial < 3; trial += 1) {
      const game = await createSimonChallenge('find-period');
      const { period } = await solve(game);
      expect(await game.finish(game.parseResult(period))).toMatchObject({ won: true, title: 'Period found' });

      // The control leaves the free bit of s at 0: it keeps only the bits that the equations force.
      const control = await createSimonChallenge('find-period');
      const solved = await solve(control);
      const lost = await control.finish(control.parseResult(solved.period ^ (1 << solved.free)));
      expect(lost).toMatchObject({ won: false, title: 'Not the period' });

      const mac = await createSimonChallenge('forge-cbc-mac');
      expect(await mac.finish(await forgeWith(mac))).toMatchObject({ won: true, title: 'Forgery accepted' });
      const plain = await createSimonChallenge('forge-cbc-mac');
      expect(await plain.finish(await forgeWith(plain, false))).toMatchObject({ won: false, title: 'The tag does not verify' });
    }
  });

  it('builds a new target with new keys and new measurements for every game', async () => {
    const periods = new Set<number>();
    const tables = new Set<string>();
    for (let trial = 0; trial < 12; trial += 1) {
      const game = await createSimonChallenge('find-period');
      periods.add((await solve(game)).period);
      const mac = await createSimonChallenge('forge-cbc-mac');
      tables.add(String(await call(mac, 'tag', Uint8Array.of(0, 0))) + String(await call(mac, 'measure')));
    }
    expect(periods.size).toBeGreaterThan(3);
    expect(tables.size).toBeGreaterThan(3);
    // The first exercise measures the lab's Even-Mansour function, the second its CBC-MAC function.
    expect([(await newTarget('find-period')).id, (await newTarget('forge-cbc-mac')).id]).toEqual(['even-mansour', 'cbc-mac']);
    // Measurements come from the platform generator in real games, and every one is orthogonal to the period.
    const target = await fixtureEvenMansour();
    const game = await createSimonChallenge('find-period', { target });
    const seen = new Set<number>();
    for (let index = 0; index < MEASUREMENT_LIMIT; index += 1) {
      const y = (await call(game, 'measure')) as number;
      expect(dot(y, EM.k1)).toBe(0);
      seen.add(y);
    }
    expect(seen.size).toBeGreaterThan(8);
    // Each measurement is the lab's simonRound with two new uniform numbers: one reads the output register, one the input.
    const draws = [0.03, 0.97, 0.51, 0.08, 0.88, 0.42, 0.27, 0.73];
    const queue = [...draws];
    const injected = await createSimonChallenge('find-period', { target, random: () => queue.shift()! });
    for (let index = 0; index < draws.length / 2; index += 1) {
      const wanted = simonRound(target.table, target.n, target.m, draws[2 * index]!, draws[2 * index + 1]!).measured;
      expect(await call(injected, 'measure')).toBe(wanted);
    }
  });

  it('judges a period by the lab’s full-domain check only', async () => {
    const em = await fixtureEvenMansour();
    expect(evaluatePeriod(EM.k1, em).won).toBe(true);
    for (const wrong of [0, EM.k1 ^ 1, EM.k1 ^ 32, 63]) expect(evaluatePeriod(wrong, em)).toMatchObject({ won: false, isPeriod: false });
    // The lab's target without a period refuses every answer, including the worked program's.
    const control = await makeNoPeriodTarget(WIDTH);
    for (let s = 0; s < 64; s += 1) expect(evaluatePeriod(s, control).won).toBe(false);
    const game = await createSimonChallenge('find-period', { target: control });
    const answer = (await solve(game)).period;
    expect(await game.finish(game.parseResult(answer))).toMatchObject({ won: false, title: 'Not the period' });
    // Any periodic target is judged the same way: the textbook function's period wins.
    const textbook = await makeTextbookTarget(WIDTH);
    expect(evaluatePeriod(textbook.truePeriod!, textbook).won).toBe(true);
  });

  it('needs a new message and a tag that verifies, each on its own', async () => {
    const cbc = await fixtureCbcMac();
    const asked = readMessage(Uint8Array.of(0, 5), 'm');
    const conditions = (answer: Forgery, queried = asked): unknown => {
      const { fresh, verifies, won } = evaluateForgery(answer, cbc, queried);
      return { fresh, verifies, won };
    };
    const tagOf = (first: number, second: number): number => CBC.f[(first << 5) | second]!;
    expect(conditions(forgery(1, 5 ^ CBC.delta, CBC.queried_tag))).toEqual({ fresh: true, verifies: true, won: true });
    expect(conditions(forgery(0, 5, CBC.queried_tag))).toEqual({ fresh: false, verifies: true, won: false });
    expect(conditions(forgery(1, 5 ^ CBC.delta, CBC.queried_tag ^ 1))).toEqual({ fresh: true, verifies: false, won: false });
    expect(conditions(forgery(1, 5, CBC.queried_tag))).toEqual({ fresh: true, verifies: false, won: false });
    expect(conditions(forgery(0, 5, CBC.queried_tag ^ 1))).toEqual({ fresh: false, verifies: false, won: false });
    // Without a tag query every message is new; the reverse direction works as well.
    expect(conditions(forgery(0, 9, tagOf(0, 9)), null as never)).toEqual({ fresh: true, verifies: true, won: true });
    expect(conditions(forgery(0, 9 ^ CBC.delta, tagOf(1, 9)), readMessage(Uint8Array.of(1, 9), 'm'))).toMatchObject({ won: true });
  });

  it('explains every outcome in plain words', async () => {
    const em = await fixtureEvenMansour();
    const say = (answer: number, used = 7): { title: string; detail: string } =>
      explainPeriod(evaluatePeriod(answer, em), answer, em, used);
    expect(say(EM.k1)).toEqual({
      title: 'Period found',
      detail: 's = 101101 (45) is the hidden period: f(x) = f(x ⊕ s) holds for all 64 inputs. It is the key k₁ of this game’s Even-Mansour cipher. You used 7 measurements. A classical search for a pair x, x ⊕ s with the same output needs about 10 queries of f on average at this size.',
    });
    expect(say(EM.k1, 1).detail).toContain('You used 1 measurement.');
    expect(say(0)).toEqual({
      title: 'Not the period',
      detail: '0 is never a period. s = 0 solves every equation y · s = 0, so it is always one of the solutions. The period is the other one. In this game the period was 101101 (45).',
    });
    expect(say(44)).toEqual({
      title: 'Not the period',
      detail: 'f(000000) and f(000000 ⊕ 101100) are different, so 44 is not a period. In this game the period was 101101 (45). Keep measuring until you have 5 independent equations.',
    });

    const cbc = await fixtureCbcMac();
    const asked = readMessage(Uint8Array.of(0, 5), 'm');
    const tell = (answer: Forgery): { title: string; detail: string } =>
      explainForgery(evaluateForgery(answer, cbc, asked), answer, cbc, 6);
    expect(tell(forgery(1, 5 ^ CBC.delta, CBC.queried_tag))).toEqual({
      title: 'Forgery accepted',
      detail: `The lab’s CBC-MAC gives bytes([1, ${5 ^ CBC.delta}]) the tag ${CBC.queried_tag}, and your program never asked for the tag of this message. You used 6 measurements and at most 1 tag query. A classical search for two messages with the same tag needs about 10 tag queries on average at this size.`,
    });
    expect(tell(forgery(0, 5, CBC.queried_tag))).toEqual({
      title: 'Not a new message',
      detail: 'Your program asked for the tag of bytes([0, 5]). A forgery must carry a message whose tag the oracle never gave you.',
    });
    expect(tell(forgery(0, 5, CBC.queried_tag ^ 1)).title).toBe('Not a new message');
    const real = CBC.f[32 | 5]!;
    expect(tell(forgery(1, 5, (real + 1) % 32))).toEqual({
      title: 'The tag does not verify',
      detail: `The real tag of bytes([1, 5]) is ${real}, not ${(real + 1) % 32}. In this game Δ = E(α₀) ⊕ E(α₁) was 01001 (9), so the period was 101001 (41).`,
    });
  });

  it('stops the game on a wrong argument, a wrong answer or one call too many', async () => {
    const fresh = async (exercise: SimonExercise = 'find-period'): Promise<Game> =>
      createSimonChallenge(exercise, { target: exercise === 'find-period' ? await fixtureEvenMansour() : await fixtureCbcMac() });

    await expect(call(await fresh(), 'info', 1)).rejects.toThrow('Call oracle.info() with nothing between the parentheses.');
    await expect(call(await fresh(), 'info', null)).rejects.toThrow('nothing between the parentheses');
    await expect(call(await fresh(), 'measure', 5)).rejects.toThrow('Call oracle.measure() with nothing between the parentheses.');
    await expect(call(await fresh(), 'measure', [5])).rejects.toThrow('nothing between the parentheses');

    const busy = await fresh();
    for (let index = 0; index < INFO_LIMIT; index += 1) await call(busy, 'info');
    await expect(call(busy, 'info')).rejects.toThrow('This game allows at most 8 calls to oracle.info().');
    for (const exercise of ['find-period', 'forge-cbc-mac'] as const) {
      const greedy = await fresh(exercise);
      for (let index = 0; index < MEASUREMENT_LIMIT; index += 1) await call(greedy, 'measure');
      await expect(call(greedy, 'measure')).rejects.toThrow('This game allows 32 measurements, and your program asked for measurement number 33.');
    }
    const twice = await fresh('forge-cbc-mac');
    await call(twice, 'tag', Uint8Array.of(0, 1));
    await expect(call(twice, 'tag', Uint8Array.of(0, 2))).rejects.toThrow('This game allows 1 call to oracle.tag().');
    // After all 33 allowed calls, the next one is refused by the game's own limit, as in the Python kit.
    const full = await fresh('forge-cbc-mac');
    await call(full, 'tag', Uint8Array.of(0, 1));
    for (let index = 0; index < MEASUREMENT_LIMIT; index += 1) await call(full, 'measure');
    await expect(call(full, 'measure')).rejects.toThrow('This game allows 32 measurements, and your program asked for measurement number 33.');
    const late = await fresh('forge-cbc-mac');
    for (let index = 0; index < MEASUREMENT_LIMIT; index += 1) await call(late, 'measure');
    await call(late, 'tag', Uint8Array.of(0, 1));
    await expect(call(late, 'tag', Uint8Array.of(0, 2))).rejects.toThrow('This game allows 1 call to oracle.tag().');
    for (const [message, says] of [
      [Uint8Array.of(2, 1), 'the first block must be α₀ = 0 or α₁ = 1'],
      [Uint8Array.of(0, 32), 'the second block is a 5-bit value from 0 to 31'],
      [Uint8Array.of(0), 'must be exactly 2 bytes'],
      [[0, 1], 'must be bytes with one byte per block'],
      [[Uint8Array.of(0, 1), Uint8Array.of(0, 2)], 'must be bytes with one byte per block'],
    ] as const) {
      await expect(call(await fresh('forge-cbc-mac'), 'tag', message)).rejects.toThrow(says);
    }

    const period = await fresh();
    for (const [raw, says] of [
      [true, 'returned True or False'],
      [64, 'return a whole number from 0 to 63, but your program returned 64'],
      [-1, 'but your program returned -1'],
      [2.5, 'but your program returned 2.5'],
      ['45', 'not text'],
      [Uint8Array.of(45), 'not bytes'],
      [[45], 'one whole number (int) from 0 to 63'],
      [null, 'one whole number (int) from 0 to 63'],
    ] as const) {
      expect(() => period.parseResult(raw), String(raw)).toThrow(says);
    }
    expect(period.parseResult(45)).toBe(45);

    const mac = await fresh('forge-cbc-mac');
    const good = Uint8Array.of(1, 3);
    for (const [raw, says] of [
      [[good, Uint8Array.of(1)], 'must return two bytes values'],
      [{ message: good }, 'must return two bytes values'],
      [{ message: good, tag: Uint8Array.of(1), extra: 1 }, 'must return two bytes values'],
      [7, 'must return two bytes values'],
      [{ message: Uint8Array.of(1, 3, 0), tag: Uint8Array.of(1) }, 'The forged message must be exactly 2 bytes'],
      [{ message: Uint8Array.of(2, 3), tag: Uint8Array.of(1) }, 'The forged message: the first block'],
      [{ message: good, tag: Uint8Array.of(1, 2) }, 'The tag must be exactly 1 byte'],
      [{ message: good, tag: 1 }, 'The tag must be exactly 1 byte'],
      [{ message: good, tag: Uint8Array.of(32) }, 'The tag is a 5-bit value from 0 to 31, but it is 32.'],
    ] as const) {
      expect(() => mac.parseResult(raw), JSON.stringify(raw)).toThrow(says);
    }
  });

  it('keeps a post-game record of what happened', async () => {
    const em = await fixtureEvenMansour();
    const game = await createSimonChallenge('find-period', { target: em });
    await call(game, 'measure');
    await call(game, 'measure');
    const outcome = await game.finish(game.parseResult(EM.k1));
    expect(outcome.record).toEqual({ exercise: 'find-period', width: 6, period: 45, answer: 45, answer_is_period: true, measurements: 2 });
    expect(outcome.queries.map((query) => query.method)).toEqual(['measure', 'measure']);
    const wrong = await createSimonChallenge('find-period', { target: em });
    const missed = await wrong.finish(wrong.parseResult(EM.k1 ^ 1));
    expect(missed.record).toEqual({ exercise: 'find-period', width: 6, period: 45, answer: 44, answer_is_period: false, measurements: 0 });

    const cbc = await fixtureCbcMac();
    const mac = await createSimonChallenge('forge-cbc-mac', { target: cbc });
    await call(mac, 'measure');
    const tag = (await call(mac, 'tag', Uint8Array.of(0, 5))) as Uint8Array;
    expect([...tag]).toEqual([CBC.queried_tag]);
    const lost = await mac.finish(mac.parseResult({ message: Uint8Array.of(1, 5), tag }));
    expect(lost.record).toEqual({
      exercise: 'forge-cbc-mac', width: 6, period: CBC.period, delta: CBC.delta, measurements: 1, tag_queries: 1,
      queried_message: [0, 5], forged_message: [1, 5], forged_tag: CBC.queried_tag, real_tag: CBC.f[37],
      fresh_message: true, tag_verifies: false,
    });
    expect(lost.queries.map((query) => query.method)).toEqual(['measure', 'tag']);

    const again = await createSimonChallenge('forge-cbc-mac', { target: cbc });
    const same = (await call(again, 'tag', Uint8Array.of(0, 5))) as Uint8Array;
    const replay = await again.finish(again.parseResult({ message: Uint8Array.of(0, 5), tag: same }));
    expect(replay).toMatchObject({ won: false, title: 'Not a new message' });
    expect(replay.record).toMatchObject({ queried_message: [0, 5], fresh_message: false, tag_verifies: true });
  });
});
