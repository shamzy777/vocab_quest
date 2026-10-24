// 學習流程控制模組
const WORDS_PER_DAY = 5;

let currentBatch = [];
let currentLearnIndex = 0;
let currentMCIndex = 0;
let currentFillIndex = 0;
let currentMode = 'learn'; // 'learn' 或 'review'

function getClozeHint(word, mistakeCount, answerText = '') {
    const wordText = answerText || word['英文單字 (Vocabulary)'] || word.word || '';
    const meaning = word['中文解釋 (Chinese Meaning)'] || word.translation || '';
    const firstLetter = wordText.charAt(0).toUpperCase();
    const lastLetter = wordText.charAt(wordText.length - 1).toLowerCase();

    if (mistakeCount >= 8) {
        return { level: 'answer', text: `正確答案是 ${wordText}。` };
    }
    if (mistakeCount >= 5) {
        return { level: 'strong', text: `提示：${meaning}，首字母 ${firstLetter}，尾字母 ${lastLetter}。` };
    }
    if (mistakeCount >= 2) {
        return { level: 'basic', text: `提示：${meaning}，首字母 ${firstLetter}。` };
    }
    return { level: 'none', text: '' };
}

function rankReviewWordIds(learnedIds, mistakes, reviewMeta) {
    return [...new Set(learnedIds)].sort((a, b) => {
        const mistakeDifference = (mistakes[b] || 0) - (mistakes[a] || 0);
        if (mistakeDifference !== 0) return mistakeDifference;

        const aMeta = reviewMeta[a] || {};
        const bMeta = reviewMeta[b] || {};
        const recentMistakeDifference = (bMeta.lastMistakeAt || 0) - (aMeta.lastMistakeAt || 0);
        if (recentMistakeDifference !== 0) return recentMistakeDifference;

        const reviewGapDifference = (aMeta.lastReviewedAt || 0) - (bMeta.lastReviewedAt || 0);
        if (reviewGapDifference !== 0) return reviewGapDifference;

        return a - b;
    });
}

function shuffleItems(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
    }
    return shuffled;
}

