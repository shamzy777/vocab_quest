# V4 Data Quality and Final Validation Evidence

Test date: 2026-10-19

## Automated checks

```sh
node tests/v3-learning-logic.test.mjs
node tests/v4-final-validation.test.mjs
node scripts/validate_vocab.mjs
```

All commands passed.

- V3 hint thresholds: 0, 2, 5, and 8 mistakes passed in junior and 7000.
- Mistake-priority review ordering passed in junior and 7000.
- Namespaced storage isolation passed for learned words, mistakes, review metadata, daily status, and database version.
- Legacy migration passed, including migration from the previous junior database size of 1945.
- Safe cloze cases passed: `Mr.`, `backward(s)`, `achievement`, `clapped`, `digging`, a safe irregular fallback, and `C++`.
- GitHub Pages relative asset paths and favicon existence passed.

## Vocabulary validation

| Version | Records | Remaining validator issues |
|---|---:|---:|
| Junior | 1,943 | 0 |
| 7000 | 4,008 | 0 |

The validator checks required fields, duplicate IDs, exact duplicate words, junior part-of-speech formats, likely field merges, unusual word characters, missing examples and translations, and whether each example can produce a safe cloze question.

Junior fixes included:

- Removed one corrupt duplicate `courage` record and one unrecoverable `n.` record.
- Repaired merged entries such as `drugn.`, `flun.`, `gesturen.`, `lien.`, `mistaken.`, `pign.`, and `sean.`.
- Filled missing parts of speech and Chinese meanings.
- Corrected corrupt number translations and invalid part-of-speech values.
- Rewrote the mismatched `mate` and `self` examples.

## Browser validation

- Responsive: 1440px, 768px, and 390px passed with no horizontal overflow.
- 390px practice header: stage, count, progress, and exit control remained visible.
- Keyboard focus: visible 3px outline confirmed.
- Reduced motion: `prefers-reduced-motion` rule detected.
- Junior: completed Home → Cards → Multiple Choice → Matching → Fill → Complete.
- 7000: completed the same primary flow.
- Namespace switching: junior stayed at 5 learned words while 7000 independently moved from 0 to 5; both remained 5 after switching and reload.
- Progressive answer reveal was exercised in the 7000 fill flow.
- Console errors: 0 for both versions.
- Favicon: HTTP 200/304; no favicon 404 remained.

## Limitations

- Automated checks can verify structure, target-word coverage, and cloze safety, but cannot prove that every sentence in 5,951 records is stylistically ideal.
- Irregular inflections that cannot be derived safely use a definition-based fallback rather than modifying the sentence incorrectly.
- Legacy unnamespaced data is copied only when its old `dbVersion` identifies which version owns it. Ambiguous legacy data is left untouched.
