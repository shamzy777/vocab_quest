import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toLocaleDateString();

function createLocalStorage(backing) {
  return {
    getItem(key) {
      return backing.has(key) ? backing.get(key) : null;
    },
    setItem(key, value) {
      backing.set(key, String(value));
    },
    removeItem(key) {
      backing.delete(key);
    },
    clear() {
      backing.clear();
    }
  };
}

function loadVersion(relativeRoot, backing) {
  const warnings = [];
  const errors = [];
  const context = vm.createContext({
    console: {
      log() {},
      warn(...args) { warnings.push(args); },
      error(...args) { errors.push(args); }
    },
    localStorage: createLocalStorage(backing),
    alert() {},
    setTimeout,
    clearTimeout
  });
  const versionRoot = path.join(projectRoot, relativeRoot);
  vm.runInContext(fs.readFileSync(path.join(versionRoot, 'js/data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(versionRoot, 'js/learn.js'), 'utf8'), context);
  return { context, warnings, errors };
}

function evaluate(context, expression) {
  return vm.runInContext(expression, context);
}

function json(backing, key) {
  const value = backing.get(key);
  return value === undefined ? undefined : JSON.parse(value);
}

function seedLegacy(fixture) {
  return new Map(Object.entries(fixture).map(([key, value]) => [
    key,
    typeof value === 'string' ? value : JSON.stringify(value)
  ]));
}

const juniorFixture = {
  learnedWords: [1, 2, 3, 4, 5, 358, 727],
  mistakes: { 1: 2, 2: 5, 3: 8, 358: 4 },
  dailyStatus: { date: today, learnCompleted: true, reviewCompleted: false },
  streak: '6',
  lastStreakDate: '10/18/2026',
  dbVersion: '1945'
};

const seniorFixture = {
  learnedWords: [1, 2, 3, 4, 5],
  mistakes: { 1: 2, 2: 5, 3: 8 },
  dailyStatus: { date: today, learnCompleted: false, reviewCompleted: true },
  streak: '4',
  lastStreakDate: '10/17/2026',
  dbVersion: '4008'
};

function assertFixturePreserved(backing, namespace, fixture, currentVersion) {
  assert.deepEqual(json(backing, `${namespace}:learnedWords`), fixture.learnedWords);
  assert.deepEqual(json(backing, `${namespace}:mistakes`), fixture.mistakes);
  assert.deepEqual(json(backing, `${namespace}:dailyStatus`), fixture.dailyStatus);
  assert.equal(backing.get(`${namespace}:streak`), fixture.streak);
  assert.equal(backing.get(`${namespace}:lastStreakDate`), fixture.lastStreakDate);
  assert.equal(backing.get(`${namespace}:dbVersion`), currentVersion);
  assert.equal(backing.get(`${namespace}:legacyMigrationComplete`), '1');

  // The original V1 keys are intentionally retained.
  assert.deepEqual(json(backing, 'learnedWords'), fixture.learnedWords);
  assert.deepEqual(json(backing, 'mistakes'), fixture.mistakes);
  assert.equal(backing.get('dbVersion'), fixture.dbVersion);
}

function assertBackup(backing, fixture, namespace) {
  const backup = json(backing, 'vq:legacyBackup');
  assert.equal(backup.backupVersion, 1);
  assert.equal(backup.sourceNamespace, namespace);
  assert.equal(backup.sourceDbVersion, fixture.dbVersion);
  assert.match(backup.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  Object.keys(fixture).forEach(key => {
    const original = typeof fixture[key] === 'string'
      ? fixture[key]
      : JSON.stringify(fixture[key]);
    assert.equal(backup.values[key], original);
  });
}

function assertLearningLogic(context) {
  const hints = Array.from(evaluate(
    context,
    `[0, 2, 5, 8].map(count => getClozeHint({ word: 'planet', translation: '行星' }, count).level)`
  ));
  assert.deepEqual(hints, ['none', 'basic', 'strong', 'answer']);
  assert.equal(evaluate(context, 'StorageService.getMistakes()[3]'), 8);
  assert.equal(
    evaluate(context, "getClozeHint({ word: 'planet', translation: '行星' }, 5).text.includes('行星')"),
    true
  );

  const reviewSelection = Array.from(evaluate(
    context,
    'selectDailyReviewWordIds([1, 2, 3, 4, 5], [1, 2], new Set([1, 2, 3, 4, 5]))'
  ));
  assert.equal(reviewSelection.filter(id => [1, 2].includes(id)).length, 2);
  assert.equal(reviewSelection.filter(id => [3, 4, 5].includes(id)).length, 3);
}

// A. Production V1 junior (1945) -> V2 junior (1943).
const juniorBacking = seedLegacy(juniorFixture);
const junior = loadVersion('.', juniorBacking);
assert.equal(
  evaluate(junior.context, "StorageService.migrateLegacyData(['1943', '1945'], '1943')"),
  true
);
assertFixturePreserved(juniorBacking, 'vq:junior', juniorFixture, '1943');
assertBackup(juniorBacking, juniorFixture, 'vq:junior');
assertLearningLogic(junior.context);

// Compatibility pruning removes only IDs no longer present in the 1943-word list.
evaluate(junior.context, 'StorageService.pruneUnknownWordIds(wordList.map(word => word.id))');
assert.deepEqual(json(juniorBacking, 'vq:junior:learnedWords'), [1, 2, 3, 4, 5]);
assert.deepEqual(json(juniorBacking, 'vq:junior:mistakes'), { 1: 2, 2: 5, 3: 8 });
assert.equal(juniorBacking.get('vq:junior:streak'), '6');
assert.deepEqual(json(juniorBacking, 'vq:junior:dailyStatus'), juniorFixture.dailyStatus);

// D/E. Reload persistence and one-time backup behavior.
const firstBackup = juniorBacking.get('vq:legacyBackup');
juniorBacking.set('learnedWords', JSON.stringify([999]));
const juniorReload = loadVersion('.', juniorBacking);
assert.equal(
  evaluate(juniorReload.context, "StorageService.migrateLegacyData(['1943', '1945'], '1943')"),
  false
);
assert.equal(juniorBacking.get('vq:legacyBackup'), firstBackup);
assert.deepEqual(json(juniorBacking, 'vq:junior:learnedWords'), [1, 2, 3, 4, 5]);
assertLearningLogic(juniorReload.context);

// C. Opening 7000 after junior migration must not import junior's V1 data.
const seniorOnJuniorStorage = loadVersion('vocab-quest-7000', juniorBacking);
assert.equal(
  evaluate(seniorOnJuniorStorage.context, "StorageService.migrateLegacyData(['4008'], '4008')"),
  false
);
assert.equal(juniorBacking.has('vq:7000:learnedWords'), false);
evaluate(seniorOnJuniorStorage.context, 'StorageService.addLearnedWord(101); StorageService.setDbVersion("4008")');
assert.deepEqual(json(juniorBacking, 'vq:7000:learnedWords'), [101]);
assert.deepEqual(json(juniorBacking, 'vq:junior:learnedWords'), [1, 2, 3, 4, 5]);

// B. Production V1 7000 -> V2 7000.
const seniorBacking = seedLegacy(seniorFixture);
const senior = loadVersion('vocab-quest-7000', seniorBacking);
assert.equal(
  evaluate(senior.context, "StorageService.migrateLegacyData(['4008'], '4008')"),
  true
);
assertFixturePreserved(seniorBacking, 'vq:7000', seniorFixture, '4008');
assertBackup(seniorBacking, seniorFixture, 'vq:7000');
assertLearningLogic(senior.context);

// Opening junior after a 7000 migration must not import the 7000 V1 data.
const juniorOnSeniorStorage = loadVersion('.', seniorBacking);
assert.equal(
  evaluate(juniorOnSeniorStorage.context, "StorageService.migrateLegacyData(['1943', '1945'], '1943')"),
  false
);
assert.equal(seniorBacking.has('vq:junior:learnedWords'), false);
assert.deepEqual(json(seniorBacking, 'vq:7000:learnedWords'), seniorFixture.learnedWords);

// Senior reload retains migration results and does not overwrite its backup.
const seniorBackup = seniorBacking.get('vq:legacyBackup');
const seniorReload = loadVersion('vocab-quest-7000', seniorBacking);
assert.equal(evaluate(seniorReload.context, "StorageService.migrateLegacyData(['4008'], '4008')"), false);
assert.equal(seniorBacking.get('vq:legacyBackup'), seniorBackup);
assertLearningLogic(seniorReload.context);

// F. Unidentifiable legacy data is retained but never guessed into either namespace.
const unknownFixture = {
  ...juniorFixture,
  dbVersion: 'unknown-build'
};
const unknownBacking = seedLegacy(unknownFixture);
const unknownJunior = loadVersion('.', unknownBacking);
const unknownSenior = loadVersion('vocab-quest-7000', unknownBacking);
assert.equal(
  evaluate(unknownJunior.context, "StorageService.migrateLegacyData(['1943', '1945'], '1943')"),
  false
);
assert.equal(
  evaluate(unknownSenior.context, "StorageService.migrateLegacyData(['4008'], '4008')"),
  false
);
assert.equal(unknownBacking.has('vq:junior:learnedWords'), false);
assert.equal(unknownBacking.has('vq:7000:learnedWords'), false);
assert.equal(unknownBacking.has('vq:legacyBackup'), false);
assert.deepEqual(json(unknownBacking, 'learnedWords'), unknownFixture.learnedWords);

const allRuntimeErrors = [
  ...junior.errors,
  ...juniorReload.errors,
  ...seniorOnJuniorStorage.errors,
  ...senior.errors,
  ...juniorOnSeniorStorage.errors,
  ...seniorReload.errors,
  ...unknownJunior.errors,
  ...unknownSenior.errors
];
assert.equal(allRuntimeErrors.length, 0);

console.log(JSON.stringify({
  status: 'PASS',
  scenarios: {
    junior1945To1943: 'PASS',
    senior4008To4008: 'PASS',
    namespaceIsolation: 'PASS',
    reloadPersistence: 'PASS',
    oneTimeBackup: 'PASS',
    unknownSourceNotMigrated: 'PASS',
    hintThresholds: 'PASS (0/2/5/8)',
    dailyReviewMix: 'PASS (2 today + 3 older)',
    runtimeConsoleErrors: 0
  }
}, null, 2));