function selectDailyReviewWordIds(learnedIds, todayLearnedIds, validIds) {
    const validIdSet = validIds instanceof Set ? validIds : new Set(validIds);
    const learned = [...new Set(learnedIds)].filter(id => validIdSet.has(id));
    const todayIdSet = new Set(todayLearnedIds);
    const today = shuffleItems(learned.filter(id => todayIdSet.has(id))).slice(0, 2);
    const older = shuffleItems(learned.filter(id => !todayIdSet.has(id))).slice(0, 3);
    const selected = [...today, ...older];
    const selectedIdSet = new Set(selected);
    const fallback = shuffleItems(learned.filter(id => !selectedIdSet.has(id)));

    return shuffleItems([...selected, ...fallback.slice(0, Math.max(0, WORDS_PER_DAY - selected.length))]);
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandOptionalNotation(value) {
    const match = value.match(/\(([^()]*)\)/);
    if (!match) return [value];

    const withoutOptional = value.replace(match[0], '');
    const withOptional = value.replace(match[0], match[1]);
    return [
        ...expandOptionalNotation(withoutOptional),
        ...expandOptionalNotation(withOptional)
    ];
}

function getClozeWordForms(word) {
    const wordText = word['英文單字 (Vocabulary)'] || word.word || '';
    const forms = new Set();

    wordText.split('/').forEach(alternative => {
        expandOptionalNotation(alternative.trim()).forEach(form => {
            const cleanForm = form.trim();
            if (cleanForm) forms.add(cleanForm);
        });
    });

    [...forms].forEach(base => {
        if (!/^[A-Za-z]+$/.test(base)) return;
        const lower = base.toLowerCase();

        if (/[^aeiou]y$/i.test(lower)) forms.add(`${base.slice(0, -1)}ies`);
        else if (/(s|x|z|ch|sh|o)$/i.test(lower)) forms.add(`${base}es`);
        else forms.add(`${base}s`);

        if (/[^aeiou]y$/i.test(lower)) forms.add(`${base.slice(0, -1)}ied`);
        else if (/e$/i.test(lower)) forms.add(`${base}d`);
        else forms.add(`${base}ed`);

        if (/e$/i.test(lower) && !/ee$/i.test(lower)) forms.add(`${base.slice(0, -1)}ing`);
        else forms.add(`${base}ing`);

        if (/[aeiou][^aeiouywx]$/i.test(lower)) {
            const finalLetter = base.slice(-1);
            forms.add(`${base}${finalLetter}ed`);
            forms.add(`${base}${finalLetter}ing`);
        }
    });

    return [...forms];
}

function createClozeQuestion(word) {
    const example = (word.example_en || '').trim();
    const forms = getClozeWordForms(word);
    const alternatives = [...forms].sort((a, b) => b.length - a.length).map(escapeRegExp);

    if (example && alternatives.length > 0) {
        const matcher = new RegExp(`(^|[^A-Za-z])(${alternatives.join('|')})(?=$|[^A-Za-z])`, 'i');
        const match = example.match(matcher);
        if (match) {
            const answer = match[2];
            return {
                sentence: example.replace(matcher, (_full, prefix) => `${prefix}___`),
                answer,
                acceptedAnswers: [answer.toLowerCase()],
                source: 'example'
            };
        }
    }

    const fallbackAnswer = forms[0] || (word['英文單字 (Vocabulary)'] || word.word || '');
    return {
        sentence: example ? 'Complete the sentence with the missing word: ___' : 'Type the missing English word: ___',
        answer: fallbackAnswer,
        acceptedAnswers: [...new Set([...forms, fallbackAnswer].filter(Boolean).map(form => form.toLowerCase()))],
        source: 'fallback'
    };
}

function maskClozeTranslation(word) {
    const exampleTw = (word.example_tw || '').trim();
    const meaning = (word['中文解釋 (Chinese Meaning)'] || word.translation || '').trim();
    if (!exampleTw || !meaning) return exampleTw || '暫無中文例句。';

    const candidates = [...new Set([
        meaning,
        ...meaning.split(/[、，,；;\/]/)
    ].map(value => value
        .replace(/^[a-z.\s]+/i, '')
        .replace(/[（(].*?[）)]/g, '')
        .trim())
        .filter(value => /[\u4e00-\u9fff]/.test(value)))]
        .sort((a, b) => b.length - a.length);

    for (const candidate of candidates) {
        if (exampleTw.includes(candidate)) return exampleTw.replace(candidate, '＿＿＿');
    }

    // 中文例句常會因語法把「搶劫」寫成「搶了」；安全地遮住可辨識的詞幹。
    for (const candidate of candidates) {
        for (let length = candidate.length - 1; length >= 1; length--) {
            const stem = candidate.slice(0, length);
            if (exampleTw.includes(stem)) return exampleTw.replace(stem, '＿＿＿');
        }
    }

    return exampleTw;
}

// 從 main.js 取得全域物件與切換函數
// 假設 switchView 已經在 main.js 定義為全域函數

function startLearningFlow() {
    currentMode = 'learn';
    // 1. 挑選 5 個尚未學習的單字
    const learnedIds = StorageService.getLearnedWords();
    const unlearnedWords = wordList.filter(word => !learnedIds.includes(word.id));
    
    if (unlearnedWords.length === 0) {
        alert("恭喜！你已經學完了所有的單字！");
        return;
    }
    
    // 隨機打亂未學習的單字，取前 5 個
    const shuffled = unlearnedWords.sort(() => 0.5 - Math.random());
    currentBatch = shuffled.slice(0, WORDS_PER_DAY);
    
    // 重設狀態
    currentLearnIndex = 0;
    
    // 開始第一階段：看字卡學習
    switchView('learn-view');
    updateQuestTrail(1);
    showLearnCard();
}

function startReviewFlow() {
    currentMode = 'review';
    
    const learnedIds = StorageService.getLearnedWords();
    
    if (learnedIds.length === 0) {
        alert("你還沒有學習任何單字，先去「學習新單字」吧！");
        return;
    }
    
    // 每日複習固定混合當日新字與較早學過的單字，避免高錯誤字造成題目重複。
    // 若任一來源不足，再從其餘已學單字隨機補足。
    const availableWordIds = new Set(wordList.map(word => word.id));
    const finalIds = selectDailyReviewWordIds(
        learnedIds,
        StorageService.getTodayLearnedWords(),
        availableWordIds
    );
    
    // 將 ID 轉換回 wordObj
    currentBatch = finalIds.map(id => wordList.find(w => w.id === id)).filter(w => w);
    
    if (currentBatch.length === 0) {
        alert("無法獲取複習單字。");
        return;
    }
    
    // 複習沿用學習流程，先以字卡建立語意與例句脈絡，再進入測驗。
    currentLearnIndex = 0;
    switchView('learn-view');
    updateQuestTrail(1);
    showLearnCard();
}

// 階段 1：展示單字卡
function showLearnCard() {
    if (currentLearnIndex >= currentBatch.length) {
        // 第一階段結束，進入第二階段 (選擇題)
        startMCPractice();
        return;
    }
    
    const word = currentBatch[currentLearnIndex];
    const total = currentBatch.length;
    const current = currentLearnIndex + 1;
    updatePracticeHeader(1, '單字卡', current, total, (current / total) * 25);
    document.getElementById('learn-word').textContent = word['英文單字 (Vocabulary)'] || word.word;
    document.getElementById('learn-pos').textContent = word['詞性 (Part of Speech)'] || word.pos || '';
    document.getElementById('learn-translation').textContent = word['中文解釋 (Chinese Meaning)'] || word.translation;
    document.getElementById('learn-example-en').textContent = word.example_en || 'No example available.';
    document.getElementById('learn-example-tw').textContent = word.example_tw || '';

    restartMotion(document.getElementById('learn-card'));
    
    const nextBtn = document.getElementById('btn-next-word');
    nextBtn.textContent = current === total ? '進入選擇題' : '下一張單字卡';
    nextBtn.onclick = () => {
        currentLearnIndex++;
        showLearnCard();
    };
}

// 階段 2：選擇題練習
function startMCPractice() {
    currentMCIndex = 0;
    switchView('practice-mc-view');
    showMCQuestion();
}

function showMCQuestion() {
    if (currentMCIndex >= currentBatch.length) {
        // 第二階段結束，進入第三階段 (配對題)
        startMatchPractice();
        return;
    }
    
    const current = currentMCIndex + 1;
    const total = currentBatch.length;
    updatePracticeHeader(2, '選擇題', current, total, 25 + (current / total) * 25);
    
    const targetWordObj = currentBatch[currentMCIndex];
    const targetWordStr = targetWordObj['英文單字 (Vocabulary)'] || targetWordObj.word;
    const clozeQuestion = createClozeQuestion(targetWordObj);
    document.getElementById('mc-example-en').textContent = clozeQuestion.sentence;
    
    // 產生選項
    const optionsContainer = document.getElementById('mc-options');
    optionsContainer.innerHTML = '';
    const feedback = document.getElementById('mc-feedback');
    feedback.textContent = '';
    feedback.className = 'feedback-text';
    
    // 隨機抓 3 個錯誤選項
    let wrongOptions = wordList.filter(w => w.id !== targetWordObj.id);
    wrongOptions = wrongOptions.sort(() => 0.5 - Math.random()).slice(0, 3);
    
    const allOptions = [targetWordObj, ...wrongOptions].sort(() => 0.5 - Math.random());
    
    const nextBtn = document.getElementById('btn-mc-next');
    nextBtn.classList.add('hidden');
    
    let answered = false;
    
    allOptions.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.textContent = opt['英文單字 (Vocabulary)'] || opt.word;
        
        btn.onclick = () => {
            if (answered) return;
            
            if (btn.textContent === targetWordStr) {
                // 答對了
                answered = true;
                btn.classList.add('correct');
                btn.setAttribute('aria-label', `${btn.textContent}，正確答案`);
                feedback.textContent = `答對了。${targetWordStr} 正是句中缺少的單字。`;
                feedback.className = 'feedback-text correct';
                restartMotion(btn, 'feedback-correct');
                // 標示其他選項為 disabled
                Array.from(optionsContainer.children).forEach(childBtn => {
                    childBtn.disabled = true;
                });
                nextBtn.classList.remove('hidden');
                nextBtn.focus();
            } else {
                // 答錯了
                btn.classList.add('wrong');
                btn.setAttribute('aria-label', `${btn.textContent}，答案不正確`);
                btn.disabled = true; // 讓點過的錯誤選項不能再點
                StorageService.addMistake(targetWordObj.id);
                feedback.textContent = `再試一次。${btn.textContent} 不是這題的答案。`;
                feedback.className = 'feedback-text wrong';
                restartMotion(btn, 'feedback-wrong');
            }
        };
        optionsContainer.appendChild(btn);
    });

    restartMotion(document.getElementById('mc-card'));
    
    nextBtn.onclick = () => {
        currentMCIndex++;
        showMCQuestion();
    };
}

