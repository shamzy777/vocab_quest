// 學習流程控制模組
const WORDS_PER_DAY = 5;

let currentBatch = [];
let currentLearnIndex = 0;
let currentMCIndex = 0;
let currentFillIndex = 0;
let currentMode = 'learn'; // 'learn' 或 'review'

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
    showLearnCard();
}

function startReviewFlow() {
    currentMode = 'review';
    
    const learnedIds = StorageService.getLearnedWords();
    const mistakesObj = StorageService.getMistakes();
    const mistakeIds = Object.keys(mistakesObj).map(id => parseInt(id));
    
    if (learnedIds.length === 0) {
        alert("你還沒有學習任何單字，先去「學習新單字」吧！");
        return;
    }
    
    // 挑選最多 2 個錯題 (必須是已學習過的)
    let availableMistakes = mistakeIds.filter(id => learnedIds.includes(id));
    availableMistakes = availableMistakes.sort(() => 0.5 - Math.random());
    const selectedMistakes = availableMistakes.slice(0, 2);
    
    // 挑選其他已學習的單字補足 5 個 (排除剛選的錯題)
    let remainingLearned = learnedIds.filter(id => !selectedMistakes.includes(id));
    remainingLearned = remainingLearned.sort(() => 0.5 - Math.random());
    
    const neededLearnedCount = WORDS_PER_DAY - selectedMistakes.length;
    const selectedLearned = remainingLearned.slice(0, neededLearnedCount);
    
    const finalIds = [...selectedMistakes, ...selectedLearned];
    
    // 將 ID 轉換回 wordObj
    currentBatch = finalIds.map(id => wordList.find(w => w.id === id)).filter(w => w);
    
    if (currentBatch.length === 0) {
        alert("無法獲取複習單字。");
        return;
    }
    
    // 複習模式跳過字卡，直接進入選擇題練習
    startMCPractice();
}

