import pandas as pd
import json
import os

# 此腳本將 Excel 單字表轉換為網頁可用的 data.js

# 預設設定
EXCEL_FILE = "words.xlsx"
OUTPUT_FILE = "../js/data.js"

def convert_excel_to_json():
    if not os.path.exists(EXCEL_FILE):
        print(f"錯誤：找不到檔案 {EXCEL_FILE}")
        print("請確定已將單字的 Excel 檔命名為 words.xlsx 並放在 scripts 目錄下。")
        return

    try:
        # 讀取 Excel，建議要有欄位：id, word, translation, pos, example_en, example_tw
        df = pd.read_excel(EXCEL_FILE)
        
        # 如果沒有 id 欄位，自動加上
        if 'id' not in df.columns:
            df.insert(0, 'id', range(1, 1 + len(df)))
            
        # 將 DataFrame 轉為 dictionary list
        words = df.to_dict(orient='records')
        
        # 清理可能出現的 NaN (空值)，替換為空字串
        for word in words:
            for key, value in word.items():
                if pd.isna(value):
                    word[key] = ""
        
        # 建立 JS 內容
        js_content = f"// 此檔案由腳本自動生成，請勿手動修改陣列結構\nconst wordList = {json.dumps(words, ensure_ascii=False, indent=2)};\n\n"
        js_content += """
// LocalStorage Service - 負責處理進度儲存
const StorageService = {
  getLearnedWords: () => JSON.parse(localStorage.getItem('learnedWords') || '[]'),
  addLearnedWord: (id) => {
    const words = StorageService.getLearnedWords();
    if (!words.includes(id)) {
      words.push(id);
      localStorage.setItem('learnedWords', JSON.stringify(words));
    }
  },
  getMistakes: () => JSON.parse(localStorage.getItem('mistakes') || '{}'),
  addMistake: (id) => {
    const mistakes = StorageService.getMistakes();
    mistakes[id] = (mistakes[id] || 0) + 1;
    localStorage.setItem('mistakes', JSON.stringify(mistakes));
  },
  getStreak: () => parseInt(localStorage.getItem('streak') || '0'),
  updateStreak: (days) => {
    localStorage.setItem('streak', days);
  },
  getDailyStatus: () => {
    const today = new Date().toLocaleDateString();
    const statusStr = localStorage.getItem('dailyStatus');
    if (statusStr) {
      const status = JSON.parse(statusStr);
      if (status.date === today) {
        return status;
      }
    }
    return { date: today, learnCompleted: false, reviewCompleted: false };
  },
  recordDailyTask: (type) => {
    const status = StorageService.getDailyStatus();
    if (type === 'learn') status.learnCompleted = true;
    if (type === 'review') status.reviewCompleted = true;
    localStorage.setItem('dailyStatus', JSON.stringify(status));
    
    if (status.learnCompleted && status.reviewCompleted) {
      StorageService.incrementStreak();
    }
  },
  getLastStreakDate: () => localStorage.getItem('lastStreakDate') || '',
  incrementStreak: () => {
    const today = new Date().toLocaleDateString();
    const lastDate = StorageService.getLastStreakDate();
    let currentStreak = StorageService.getStreak();
    
    if (lastDate !== today) {
      if (lastDate === '') {
        currentStreak = 1;
      } else {
        const lastDateObj = new Date(lastDate);
        const todayObj = new Date(today);
        const diffTime = Math.abs(todayObj - lastDateObj);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        
        if (diffDays === 1) {
          currentStreak += 1;
        } else if (diffDays > 1) {
          currentStreak = 1;
        }
      }
      StorageService.updateStreak(currentStreak);
      localStorage.setItem('lastStreakDate', today);
    }
  }
};
"""
        
        # 寫入檔案
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            f.write(js_content)
            
        print(f"✅ 成功將 {len(words)} 個單字寫入 {OUTPUT_FILE}！")
        print("✅ 網頁資料已更新，可以重新整理網頁查看！")
        
    except Exception as e:
        print(f"轉換失敗：{e}")

if __name__ == "__main__":
    convert_excel_to_json()
