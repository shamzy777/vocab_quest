import pandas as pd

excel_file = "words.xlsx"
df = pd.read_excel(excel_file)

examples = [
    {"en": "He is able to swim.", "tw": "他有能力游泳。"},
    {"en": "This book is about dogs.", "tw": "這本書是有關狗的。"},
    {"en": "The bird is flying above the tree.", "tw": "鳥在樹的上方飛。"},
    {"en": "My brother lives abroad.", "tw": "我哥哥住在國外。"},
    {"en": "He is absent today.", "tw": "他今天缺席了。"},
    {"en": "She accepted his gift.", "tw": "她接受了他的禮物。"},
    {"en": "He had a car accident.", "tw": "他發生了車禍。"},
    {"en": "The bank is across the street.", "tw": "銀行在街道對面。"},
    {"en": "It was a brave act.", "tw": "那是個勇敢的行為。"},
    {"en": "We need to take action.", "tw": "我們需要採取行動。"},
    {"en": "He is an active boy.", "tw": "他是個積極的男孩。"},
    {"en": "Reading is a good activity.", "tw": "閱讀是很好的活動。"},
    {"en": "He is a famous actor.", "tw": "他是一位有名的男演員。"},
    {"en": "She is a beautiful actress.", "tw": "她是一位漂亮的女演員。"},
    {"en": "I actually don't know him.", "tw": "我確實不認識他。"},
    {"en": "Please add some sugar.", "tw": "請增加一些糖。"},
    {"en": "What is your address?", "tw": "你的地址是什麼？"},
    {"en": "I admire your courage.", "tw": "我欽佩你的勇氣。"},
    {"en": "This ticket is for adults.", "tw": "這張票是給成人的。"},
    {"en": "I saw an advertisement for a new phone.", "tw": "我看到了一支新手機的廣告。"}
]

if 'example_en' not in df.columns:
    df['example_en'] = ""
if 'example_tw' not in df.columns:
    df['example_tw'] = ""

for i, ex in enumerate(examples):
    df.at[i, 'example_en'] = ex['en']
    df.at[i, 'example_tw'] = ex['tw']

df.to_excel(excel_file, index=False)
print("Successfully added examples to words.xlsx")
