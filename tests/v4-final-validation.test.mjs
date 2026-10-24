import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createLocalStorage(backing = new Map()) {
  return {
    getItem: key => backing.has(key) ? backing.get(key) : null,
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: key => backing.delete(key),
    clear: () => backing.clear()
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
  const root = path.join(projectRoot, relativeRoot);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/learn.js'), 'utf8'), context);
  return context;
}

const evaluate = (context, expression) => vm.runInContext(expression, context);

function testNamespaceIsolation() {
  const backing = new Map();
  const junior = loadVersion('.', backing);
  const senior = loadVersion('vocab-quest-7000', backing);

  evaluate(junior, 'StorageService.addLearnedWord(101); StorageService.addMistake(101, 1001);');
  evaluate(senior, 'StorageService.addLearnedWord(202); StorageService.addMistake(202, 2002);');
  evaluate(junior, 'StorageService.recordTodayLearnedWords([101]);');
  evaluate(senior, 'StorageService.recordTodayLearnedWords([202]);');
  evaluate(junior, "StorageService.recordDailyTask('learn'); StorageService.setDbVersion('1943');");
  evaluate(senior, "StorageService.recordDailyTask('review'); StorageService.setDbVersion('4008');");

  assert.deepEqual(JSON.parse(backing.get('vq:junior:learnedWords')), [101]);
  assert.deepEqual(JSON.parse(backing.get('vq:7000:learnedWords')), [202]);
  assert.deepEqual(JSON.parse(backing.get('vq:junior:mistakes')), { 101: 1 });
  assert.deepEqual(JSON.parse(backing.get('vq:7000:mistakes')), { 202: 1 });
  assert.equal(backing.get('vq:junior:wordReviewMeta'), '{"101":{"lastMistakeAt":1001}}');
  assert.equal(backing.get('vq:7000:wordReviewMeta'), '{"202":{"lastMistakeAt":2002}}');
  assert.equal(backing.get('vq:junior:dbVersion'), '1943');
  assert.equal(backing.get('vq:7000:dbVersion'), '4008');
  assert.deepEqual(JSON.parse(backing.get('vq:junior:todayLearnedWords')).ids, [101]);
  assert.deepEqual(JSON.parse(backing.get('vq:7000:todayLearnedWords')).ids, [202]);
  assert.notEqual(backing.get('vq:junior:dailyStatus'), backing.get('vq:7000:dailyStatus'));
}

function testLegacyMigration() {
  const backing = new Map([
    ['dbVersion', '1945'],
    ['learnedWords', '[11,12]'],
    ['mistakes', '{"11":3}'],
    ['wordReviewMeta', '{"11":{"lastMistakeAt":99}}'],
    ['dailyStatus', '{"date":"test","learnCompleted":true,"reviewCompleted":false}']
  ]);
  const junior = loadVersion('.', backing);
  assert.equal(evaluate(junior, "StorageService.migrateLegacyData(['1943', '1945'], '1943')"), true);
  assert.equal(backing.get('vq:junior:learnedWords'), '[11,12]');
  assert.equal(backing.get('vq:junior:mistakes'), '{"11":3}');
  assert.equal(backing.get('vq:junior:dbVersion'), '1943');
  assert.equal(backing.get('learnedWords'), '[11,12]');

  const senior = loadVersion('vocab-quest-7000', backing);
  assert.equal(evaluate(senior, "StorageService.migrateLegacyData(['4008'], '4008')"), false);
  assert.equal(backing.has('vq:7000:learnedWords'), false);
}

function testCloze(versionRoot) {
  const context = loadVersion(versionRoot);
  const cases = evaluate(context, `([
    createClozeQuestion({ word: 'Mr.', translation: '先生', example_en: 'Mr. Wang is here.' }),
    createClozeQuestion({ word: 'backward(s)', translation: '向後地', example_en: 'He stepped backwards.' }),
    createClozeQuestion({ word: 'achieve(ment)', translation: '成就', example_en: 'Her achievement was impressive.' }),
    createClozeQuestion({ word: 'clap', translation: '拍手', example_en: 'Everyone clapped.' }),
    createClozeQuestion({ word: 'dig', translation: '挖', example_en: 'The dog is digging.' }),
    createClozeQuestion({ word: 'go', translation: '去', example_en: 'She went home.' }),
    createClozeQuestion({ word: 'C++', translation: '程式語言', example_en: 'I study C++.' })
  ]).map(result => JSON.parse(JSON.stringify(result)))`);

  assert.equal(cases[0].sentence, '___ Wang is here.');
  assert.equal(cases[0].answer, 'Mr.');
  assert.equal(cases[1].sentence, 'He stepped ___.');
  assert.equal(cases[1].answer, 'backwards');
  assert.equal(cases[2].answer, 'achievement');
  assert.equal(cases[3].answer, 'clapped');
  assert.equal(cases[4].answer, 'digging');
  assert.equal(cases[5].source, 'fallback');
  assert.match(cases[5].sentence, /Complete the sentence with the missing word/);
  assert.equal(cases[5].sentence.includes('去'), false);
  assert.equal(cases[6].sentence, 'I study ___.');
}

function testRelativeAssets() {
  const pages = [
    { root: projectRoot, file: 'index.html' },
    { root: path.join(projectRoot, 'vocab-quest-7000'), file: 'index.html' }
  ];
  const attributePattern = /(?:href|src)="([^"]+)"/g;

  pages.forEach(page => {
    const html = fs.readFileSync(path.join(page.root, page.file), 'utf8');
    for (const [, asset] of html.matchAll(attributePattern)) {
      if (/^(?:https?:|#)/.test(asset)) continue;
      const localPath = asset.split('?')[0];
      assert.equal(fs.existsSync(path.resolve(page.root, localPath)), true, `Missing asset: ${asset}`);
    }
  });
}

testNamespaceIsolation();
testLegacyMigration();
testCloze('.');
testCloze('vocab-quest-7000');
testRelativeAssets();

console.log(JSON.stringify({
  status: 'PASS',
  namespaceIsolation: 'pass',
  legacyMigration: 'pass',
  clozeSafety: ['Mr.', 'backward(s)', 'achievement', 'clapped', 'digging', 'safe fallback', 'C++'],
  relativeAssets: 'pass',
  favicon: 'pass'
}, null, 2));
