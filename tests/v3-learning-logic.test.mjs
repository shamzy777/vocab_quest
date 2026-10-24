import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createLocalStorage(backing = new Map()) {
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

function loadVersion(relativeRoot, backing = new Map()) {
  const context = vm.createContext({
    console,
    localStorage: createLocalStorage(backing),
    alert() {},
    setTimeout,
    clearTimeout
  });
  const versionRoot = path.join(projectRoot, relativeRoot);
  vm.runInContext(fs.readFileSync(path.join(versionRoot, 'js/data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(versionRoot, 'js/learn.js'), 'utf8'), context);
  return { context, backing };
}

function evaluate(context, expression) {
  return vm.runInContext(expression, context);
}

function runSuite(label, relativeRoot) {
  const namespace = label === 'junior' ? 'vq:junior' : 'vq:7000';
  const backing = new Map([
    [`${namespace}:learnedWords`, JSON.stringify([1, 2, 3, 4, 5, 6, 7])],
    [`${namespace}:mistakes`, JSON.stringify({ 1: 0, 2: 2, 3: 5, 4: 8, 5: 1, 6: 2, 7: 2 })],
    [`${namespace}:wordReviewMeta`, JSON.stringify({
      2: { lastMistakeAt: 200, lastReviewedAt: 500 },
      3: { lastMistakeAt: 300, lastReviewedAt: 400 },
      4: { lastMistakeAt: 400, lastReviewedAt: 300 },
      6: { lastMistakeAt: 600, lastReviewedAt: 700 },
      7: { lastMistakeAt: 600, lastReviewedAt: 100 }
    })]
  ]);
  const { context } = loadVersion(relativeRoot, backing);

  const fixtureWord = "({ word: 'planet', translation: '行星' })";
  const hintLevels = evaluate(
    context,
    `[0, 2, 5, 8].map(count => getClozeHint(${fixtureWord}, count).level)`
  );
  assert.deepEqual(Array.from(hintLevels), ['none', 'basic', 'strong', 'answer']);

  const hintTexts = evaluate(
    context,
    `[0, 2, 5, 8].map(count => getClozeHint(${fixtureWord}, count).text)`
  );
  assert.equal(hintTexts[0], '');
  assert.match(hintTexts[1], /^提示：行星，首字母 P。$/);
  assert.match(hintTexts[2], /^提示：行星，首字母 P，尾字母 t。$/);
  assert.match(hintTexts[3], /正確答案是 planet/);
  assert.equal(hintTexts.some(text => text.includes('行星')), true);
  assert.equal(evaluate(context, 'StorageService.getMistakes()[4]'), 8);

  const legacyRanked = evaluate(
    context,
    'rankReviewWordIds([1, 2, 3, 4], { 1: 0, 2: 2, 3: 5, 4: 8 }, {})'
  );
  assert.deepEqual(Array.from(legacyRanked), [4, 3, 2, 1]);

  evaluate(context, 'StorageService.recordTodayLearnedWords([1, 2]);');
  const todayRecord = evaluate(context, 'JSON.parse(localStorage.getItem(StorageService.key("todayLearnedWords")))');
  assert.equal(todayRecord.ids.length, 2);

  evaluate(context, 'switchView = () => {}; updateQuestTrail = () => {}; showLearnCard = () => { reviewCardsShown = true; }; startReviewFlow();');
  const selected = evaluate(context, 'currentBatch.map(word => word.id)');
  assert.equal(selected.length, 5);
  assert.equal(selected.filter(id => [1, 2].includes(id)).length, 2);
  assert.equal(selected.filter(id => [3, 4, 5, 6, 7].includes(id)).length, 3);
  assert.equal(new Set(selected).size, 5);
  assert.equal(evaluate(context, 'reviewCardsShown'), true);

  const fallbackSelection = evaluate(
    context,
    'selectDailyReviewWordIds([1, 2, 3], [1, 2], new Set([1, 2, 3]))'
  );
  assert.deepEqual(new Set(fallbackSelection), new Set([1, 2, 3]));

  const maskedTranslation = evaluate(
    context,
    "maskClozeTranslation({ translation: '搶劫', example_tw: '小偷搶了銀行。' })"
  );
  assert.equal(maskedTranslation, '小偷＿＿＿了銀行。');
  assert.equal(
    evaluate(context, "maskClozeTranslation({ translation: '負擔得起', example_tw: '我負擔得起這本書。' })"),
    '我＿＿＿這本書。'
  );

  const newMistakeCount = evaluate(context, 'StorageService.addMistake(1, 123456)');
  assert.equal(newMistakeCount, 1);
  evaluate(context, 'StorageService.recordReviewedWords([1, 4], 234567)');

  const reloaded = loadVersion(relativeRoot, backing).context;
  assert.equal(evaluate(reloaded, 'StorageService.getMistakes()[1]'), 1);
  assert.equal(evaluate(reloaded, 'StorageService.getReviewMeta()[1].lastMistakeAt'), 123456);
  assert.equal(evaluate(reloaded, 'StorageService.getReviewMeta()[1].lastReviewedAt'), 234567);
  assert.equal(evaluate(reloaded, 'StorageService.getReviewMeta()[4].lastReviewedAt'), 234567);
  assert.deepEqual(
    Array.from(evaluate(reloaded, 'StorageService.getTodayLearnedWords()')),
    [1, 2]
  );

  return {
    version: label,
    hints: ['0:none', '2:basic', '5:strong', '8:answer'],
    answerRevealKeepsMistakes: 'pass',
    legacyCountsWithoutMetadata: 'pass',
    dailyReviewMix: '2 today + 3 older (randomized)',
    reviewStartsWithCards: 'pass',
    clozeTranslationMasksTargetMeaning: 'pass',
    persistenceAfterReload: 'pass'
  };
}

const results = [
  runSuite('junior', '.'),
  runSuite('7000', 'vocab-quest-7000')
];

for (const relativeRoot of ['.', 'vocab-quest-7000']) {
  const html = fs.readFileSync(path.join(projectRoot, relativeRoot, 'index.html'), 'utf8');
  const learn = fs.readFileSync(path.join(projectRoot, relativeRoot, 'js/learn.js'), 'utf8');
  assert.match(html, /id="fill-example-tw"/);
  assert.match(learn, /fill-example-tw/);
}

console.log(JSON.stringify({ status: 'PASS', results }, null, 2));
