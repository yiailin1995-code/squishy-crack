// The heads that get slapped: made-up clay people, or rather everyday nuisances. How they look, what they can take, and what they say.
// first: on arriving. idle: when nobody hits them. weak, fair, hard: after a slap like that. out: on being sent flying.
export const FOES = [
  {
    name: '嘴硬哥', hp: 260, voice: 150,
    look: { skin: 0xf09c10, lid: 0xe08a10, nose: 0xe86a1c, lips: 0xd1583a, hair: 'bowl', tint: 0x3b1f16 },
    first: '我站著給你打。', out: '我只是腳滑。',
    idle: ['來啊，怕你？', '手舉那麼高，要投降嗎？', '我數到三。一、二……', '你昨天是不是沒睡好？'],
    weak: ['這叫摸。', '幫我抓癢？', '沒吃飯嗎？'], fair: ['嗯，還行。', '有點意思。', '這邊也來一下？'], hard: ['我剛剛在哪裡？', '不痛，真的不痛。'],
  },
  {
    name: '加班王', hp: 340, voice: 112,
    look: { skin: 0xe88470, lid: 0xd46f5e, nose: 0xd95848, lips: 0xb23f3a, hair: 'thin', tint: 0x4a4038, glasses: true, tache: true },
    first: '這個週末有空吧？', out: '明天照常上班……',
    idle: ['這個很簡單，五分鐘。', '下班前給我就好。', '年輕人不要計較。', '我們公司就像一家人。', '先做，錢再說。'],
    weak: ['你的態度要改一下。', '這件事要寫報告。'], fair: ['我要找人資！', '你的考績……'], hard: ['我准假！我准假！', '加薪，好商量！'],
  },
  {
    name: '詐騙專員', hp: 420, voice: 178,
    look: { skin: 0x9dbd45, lid: 0x87a638, nose: 0xc9b13c, lips: 0xa8483c, hair: 'slick', tint: 0x1c2024, headset: true },
    first: '恭喜您中大獎了！', out: '您撥的號碼是空號……',
    idle: ['您的帳戶有異常。', '我是你表哥啊。', '只要先付運費就好。', '這件事不要告訴銀行。', '現在不買就沒有了。'],
    weak: ['您先別激動。', '為您轉接下一位。'], fair: ['這通電話有錄音！', '您這樣我很難做事。'], hard: ['我退錢！我退錢！', '我換工作！'],
  },
  {
    name: '星期一', hp: 500, voice: 96,
    look: { skin: 0x7299bd, lid: 0x5b82a8, nose: 0x8f7fb0, lips: 0x8a4a62, hair: 'cap', tint: 0xd9a63a, sleepy: 0.16 },
    first: '早安，我又來了。', out: '下週見……',
    idle: ['鬧鐘響過三次了。', '今天有八個會。', '離週末還有五天。', '再睡一下？不行。'],
    weak: ['打我也不會變星期五。', '咖啡喝了嗎？'], fair: ['再打也要上班。', '我下週還會來。'], hard: ['好啦，放你一天假！', '我改成星期六！'],
  },
  {
    name: '半夜的蚊子', hp: 600, voice: 260,
    look: { skin: 0x8f74b4, lid: 0x785e9c, nose: 0x4b3a5e, lips: 0x5a2f4a, hair: 'fuzz', tint: 0x2c2438, beak: true },
    first: '嗡，你睡了嗎？', out: '我去隔壁……',
    idle: ['我就在你耳朵旁邊。', '開燈也找不到我。', '只吸一口就好。', '腳踝借我一下。', '嗡嗡嗡嗡嗡。'],
    weak: ['是在幫我搧風嗎？', '你的血型不錯。'], fair: ['我的翅膀！', '你明天會很癢。'], hard: ['我改吃素！', '別開電蚊拍！'],
  },
];
