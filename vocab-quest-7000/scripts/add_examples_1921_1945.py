import pandas as pd

excel_file = "words.xlsx"
df = pd.read_excel(excel_file)

examples = [
    {"en": "I wake up at 6 AM every morning.", "tw": "我每天早上六點醒來。"},
    {"en": "Where are you from?", "tw": "你從哪裡來？"},
    {"en": "I don't know whether he will come.", "tw": "我不知道他是否會來。"},
    {"en": "Which color do you prefer?", "tw": "你比較喜歡哪種顏色？"},
    {"en": "I read a book while waiting.", "tw": "我在等候的時候看書。"},
    {"en": "She is wearing a white dress.", "tw": "她穿著一件白色的洋裝。"},
    {"en": "Who is that man?", "tw": "那個男人是誰？"},
    {"en": "He ate the whole cake.", "tw": "他把整個蛋糕都吃掉了。"},
    {"en": "Whose bag is this?", "tw": "這是誰的包包？"},
    {"en": "Why are you crying?", "tw": "你為什麼哭？"},
    {"en": "The temperature is below zero.", "tw": "氣溫在零度以下。"},
    {"en": "We went to the zoo to see the animals.", "tw": "我們去動物園看動物。"},
    {"en": "I hurt my wrist playing tennis.", "tw": "我打網球時傷了手腕。"},
    {"en": "Please write your name here.", "tw": "請在這裡寫下你的名字。"},
    {"en": "He is a famous writer.", "tw": "他是一位著名的作家。"},
    {"en": "Something is wrong with my computer.", "tw": "我的電腦出問題了。"},
    {"en": "The children are playing in the yard.", "tw": "孩子們在院子裡玩耍。"},
    {"en": "Happy New Year!", "tw": "新年快樂！"},
    {"en": "Bananas are yellow.", "tw": "香蕉是黃色的。"},
    {"en": "Yes, I can do it.", "tw": "是的，我能做到。"},
    {"en": "I saw him yesterday.", "tw": "我昨天看到他。"},
    {"en": "I haven't finished my homework yet.", "tw": "我還沒寫完功課。"},
    {"en": "She is very young.", "tw": "她很年輕。"},
    {"en": "He spent his youth in the country.", "tw": "他的青春時光在鄉下度過。"},
    {"en": "This cake is really yummy.", "tw": "這個蛋糕真好吃。"}
]

if 'example_en' not in df.columns:
    df['example_en'] = ""
if 'example_tw' not in df.columns:
    df['example_tw'] = ""

start_index = 1920
for i, ex in enumerate(examples):
    df.at[start_index + i, 'example_en'] = ex['en']
    df.at[start_index + i, 'example_tw'] = ex['tw']

df.to_excel(excel_file, index=False)
print(f"Successfully added examples {start_index + 1} to {start_index + len(examples)} to words.xlsx")
