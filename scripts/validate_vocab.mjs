import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const versions = [
  {
    name: 'junior',
    root: projectRoot,
    fields: {
      word: '英文單字 (Vocabulary)',
      pos: '詞性 (Part of Speech)',
      translation: '中文解釋 (Chinese Meaning)'
    }
  },
  {
    name: '7000',
    root: path.join(projectRoot, 'vocab-quest-7000'),
    fields: { word: 'word', pos: 'pos', translation: 'translation' }
  }
];

function createContext() {
  const values = new Map();
  return vm.createContext({
    console,
    alert() {},
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: key => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: key => values.delete(key)
    }
  });
}

function loadVersion(version) {
  const context = createContext();
  vm.runInContext(fs.readFileSync(path.join(version.root, 'js/data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(version.root, 'js/learn.js'), 'utf8'), context);
  const words = JSON.parse(vm.runInContext('JSON.stringify(wordList)', context));
  const clozeSources = Array.from(vm.runInContext(
    'wordList.map(word => createClozeQuestion(word).source)',
    context
  ));
  return { context, words, clozeSources };
}

function addIssue(issues, type, word, detail = '') {
  issues.push({ type, id: word.id, word: word.__word || '', detail });
}

function validateVersion(version) {
  const { words, clozeSources } = loadVersion(version);
  const issues = [];
  const ids = new Map();
  const normalizedWords = new Map();
  const positionToken = /^(?:n|v|adj|adv|prep|conj|pron|interj)\.$/i;
  const gluedPosition = /^[A-Za-z][A-Za-z '-]*(?:n|v|adj|adv)\.$/i;
  const allowedWordCharacters = /^[\p{L}0-9 .,'’()/-]+$/u;
  const hasCjk = value => /[\u3400-\u9fff]/.test(value);
  const juniorPartsOfSpeech = new Set([
    'adj.', 'adv.', 'aux.', 'conj.', 'det.', 'n.', 'prep.', 'pron.', 'v.'
  ]);

  words.forEach((record, index) => {
    const word = String(record[version.fields.word] || '').trim();
    const pos = String(record[version.fields.pos] || '').trim();
    const translation = String(record[version.fields.translation] || '').trim();
    const exampleEn = String(record.example_en || '').trim();
    const exampleTw = String(record.example_tw || '').trim();
    const item = { ...record, __word: word };

    if (!word) addIssue(issues, 'missing-word', item);
    if (!pos) addIssue(issues, 'missing-pos', item);
    if (!translation) addIssue(issues, 'missing-translation', item);
    if (!exampleEn) addIssue(issues, 'missing-example-en', item);
    if (!exampleTw) addIssue(issues, 'missing-example-tw', item);

    if (ids.has(record.id)) {
      addIssue(issues, 'duplicate-id', item, `also used by ${ids.get(record.id)}`);
    } else {
      ids.set(record.id, word);
    }

    const normalizedWord = word.replace(/\s+/g, ' ');
    if (normalizedWord) {
      if (normalizedWords.has(normalizedWord)) {
        addIssue(issues, 'duplicate-word', item, `also id ${normalizedWords.get(normalizedWord)}`);
      } else {
        normalizedWords.set(normalizedWord, record.id);
      }
    }

    if (positionToken.test(word) || (!pos && gluedPosition.test(word))) {
      addIssue(issues, 'possible-field-merge', item);
    }
    if (version.name === 'junior' && pos && !juniorPartsOfSpeech.has(pos)) {
      addIssue(issues, 'invalid-pos-format', item, pos);
    }
    if (word && !allowedWordCharacters.test(word)) {
      addIssue(issues, 'unusual-word-character', item);
    }
    if (translation && !hasCjk(translation)) {
      addIssue(issues, 'translation-needs-review', item, translation);
    }
    if (exampleTw && !hasCjk(exampleTw)) {
      addIssue(issues, 'example-translation-needs-review', item, exampleTw);
    }
    if (clozeSources[index] === 'fallback') {
      addIssue(issues, 'cloze-fallback', item, exampleEn || 'missing example');
    }
  });

  const counts = issues.reduce((result, issue) => {
    result[issue.type] = (result[issue.type] || 0) + 1;
    return result;
  }, {});

  return { version: version.name, wordCount: words.length, counts, issues };
}

const reports = versions.map(validateVersion);
console.log(JSON.stringify({ generatedAt: new Date().toISOString(), reports }, null, 2));
