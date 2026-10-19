# V3 Learning Logic Test Evidence

Test date: 2026-10-19

## Automated test

Command:

```sh
node tests/v3-learning-logic.test.mjs
```

Result: PASS for both the junior and 7000 versions.

| Scenario | Expected | Junior | 7000 |
|---|---|---|---|
| Word A: 0 mistakes | No hint | PASS | PASS |
| Word B: 2 mistakes | Chinese meaning + first letter | PASS | PASS |
| Word C: 5 mistakes | Chinese meaning + first and last letters | PASS | PASS |
| Word D: 8 mistakes | Correct answer | PASS | PASS |
| Answer reveal | Keep mistake count unchanged | PASS | PASS |
| Review order | Higher mistake count first | PASS | PASS |
| Recent mistake tie-break | More recent mistake first | PASS | PASS |
| Review-gap tie-break | Less recently reviewed first | PASS | PASS |
| Legacy counts | Work without timestamp metadata | PASS | PASS |
| Reload persistence | Mistakes and review metadata remain | PASS | PASS |

Reproducible review fixture:

```text
Learned IDs: 1, 2, 3, 4, 5, 6, 7
Mistake counts: 0, 2, 5, 8, 1, 2, 2
Selected top five: 4, 3, 7, 6, 2
```

IDs 7, 6, and 2 all have two mistakes. ID 7 wins by an older last-review time after the recent-mistake tie; ID 6 then wins over ID 2 because its mistake is more recent.

## Browser smoke test

Served locally at `http://127.0.0.1:4173/`.

- Junior: completed `Home → Cards → Multiple Choice → Matching → Fill → Complete`.
- 7000: loaded the home page and started the card flow successfully.
- Responsive widths: 1440px, 768px, and 390px; no horizontal overflow.
- 390px practice header: stage, `1 / 5`, progress, and exit control all visible.
- Keyboard: exit control received a visible 3px focus outline.
- Reduced motion: stylesheet rule detected.
- Console errors: 0 in junior and 0 in 7000.

## Deliberately deferred to V4

- Vocabulary and example-sentence cleanup.
- Cloze regular-expression escaping and inflection handling.
- The existing shared localStorage namespace between junior and 7000.
