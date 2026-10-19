// 處理 UI 狀態切換與初始化
document.addEventListener('DOMContentLoaded', () => {
    // 檢查資料庫是否更新，如果更新則清空進度
    const currentDbVersion = wordList ? wordList.length.toString() : '0';
    StorageService.migrateLegacyData([currentDbVersion, '1945'], currentDbVersion);
    StorageService.pruneUnknownWordIds(wordList.map(word => word.id));
    const savedDbVersion = StorageService.getDbVersion();
    if (savedDbVersion !== currentDbVersion) {
        StorageService.setDbVersion(currentDbVersion);
        console.log("偵測到資料庫更新，已保留相容的學習進度。");
    }

    // V5: 已完成但尚未打開 V5 的使用者，也能領取當天唯一獎勵。
    if (typeof BrickRewards !== 'undefined') BrickRewards.claimDailyReward();

    // 1. 初始化統計數據 (從 data.js 的 StorageService 讀取)
    updateStats();

    document.getElementById('btn-learn').addEventListener('click', () => {
        if (typeof startLearningFlow === 'function') {
            startLearningFlow();
        } else {
            alert('學習模組尚未載入');
        }
    });

    document.getElementById('btn-review').addEventListener('click', () => {
        if (typeof startReviewFlow === 'function') {
            startReviewFlow();
        } else {
            alert('學習模組尚未載入');
        }
    });

    document.getElementById('btn-exit-practice').addEventListener('click', () => {
        const shouldLeave = window.confirm('要先離開這次練習嗎？目前這一輪的進度不會保存。');
        if (shouldLeave) {
            document.onkeypress = null;
            switchView('home-view');
            updateStats();
            announceToScreenReader('已離開練習，回到今日任務。');
        }
    });
    
    document.getElementById('btn-wordbook').addEventListener('click', () => {
        switchView('wordbook-view');
        renderWordbook();
    });

    document.getElementById('btn-mistakes').addEventListener('click', () => {
        switchView('mistakes-view');
        renderMistakes();
    });
    
    document.getElementById('btn-export-report').addEventListener('click', () => {
        let studentName = localStorage.getItem('studentName');
        if (!studentName) {
            studentName = prompt('請輸入你的姓名或學號（系統會記住）：');
            if (studentName) {
                localStorage.setItem('studentName', studentName.trim());
            } else {
                return; // 使用者取消
            }
        }
        
        const learnedCount = StorageService.getLearnedWords().length;
        const streakCount = StorageService.getStreak();
        const dailyStatus = StorageService.getDailyStatus();
        const totalWords = typeof wordList !== 'undefined' ? wordList.length : 1943;
        const today = new Date().toLocaleDateString();
        
        const isTaskDone = dailyStatus.learnCompleted && dailyStatus.reviewCompleted ? '已完成' : '未完成（請確認新單字與複習皆已完成）';
        
        // 抓出前三名錯題
        const mistakesObj = StorageService.getMistakes();
        const mistakeIds = Object.keys(mistakesObj).map(id => parseInt(id));
        mistakeIds.sort((a, b) => mistakesObj[b] - mistakesObj[a]);
        const topMistakes = mistakeIds.slice(0, 3).map(id => {
            const w = wordList.find(word => word.id === id);
            return w ? `${w['英文單字 (Vocabulary)'] || w.word}(${mistakesObj[id]}次)` : '';
        }).filter(w => w).join(', ');
        
        const mistakeText = topMistakes ? `\n需加強單字：${topMistakes}` : '\n目前沒有錯題！';
        
        const report = `【Vocab Quest 學習報告】\n學生：${studentName}\n日期：${today}\n目前連勝：${streakCount} 天\n累積單字：${learnedCount} / ${totalWords}\n今日任務：${isTaskDone}${mistakeText}`;
        
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(report).then(() => {
                alert('學習報告已複製，現在可以貼上並傳送給老師。');
            }).catch(err => {
                // 備用方案
                prompt('請手動複製以下報告：', report);
            });
        } else {
            prompt('請手動複製以下報告：', report);
        }
    });

    // 多個返回首頁的按鈕
    document.querySelectorAll('#btn-back-home, .btn-back-home-general').forEach(btn => {
        btn.addEventListener('click', () => {
            switchView('home-view');
            updateStats(); // 回首頁時更新數據
        });
    });

    if (typeof BrickRewards !== 'undefined') BrickRewards.init();
});

