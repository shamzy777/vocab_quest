import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toLocaleDateString();

function localStorageFor(backing) {
  return {
    getItem: key => backing.has(key) ? backing.get(key) : null,
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: key => backing.delete(key),
    clear: () => backing.clear()
  };
}

function load(relativeRoot, backing) {
  const errors = [];
  const context = vm.createContext({
    localStorage: localStorageFor(backing),
    console: { log() {}, warn() {}, error(...args) { errors.push(args); } },
    alert() {},
    setTimeout,
    clearTimeout
  });
  const root = path.join(projectRoot, relativeRoot);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(projectRoot, 'js/bricks.js'), 'utf8'), context);
  return { context, errors };
}

function evaluate(context, expression) {
  return vm.runInContext(expression, context);
}

function seed(namespace, streak, learned = [1, 2, 3]) {
  return new Map([
    [`${namespace}:streak`, String(streak)],
    [`${namespace}:lastStreakDate`, today],
    [`${namespace}:dailyStatus`, JSON.stringify({ date: today, learnCompleted: true, reviewCompleted: true })],
    [`${namespace}:learnedWords`, JSON.stringify(learned)]
  ]);
}

// A/B/E: reward boundaries and once-per-calendar-day behavior.
for (const [streak, expected] of [[1, 1], [9, 1], [10, 2], [19, 2], [20, 3], [30, 4]]) {
  const backing = seed('vq:junior', streak);
  const { context } = load('.', backing);
  assert.equal(evaluate(context, `BrickRewards.rewardForStreak(${streak})`), expected);
  const first = evaluate(context, `BrickRewards.claimDailyReward('day-${streak}')`);
  assert.equal(first.granted, true);
  assert.equal(first.count, expected);
  const duplicate = evaluate(context, `BrickRewards.claimDailyReward('day-${streak}')`);
  assert.equal(duplicate.granted, false);
  assert.equal(duplicate.reason, 'already-claimed');
  assert.equal(JSON.parse(backing.get('vq:junior:brickInventory')).length, expected);
  assert.equal(backing.get('vq:junior:brickRewardDate'), `day-${streak}`);
}

// F/G: a following calendar day can claim again, and reload retains inventory/build.
const persistence = seed('vq:junior', 10);
const firstContext = load('.', persistence).context;
evaluate(firstContext, "BrickRewards.claimDailyReward('day-one')");
const firstBrick = evaluate(firstContext, 'BrickRewards.getInventory()[0].id');
assert.equal(evaluate(firstContext, `BrickRewards.placeBrick('${firstBrick}', 0, 0).ok`), true);
assert.equal(evaluate(firstContext, "BrickRewards.claimDailyReward('day-two').granted"), true);
const reloaded = load('.', persistence).context;
assert.equal(evaluate(reloaded, 'BrickRewards.getInventory().length'), 4);
assert.equal(evaluate(reloaded, 'BrickRewards.getBuild().length'), 1);
assert.equal(evaluate(reloaded, 'BrickRewards.getBuild()[0].brickId'), firstBrick);
assert.equal(evaluate(reloaded, `BrickRewards.removeBrick('${firstBrick}').length`), 0);
assert.equal(evaluate(reloaded, 'BrickRewards.getUnplacedInventory().length'), 4);

// C: junior and 7000 use separate namespaces in one browser storage.
const isolated = new Map([
  ['vq:junior:streak', '1'],
  ['vq:junior:lastStreakDate', today],
  ['vq:junior:dailyStatus', JSON.stringify({ date: today, learnCompleted: true, reviewCompleted: true })],
  ['vq:7000:streak', '20'],
  ['vq:7000:lastStreakDate', today],
  ['vq:7000:dailyStatus', JSON.stringify({ date: today, learnCompleted: true, reviewCompleted: true })]
]);
const junior = load('.', isolated).context;
const senior = load('vocab-quest-7000', isolated).context;
assert.equal(evaluate(junior, "BrickRewards.claimDailyReward('junior-day').count"), 1);
assert.equal(evaluate(senior, "BrickRewards.claimDailyReward('senior-day').count"), 3);
assert.equal(isolated.has('vq:junior:brickInventory'), true);
assert.equal(isolated.has('vq:7000:brickInventory'), true);
assert.notEqual(isolated.get('vq:junior:brickInventory'), isolated.get('vq:7000:brickInventory'));
assert.equal(evaluate(junior, 'BrickRewards.getInventory().length'), 1);
assert.equal(evaluate(senior, 'BrickRewards.getInventory().length'), 3);

// Incomplete task never awards a brick.
const incomplete = seed('vq:junior', 9);
incomplete.set('vq:junior:dailyStatus', JSON.stringify({ date: today, learnCompleted: true, reviewCompleted: false }));
const incompleteContext = load('.', incomplete).context;
assert.equal(evaluate(incompleteContext, "BrickRewards.claimDailyReward('not-yet').granted"), false);
assert.equal(incomplete.has('vq:junior:brickInventory'), false);

console.log(JSON.stringify({
  status: 'PASS',
  scenarios: {
    boundaries: '1→1, 9→1, 10→2, 19→2, 20→3, 30→4',
    oncePerDay: 'PASS',
    nextDayReward: 'PASS',
    reloadInventory: 'PASS',
    placementPersistence: 'PASS',
    removeReturnsToInventory: 'PASS',
    namespaceIsolation: 'PASS',
    incompleteTaskNoReward: 'PASS'
  }
}, null, 2));
