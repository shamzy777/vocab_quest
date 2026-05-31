// 處理 UI 狀態切換與初始化
document.addEventListener('DOMContentLoaded', () => {
    // 檢查資料庫是否更新，如果更新則清空進度
    const currentDbVersion = wordList ? wordList.length.toString() : '0';
    const savedDbVersion = localStorage.getItem('dbVersion');
    if (savedDbVersion !== currentDbVersion) {
        localStorage.removeItem('learnedWords');
        localStorage.removeItem('mistakes');
        localStorage.removeItem('streak');
        localStorage.setItem('dbVersion', currentDbVersion);
        console.log("偵測到資料庫更新，已重設學習進度。");
    }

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
        const totalWords = typeof wordList !== 'undefined' ? wordList.length : 4008;
        const today = new Date().toLocaleDateString();
        
        const isTaskDone = dailyStatus.learnCompleted && dailyStatus.reviewCompleted ? '✅ 已完成' : '❌ 未完成 (請確認新單字與複習皆為綠燈)';
        
        // 抓出前三名錯題
        const mistakesObj = StorageService.getMistakes();
        const mistakeIds = Object.keys(mistakesObj).map(id => parseInt(id));
        mistakeIds.sort((a, b) => mistakesObj[b] - mistakesObj[a]);
        const topMistakes = mistakeIds.slice(0, 3).map(id => {
            const w = wordList.find(word => word.id === id);
            return w ? `${w['英文單字 (Vocabulary)'] || w.word}(${mistakesObj[id]}次)` : '';
        }).filter(w => w).join(', ');
        
        const mistakeText = topMistakes ? `\n⚠️ 需加強單字：${topMistakes}` : '\n✨ 太神啦！目前沒有錯題！';
        
        const report = `【勇者背單字報告】\n👨‍🎓 學生：${studentName}\n📅 日期：${today}\n🔥 目前連勝：${streakCount} 天\n📖 累積單字：${learnedCount} / ${totalWords}\n🎯 今日任務：${isTaskDone}${mistakeText}`;
        
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(report).then(() => {
                alert('✅ 學習報告已複製！請直接貼上並傳送給老師。');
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
    
    const totalWords = typeof wordList !== 'undefined' ? wordList.length : 4008;
    const progressPercent = totalWords > 0 ? (learnedCount / totalWords) * 100 : 0;
    const progressBar = document.getElementById('overall-progress');
    if (progressBar) {
        progressBar.style.width = `${progressPercent}%`;
    }
    
    // Daily Task Status
    const dailyStatus = StorageService.getDailyStatus();
    const taskLearnEl = document.getElementById('task-learn-status');
    const taskReviewEl = document.getElementById('task-review-status');
    
    if (taskLearnEl) {
        taskLearnEl.textContent = dailyStatus.learnCompleted ? '✅ 學習新單字' : '❌ 學習新單字';
        taskLearnEl.style.color = dailyStatus.learnCompleted ? 'var(--secondary-color)' : 'var(--danger-color)';
    }
    if (taskReviewEl) {
        taskReviewEl.textContent = dailyStatus.reviewCompleted ? '✅ 每日複習' : '❌ 每日複習';
        taskReviewEl.style.color = dailyStatus.reviewCompleted ? 'var(--secondary-color)' : 'var(--danger-color)';
    }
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