// 切換不同的 View (畫面)
function switchView(viewId) {
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
        view.classList.add('hidden');
    });
    const target = document.getElementById(viewId);
    if(target) {
        target.classList.remove('hidden');
        target.classList.add('active');
    }

    const practiceViews = ['learn-view', 'practice-mc-view', 'practice-match-view', 'practice-fill-view'];
    const practiceShell = document.getElementById('practice-shell');
    if (practiceShell) {
        practiceShell.classList.toggle('hidden', !practiceViews.includes(viewId));
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
}

let questVisualStep = 0;

function updateQuestTrail(stepIndex, completedAll = false) {
    const steps = Array.from(document.querySelectorAll('.quest-step'));
    if (steps.length === 0) return;

    const safeStep = Math.max(0, Math.min(stepIndex, steps.length - 1));
    const previousStep = questVisualStep;
    questVisualStep = safeStep;

    steps.forEach((step, index) => {
        const isComplete = completedAll || index < safeStep;
        const isCurrent = !completedAll && index === safeStep;
        step.classList.toggle('is-complete', isComplete);
        step.classList.toggle('is-current', isCurrent);
        step.toggleAttribute('aria-current', isCurrent);

        if (isComplete && index >= previousStep && !completedAll) {
            step.classList.remove('just-completed');
            void step.offsetWidth;
            step.classList.add('just-completed');
        } else {
            step.classList.remove('just-completed');
        }
    });

    const completedCount = document.getElementById('quest-completed-count');
    if (completedCount) completedCount.textContent = completedAll ? steps.length : safeStep;

    const statusCopy = document.getElementById('quest-status-copy');
    if (statusCopy) {
        const labels = ['準備開始今天的單字任務', '正在認識 5 個新單字', '正在用選擇題確認記憶', '正在配對英文與中文', '最後一關：完成拼字', '今天的 Quest Trail 已完成'];
        statusCopy.textContent = completedAll ? labels[5] : labels[safeStep];
    }
}

function updatePracticeHeader(stageIndex, stageLabel, current, total, overallPercent) {
    const label = document.getElementById('practice-stage-label');
    const count = document.getElementById('practice-question-count');
    const fill = document.getElementById('practice-progress-fill');
    const progress = document.querySelector('.practice-progress');
    const safePercent = Math.max(0, Math.min(overallPercent, 100));

    if (label) label.textContent = stageLabel;
    if (count) count.textContent = `${current} / ${total}`;
    if (fill) fill.style.width = `${safePercent}%`;
    if (progress) progress.setAttribute('aria-valuenow', Math.round(safePercent));

    document.querySelectorAll('.practice-stage-dots li').forEach((item, index) => {
        const itemStage = index + 1;
        item.classList.toggle('is-complete', itemStage < stageIndex);
        item.classList.toggle('is-current', itemStage === stageIndex);
        item.toggleAttribute('aria-current', itemStage === stageIndex);
    });

    updateQuestTrail(stageIndex);
}

function restartMotion(element, className = 'content-enter') {
    if (!element) return;
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
}

function announceToScreenReader(message) {
    const region = document.getElementById('global-live-region');
    if (!region) return;
    region.textContent = '';
    window.setTimeout(() => {
        region.textContent = message;
    }, 20);
}

// 更新首頁右上角的進度
function updateStats() {
    const learnedCount = StorageService.getLearnedWords().length;
    const streakCount = StorageService.getStreak();
    
    // Header
    const headerLearned = document.getElementById('learned-count');
    const headerStreak = document.getElementById('streak-count');
    if (headerLearned) headerLearned.textContent = learnedCount;
    if (headerStreak) headerStreak.textContent = streakCount;
    
    // Progress Card
    const displayLearned = document.getElementById('learned-count-display');
    const displayStreak = document.getElementById('streak-count-display');
    if (displayLearned) displayLearned.textContent = learnedCount;
    if (displayStreak) displayStreak.textContent = streakCount;
    
    const totalWords = typeof wordList !== 'undefined' ? wordList.length : 1943;
    const progressPercent = totalWords > 0 ? (learnedCount / totalWords) * 100 : 0;
    const progressBar = document.getElementById('overall-progress');
    if (progressBar) {
        progressBar.style.width = `${progressPercent}%`;
    }
    const progressTrack = progressBar ? progressBar.parentElement : null;
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', Math.round(progressPercent));
    
    // Daily Task Status
    const dailyStatus = StorageService.getDailyStatus();
    const taskLearnEl = document.getElementById('task-learn-status');
    const taskReviewEl = document.getElementById('task-review-status');
    
    updateTaskStatus(taskLearnEl, dailyStatus.learnCompleted);
    updateTaskStatus(taskReviewEl, dailyStatus.reviewCompleted);

    const learnButton = document.getElementById('btn-learn');
    const reviewButton = document.getElementById('btn-review');
    if (learnButton) learnButton.textContent = dailyStatus.learnCompleted ? '再挑戰 5 個新單字' : '開始 5 個新單字';
    if (reviewButton) reviewButton.textContent = dailyStatus.reviewCompleted ? '再複習一次' : '開始每日複習';
    if (typeof BrickRewards !== 'undefined') BrickRewards.updateHomeEntry();

    if (dailyStatus.learnCompleted) {
        updateQuestTrail(5, true);
    } else if (document.getElementById('home-view')?.classList.contains('active')) {
        updateQuestTrail(questVisualStep);
    }
}