// 階段 3：配對題練習
let selectedEnBtn = null;
let selectedTwBtn = null;
let matchPairsFound = 0;

function startMatchPractice() {
    switchView('practice-match-view');
    matchPairsFound = 0;
    selectedEnBtn = null;
    selectedTwBtn = null;
    updatePracticeHeader(3, '配對練習', 0, currentBatch.length, 50);
    
    const enCol = document.getElementById('match-en-col');
    const twCol = document.getElementById('match-tw-col');
    enCol.innerHTML = '';
    twCol.innerHTML = '';
    
    // 將 currentBatch 打亂
    const enWords = [...currentBatch].sort(() => 0.5 - Math.random());
    const twWords = [...currentBatch].sort(() => 0.5 - Math.random());
    
    const nextBtn = document.getElementById('btn-match-next');
    nextBtn.classList.add('hidden');
    const feedback = document.getElementById('match-feedback');
    feedback.textContent = '尚未完成任何配對。';
    feedback.className = 'feedback-text';
    
    enWords.forEach(word => {
        const btn = document.createElement('button');
        btn.className = 'match-btn';
        btn.textContent = word['英文單字 (Vocabulary)'] || word.word;
        btn.dataset.id = word.id;
        
        btn.onclick = () => {
            if (btn.classList.contains('matched')) return;
            // Deselect other EN
            Array.from(enCol.children).forEach(c => {
                c.classList.remove('selected');
                c.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('selected');
            btn.setAttribute('aria-pressed', 'true');
            selectedEnBtn = btn;
            checkMatch();
        };
        enCol.appendChild(btn);
    });
    
    twWords.forEach(word => {
        const btn = document.createElement('button');
        btn.className = 'match-btn';
        btn.textContent = word['中文解釋 (Chinese Meaning)'] || word.translation;
        btn.dataset.id = word.id;
        btn.setAttribute('aria-pressed', 'false');
        
        btn.onclick = () => {
            if (btn.classList.contains('matched')) return;
            // Deselect other TW
            Array.from(twCol.children).forEach(c => {
                c.classList.remove('selected');
                c.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('selected');
            btn.setAttribute('aria-pressed', 'true');
            selectedTwBtn = btn;
            checkMatch();
        };
        twCol.appendChild(btn);
    });

    Array.from(enCol.children).forEach(btn => btn.setAttribute('aria-pressed', 'false'));
    restartMotion(document.getElementById('match-card'));
    
    nextBtn.onclick = () => {
        startFillPractice();
    };
}

function checkMatch() {
    if (selectedEnBtn && selectedTwBtn) {
        if (selectedEnBtn.dataset.id === selectedTwBtn.dataset.id) {
            // 配對成功
            selectedEnBtn.classList.remove('selected');
            selectedTwBtn.classList.remove('selected');
            selectedEnBtn.classList.add('matched');
            selectedTwBtn.classList.add('matched');
            selectedEnBtn.setAttribute('aria-pressed', 'false');
            selectedTwBtn.setAttribute('aria-pressed', 'false');
            selectedEnBtn.disabled = true;
            selectedTwBtn.disabled = true;
            matchPairsFound++;
            updatePracticeHeader(3, '配對練習', matchPairsFound, currentBatch.length, 50 + (matchPairsFound / currentBatch.length) * 25);
            const feedback = document.getElementById('match-feedback');
            feedback.textContent = `配對成功，已完成 ${matchPairsFound} / ${currentBatch.length} 組。`;
            feedback.className = 'feedback-text correct';
            restartMotion(feedback, 'feedback-correct');
            
            selectedEnBtn = null;
            selectedTwBtn = null;
            
            if (matchPairsFound === currentBatch.length) {
                document.getElementById('btn-match-next').classList.remove('hidden');
            }
        } else {
            // 配對失敗
            selectedEnBtn.classList.add('wrong-match');
            selectedTwBtn.classList.add('wrong-match');
            selectedEnBtn.setAttribute('aria-pressed', 'false');
            selectedTwBtn.setAttribute('aria-pressed', 'false');
            StorageService.addMistake(parseInt(selectedEnBtn.dataset.id));
            const feedback = document.getElementById('match-feedback');
            feedback.textContent = '這兩個答案不是一組，請再試一次。';
            feedback.className = 'feedback-text wrong';
            restartMotion(feedback, 'feedback-wrong');
            
            const tempEn = selectedEnBtn;
            const tempTw = selectedTwBtn;
            
            // 延遲移除錯誤動畫與狀態
            setTimeout(() => {
                tempEn.classList.remove('wrong-match', 'selected');
                tempTw.classList.remove('wrong-match', 'selected');
            }, 500);
            
            selectedEnBtn = null;
            selectedTwBtn = null;
        }
    }
}

// 階段 4：填空題練習
function startFillPractice() {
    currentFillIndex = 0;
    switchView('practice-fill-view');
    showFillQuestion();
}

function showFillQuestion() {
    if (currentFillIndex >= currentBatch.length) {
        // 第四階段結束，完成任務
        finishLearningSession();
        return;
    }
    
    const current = currentFillIndex + 1;
    const total = currentBatch.length;
    updatePracticeHeader(4, '填空題', current, total, 75 + (current / total) * 25);
    
    const targetWordObj = currentBatch[currentFillIndex];
    const clozeQuestion = createClozeQuestion(targetWordObj);
    document.getElementById('fill-example-en').textContent = clozeQuestion.sentence;
    document.getElementById('fill-example-tw').textContent = maskClozeTranslation(targetWordObj);
    
    const inputField = document.getElementById('fill-input');
    const submitBtn = document.getElementById('btn-fill-submit');
    const nextBtn = document.getElementById('btn-fill-next');
    const feedback = document.getElementById('fill-feedback');
    
    inputField.value = '';
    inputField.disabled = false;
    submitBtn.disabled = false;
    nextBtn.classList.add('hidden');
    feedback.textContent = '';
    feedback.className = 'feedback-text';
    restartMotion(document.getElementById('fill-card'));
    
    inputField.focus();
    
    // 綁定 Enter 鍵
    inputField.onkeypress = (e) => {
        if (e.key === 'Enter' && !submitBtn.disabled) {
            submitBtn.click();
        }
    };
    
    submitBtn.onclick = () => {
        const userAnswer = inputField.value.trim().toLowerCase();
        
        if (userAnswer === '') return; // 不允許空白提交
        
        if (clozeQuestion.acceptedAnswers.includes(userAnswer)) {
            inputField.disabled = true;
            submitBtn.disabled = true;
            feedback.textContent = `答對了。正確答案是 ${clozeQuestion.answer}。`;
            feedback.className = 'feedback-text correct';
            restartMotion(document.getElementById('fill-card'), 'feedback-correct');
            
            nextBtn.classList.remove('hidden');
            // 綁定 Enter 給 Next button
            inputField.onkeypress = null; // 解除之前的綁定
            document.onkeypress = (e) => {
                if (e.key === 'Enter' && !nextBtn.classList.contains('hidden')) {
                    nextBtn.click();
                    document.onkeypress = null;
                }
            };
        } else {
            const cumulativeMistakes = StorageService.addMistake(targetWordObj.id);
            inputField.select(); // 全選方便修改

            const hint = getClozeHint(targetWordObj, cumulativeMistakes, clozeQuestion.answer);
            feedback.textContent = hint.text
                ? `還不正確。${hint.text}`
                : '還不正確。再試一次。';
            feedback.className = 'feedback-text wrong';
            restartMotion(document.getElementById('fill-card'), 'feedback-wrong');
        }
    };
    
    nextBtn.onclick = () => {
        document.onkeypress = null; // 確保清理全域綁定
        currentFillIndex++;
        showFillQuestion();
    };
}

// 完成學習階段
function finishLearningSession() {
    switchView('complete-view');
    
    if (currentMode === 'learn') {
        // 將 currentBatch 加入已學習
        currentBatch.forEach(word => {
            StorageService.addLearnedWord(word.id);
        });
        StorageService.recordTodayLearnedWords(currentBatch.map(word => word.id));
        document.querySelector('#complete-view h1').textContent = '完成今日任務';
        document.querySelector('#complete-view p').textContent = `你已經學會了 ${currentBatch.length} 個新單字！`;
    } else {
        StorageService.recordReviewedWords(currentBatch.map(word => word.id));
        document.querySelector('#complete-view h1').textContent = '完成每日複習';
        document.querySelector('#complete-view p').textContent = `你複習了 ${currentBatch.length} 個單字！`;
    }
    
    // 記錄今日任務進度 (若兩項都完成則自動增加連勝)
    StorageService.recordDailyTask(currentMode);
    const brickReward = typeof BrickRewards !== 'undefined' ? BrickRewards.claimDailyReward() : { granted: false };
    if (typeof BrickRewards !== 'undefined') BrickRewards.renderReward(brickReward);
    updateQuestTrail(5, true);
    announceToScreenReader(currentMode === 'learn' ? '已完成今日新單字任務。' : '已完成每日複習。');
    
    // 顯示單字總結
    const summaryContainer = document.getElementById('learned-summary');
    summaryContainer.innerHTML = '';
    currentBatch.forEach(word => {
        const div = document.createElement('div');
        div.className = 'word-list-item';
        const wordStr = word['英文單字 (Vocabulary)'] || word.word;
        const transStr = word['中文解釋 (Chinese Meaning)'] || word.translation;
        div.textContent = `${wordStr} - ${transStr}`;
        summaryContainer.appendChild(div);
    });
    
    document.getElementById('btn-complete-home').onclick = () => {
        switchView('home-view');
        updateStats();
    };
}