// 階段 1：展示單字卡
function showLearnCard() {
    if (currentLearnIndex >= currentBatch.length) {
        // 第一階段結束，進入第二階段 (選擇題)
        startMCPractice();
        return;
    }
    
    const word = currentBatch[currentLearnIndex];
    document.getElementById('learn-word').textContent = word['英文單字 (Vocabulary)'] || word.word;
    document.getElementById('learn-pos').textContent = word['詞性 (Part of Speech)'] || word.pos || '';
    document.getElementById('learn-translation').textContent = word['中文解釋 (Chinese Meaning)'] || word.translation;
    document.getElementById('learn-example-en').textContent = word.example_en || 'No example available.';
    document.getElementById('learn-example-tw').textContent = word.example_tw || '';
    
    const nextBtn = document.getElementById('btn-next-word');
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
    
    // 更新進度條
    const progress = ((currentMCIndex) / currentBatch.length) * 100;
    document.getElementById('mc-progress').style.width = `${progress}%`;
    
    const targetWordObj = currentBatch[currentMCIndex];
    const targetWordStr = targetWordObj['英文單字 (Vocabulary)'] || targetWordObj.word;
    const exampleEn = targetWordObj.example_en || '';
    
    // 挖空例句 (不區分大小寫取代)
    const regex = new RegExp(`\\b${targetWordStr}\\b`, 'gi');
    let blankedSentence = exampleEn.replace(regex, '___');
    if (blankedSentence === exampleEn) {
        // 如果精準匹配失敗，使用寬鬆匹配 (例如單字有變化形如 verb+s)
        const looseRegex = new RegExp(targetWordStr, 'gi');
        blankedSentence = exampleEn.replace(looseRegex, '___');
    }
    
    document.getElementById('mc-example-en').textContent = blankedSentence;
    
    // 產生選項
    const optionsContainer = document.getElementById('mc-options');
    optionsContainer.innerHTML = '';
    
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
                // 標示其他選項為 disabled
                Array.from(optionsContainer.children).forEach(childBtn => {
                    childBtn.disabled = true;
                });
                nextBtn.classList.remove('hidden');
            } else {
                // 答錯了
                btn.classList.add('wrong');
                btn.disabled = true; // 讓點過的錯誤選項不能再點
                StorageService.addMistake(targetWordObj.id);
            }
        };
        optionsContainer.appendChild(btn);
    });
    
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
    
    const enCol = document.getElementById('match-en-col');
    const twCol = document.getElementById('match-tw-col');
    enCol.innerHTML = '';
    twCol.innerHTML = '';
    
    // 將 currentBatch 打亂
    const enWords = [...currentBatch].sort(() => 0.5 - Math.random());
    const twWords = [...currentBatch].sort(() => 0.5 - Math.random());
    
    const nextBtn = document.getElementById('btn-match-next');
    nextBtn.classList.add('hidden');
    
    enWords.forEach(word => {
        const btn = document.createElement('button');
        btn.className = 'match-btn';
        btn.textContent = word['英文單字 (Vocabulary)'] || word.word;
        btn.dataset.id = word.id;
        
        btn.onclick = () => {
            if (btn.classList.contains('matched')) return;
            // Deselect other EN
            Array.from(enCol.children).forEach(c => c.classList.remove('selected'));
            btn.classList.add('selected');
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
        
        btn.onclick = () => {
            if (btn.classList.contains('matched')) return;
            // Deselect other TW
            Array.from(twCol.children).forEach(c => c.classList.remove('selected'));
            btn.classList.add('selected');
            selectedTwBtn = btn;
            checkMatch();
        };
        twCol.appendChild(btn);
    });
    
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
            selectedEnBtn.disabled = true;
            selectedTwBtn.disabled = true;
            matchPairsFound++;
            
            selectedEnBtn = null;
            selectedTwBtn = null;
            
            if (matchPairsFound === currentBatch.length) {
                document.getElementById('btn-match-next').classList.remove('hidden');
            }
        } else {
            // 配對失敗
            selectedEnBtn.classList.add('wrong-match');
            selectedTwBtn.classList.add('wrong-match');
            StorageService.addMistake(parseInt(selectedEnBtn.dataset.id));
            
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
    
    // 更新進度條
    const progress = ((currentFillIndex) / currentBatch.length) * 100;
    document.getElementById('fill-progress').style.width = `${progress}%`;
    
    const targetWordObj = currentBatch[currentFillIndex];
    const targetWordStr = targetWordObj['英文單字 (Vocabulary)'] || targetWordObj.word;
    const exampleEn = targetWordObj.example_en || '';
    
    // 挖空例句
    const regex = new RegExp(`\\b${targetWordStr}\\b`, 'gi');
    let blankedSentence = exampleEn.replace(regex, '___');
    if (blankedSentence === exampleEn) {
        const looseRegex = new RegExp(targetWordStr, 'gi');
        blankedSentence = exampleEn.replace(looseRegex, '___');
    }
    
    document.getElementById('fill-example-en').textContent = blankedSentence;
    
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
    
    inputField.focus();
    
    let currentFillMistakes = 0;
    
    // 綁定 Enter 鍵
    inputField.onkeypress = (e) => {
        if (e.key === 'Enter' && !submitBtn.disabled) {
            submitBtn.click();
        }
    };
    
    submitBtn.onclick = () => {
        const userAnswer = inputField.value.trim().toLowerCase();
        const correctAnswer = targetWordStr.toLowerCase();
        
        if (userAnswer === '') return; // 不允許空白提交
        
        if (userAnswer === correctAnswer) {
            inputField.disabled = true;
            submitBtn.disabled = true;
            feedback.textContent = '✅ 正確！';
            feedback.className = 'feedback-text correct';
            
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
            currentFillMistakes++;
            StorageService.addMistake(targetWordObj.id);
            inputField.select(); // 全選方便修改
            
            if (currentFillMistakes === 1) {
                feedback.textContent = `❌ 錯誤！提示：首字母是 ${correctAnswer.charAt(0).toUpperCase()}`;
            } else if (currentFillMistakes >= 2) {
                const transStr = targetWordObj['中文解釋 (Chinese Meaning)'] || targetWordObj.translation;
                feedback.textContent = `❌ 錯誤！提示：${transStr} (${correctAnswer.charAt(0).toUpperCase()}...)`;
            }
            feedback.className = 'feedback-text wrong';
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
        document.querySelector('#complete-view h2').textContent = '🎉 完成今日任務！';
        document.querySelector('#complete-view p').textContent = `你已經學會了 ${currentBatch.length} 個新單字！`;
    } else {
        document.querySelector('#complete-view h2').textContent = '🎉 完成每日複習！';
        document.querySelector('#complete-view p').textContent = `你複習了 ${currentBatch.length} 個單字！`;
    }
    
    // 記錄今日任務進度 (若兩項都完成則自動增加連勝)
    StorageService.recordDailyTask(currentMode);
    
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