function updateTaskStatus(element, isComplete) {
    if (!element) return;
    element.dataset.state = isComplete ? 'complete' : 'pending';
    const copy = element.querySelector('.task-copy');
    if (copy) copy.textContent = isComplete ? '已完成' : '待完成';
}

// 渲染單字本
function renderWordbook() {
    const listContainer = document.getElementById('wordbook-list');
    listContainer.innerHTML = '';
    
    const learnedIds = StorageService.getLearnedWords();
    if (learnedIds.length === 0) {
        listContainer.innerHTML = '<p style="text-align:center; color: var(--text-muted); padding: 2rem;">目前還沒有學習任何單字喔！</p>';
        return;
    }
    
    // 反轉陣列，讓最新學習的顯示在最上面
    const sortedIds = [...learnedIds].reverse();
    
    sortedIds.forEach(id => {
        const wordObj = wordList.find(w => w.id === id);
        if (wordObj) {
            const item = document.createElement('div');
            item.className = 'book-list-item';
            
            const infoDiv = document.createElement('div');
            infoDiv.className = 'book-word-info';
            
            const wordEl = document.createElement('span');
            wordEl.className = 'book-word';
            wordEl.textContent = wordObj['英文單字 (Vocabulary)'] || wordObj.word;
            
            const transEl = document.createElement('span');
            transEl.className = 'book-trans';
            transEl.textContent = wordObj['中文解釋 (Chinese Meaning)'] || wordObj.translation;
            
            infoDiv.appendChild(wordEl);
            infoDiv.appendChild(transEl);
            item.appendChild(infoDiv);
            
            listContainer.appendChild(item);
        }
    });
}

// 渲染錯題本
function renderMistakes() {
    const listContainer = document.getElementById('mistakes-list');
    listContainer.innerHTML = '';
    
    const mistakesObj = StorageService.getMistakes();
    const mistakeIds = Object.keys(mistakesObj).map(id => parseInt(id));
    
    if (mistakeIds.length === 0) {
        listContainer.innerHTML = '<p style="text-align:center; color: var(--text-muted); padding: 2rem;">太棒了！目前沒有任何錯題喔！</p>';
        return;
    }
    
    // 依照錯誤次數由高到低排序
    mistakeIds.sort((a, b) => mistakesObj[b] - mistakesObj[a]);
    
    mistakeIds.forEach(id => {
        const wordObj = wordList.find(w => w.id === id);
        if (wordObj) {
            const item = document.createElement('div');
            item.className = 'book-list-item';
            
            const infoDiv = document.createElement('div');
            infoDiv.className = 'book-word-info';
            
            const wordEl = document.createElement('span');
            wordEl.className = 'book-word';
            wordEl.textContent = wordObj['英文單字 (Vocabulary)'] || wordObj.word;
            
            const transEl = document.createElement('span');
            transEl.className = 'book-trans';
            transEl.textContent = wordObj['中文解釋 (Chinese Meaning)'] || wordObj.translation;
            
            infoDiv.appendChild(wordEl);
            infoDiv.appendChild(transEl);
            
            const countEl = document.createElement('span');
            countEl.className = 'mistake-count';
            countEl.textContent = `錯誤 ${mistakesObj[id]} 次`;
            
            item.appendChild(infoDiv);
            item.appendChild(countEl);
            
            listContainer.appendChild(item);
        }
    });
}

// 學習邏輯已移至 learn.js
