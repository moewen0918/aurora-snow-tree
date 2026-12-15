export const FRIEND_NAME = 'My Friend';
export const SENDER_NAME = 'Your Friend';
export const SUBTITLE = '愿星光与温暖常伴你左右';

/**
 * 照片列表（开源示例默认使用程序生成的冬日艺术拍立得卡片，不含任何真实照片）。
 * 如需替换为你自己的照片：把图片放进 assets/photos/，并给对应项加上 src: 'assets/photos/01.jpg' 即可。
 */
export const PHOTOS = [
  { id: 1, w: 900, h: 1200, caption: '雪夜里的第一缕星光', demo: { bg: ['#0e1c47', '#264d7a', '#63d8c4'], icon: '❄️', title: 'Winter Night' } },
  { id: 2, w: 1200, h: 900, caption: '把好心情装进这一帧里', demo: { bg: ['#1a1640', '#4d2d73', '#f29bc4'], icon: '🌌', title: 'Aurora Sky' } },
  { id: 3, w: 900, h: 1200, caption: '冬日限定的温柔时刻', demo: { bg: ['#261838', '#6e3456', '#ffcb85'], icon: '✨', title: 'Warm Glow' } },
  { id: 4, w: 900, h: 1200, caption: '雪花落在肩头的夜晚', demo: { bg: ['#0b1e3b', '#1b4965', '#9ee8ff'], icon: '🌨️', title: 'First Snow' } },
  { id: 5, w: 900, h: 1200, caption: '闪闪发光的瞬间值得被收藏', demo: { bg: ['#1c1d3d', '#3e427c', '#ffd68c'], icon: '⭐', title: 'Starlight' } },
  { id: 6, w: 900, h: 1200, caption: '愿你每天都有这么多开心', demo: { bg: ['#2b132b', '#75294c', '#ff9db8'], icon: '🎁', title: 'Sweet Gift' } },
  { id: 7, w: 900, h: 1200, caption: '一起走过的四季都值得纪念', demo: { bg: ['#0f2930', '#1f6166', '#86f0cf'], icon: '🌲', title: 'Pine Forest' } },
  { id: 8, w: 900, h: 1200, caption: '抬头就能看见满天星河', demo: { bg: ['#0d1333', '#242c66', '#a8b8ff'], icon: '🌠', title: 'Meteor Wish' } },
  { id: 9, w: 1200, h: 900, caption: '一杯热可可与温暖炉火', demo: { bg: ['#2c1816', '#7a3b2e', '#f8c882'], icon: '☕', title: 'Cozy Cocoa' } },
  { id: 10, w: 900, h: 1200, caption: '圣诞铃声在雪夜轻轻响起', demo: { bg: ['#1a2142', '#394f82', '#ffe0a3'], icon: '🔔', title: 'Jingle Bells' } },
  { id: 11, w: 900, h: 1200, caption: '把此刻的心愿寄给星空', demo: { bg: ['#121b3d', '#2b4775', '#8ad6ff'], icon: '🌙', title: 'Moonlight' } },
  { id: 12, w: 900, h: 1200, caption: '冬天很冷，但灯火很暖', demo: { bg: ['#2a1a1f', '#6b343d', '#ffbe7d'], icon: '🕯️', title: 'Candlelight' } },
  { id: 13, w: 900, h: 1200, caption: '愿你被这个世界温柔以待', demo: { bg: ['#142038', '#335378', '#c8e4ff'], icon: '☃️', title: 'Snowman' } },
  { id: 14, w: 900, h: 1200, caption: '极光在北方天空悄悄起舞', demo: { bg: ['#0b2434', '#1d5e69', '#a682ff'], icon: '💫', title: 'Northern Lights' } },
  { id: 15, w: 900, h: 1200, caption: '拆开属于冬天的浪漫惊喜', demo: { bg: ['#261430', '#5e2b66', '#ffaad4'], icon: '🎀', title: 'Ribbon' } },
  { id: 16, w: 900, h: 1200, caption: '愿你永远保持这份热爱与勇敢', demo: { bg: ['#131f3b', '#2f5278', '#ffd996'], icon: '🧭', title: 'Journey' } },
  { id: 17, w: 900, h: 1200, caption: '星尘汇聚成最亮的圣诞树', demo: { bg: ['#0f1a36', '#284570', '#8ef0d8'], icon: '🎄', title: 'Light Tree' } },
  { id: 18, w: 900, h: 1200, caption: '未来的很多个冬天也要开心', demo: { bg: ['#201738', '#4c3478', '#e2b8ff'], icon: '🎆', title: 'Fireworks' } },
  { id: 19, w: 900, h: 1200, caption: '平安喜乐，万事胜意', demo: { bg: ['#1e223d', '#48507a', '#ffdf9e'], icon: '🌟', title: 'Best Wishes' } },
  { id: 20, w: 900, h: 1200, caption: 'Merry Christmas 🎄', demo: { bg: ['#171f3b', '#3a4f80', '#fff0c8'], icon: '💌', title: 'Merry Christmas' } },
];

/**
 * 树下可拆开的礼物盒文案（前 6 个为核心彩蛋，集齐 6/6 会触发金色流星雨与圣诞信弹窗）。
 * 你可以自由修改为属于你和朋友的独家回忆与兑换券。
 */
export const MEMORY_GIFTS = [
  {
    tag: '冬日彩蛋 01 / 06',
    icon: '☀️',
    title: '致温暖又闪亮的好朋友',
    body: '谢谢你一直以来带来的温暖与真诚。无论四季怎么更替，有你陪伴的日子总像冬日里的暖阳一样令人安心。',
    footer: 'Warmest Christmas Wishes',
  },
  {
    tag: '冬日彩蛋 02 / 06',
    icon: '⭐',
    title: '一起发光的日子',
    body: '那些并肩努力、互相打气的瞬间，回头看都闪闪发光。愿新的一年里，你的每一次付出都有最美好的回响。',
    footer: 'Keep Shining Bright',
  },
  {
    tag: '冬日彩蛋 03 / 06',
    icon: '✨',
    title: '勇敢解锁新体验',
    body: '愿你在未来的旅途中永远保持好奇与勇气，去探索更多喜欢的风景，去实现每一个闪闪发亮的小愿望。',
    footer: 'Adventure Awaits',
  },
  {
    tag: '冬日彩蛋 04 / 06',
    icon: '☕',
    title: '冬日暖心能量补给',
    body: '天冷的时候记得添衣，累的时候记得歇一歇。愿热腾腾的饮品和好心情，随时都能接住你的小疲惫。',
    footer: 'Stay Cozy & Happy',
  },
  {
    tag: '冬日彩蛋 05 / 06',
    icon: '💌',
    title: '被珍藏的每一次感动',
    body: '生活里那些认真写下的字句、用心挑选的礼物与真诚的问候，都是时光里最柔软、最值得反复翻阅的宝藏。',
    footer: 'Cherished Memories',
  },
  {
    tag: '冬日彩蛋 06 / 06',
    icon: '🎄',
    title: '岁岁常相见',
    body: '很高兴能一直走在彼此的时光里。不管以后各自奔赴怎样的远方，愿我们永远平安喜乐、常联系、常见面。',
    footer: 'Merry Christmas',
  },
  {
    tag: '隐藏兑换券',
    icon: '🎟️',
    title: '「任意热饮」兑换券',
    body: '凭本张彩蛋截图，随时可以兑换一杯你最喜欢的奶茶、咖啡或热可可，永久有效！',
    footer: '有效期：永久有效',
  },
  {
    tag: '隐藏兑换券',
    icon: '🎡',
    title: '「说走就走出去玩」预约券',
    body: '无论是逛街、探店、看展还是拍照，随时欢迎预约一场开心无负担的小出游！',
    footer: '有效期：永久有效',
  },
  {
    tag: '冬日祝福',
    icon: '❄️',
    title: '冬日上上签',
    body: '恭喜抽中冬日上上签！愿你新的一年顺顺利利、烦恼像雪花一样融化，好运像圣诞树上的星光一样源源不断。',
    footer: 'Merry Christmas',
  },
];

export const LETTER = {
  salutation: '亲爱的朋友：',
  paragraphs: [
    '圣诞快乐！想把这个冬天的第一份浪漫，做成一棵在雪夜与极光下发光的粒子圣诞树送给你。',
    '感谢这一年里所有的陪伴、鼓励与真诚。每当想起一起度过的温暖时光，心里总会被悄悄点亮。',
    '在这片雪夜里，你可以用鼠标或隔空手势凝聚星尘、让圣诞树炸开成漫天星河，也可以点开环绕的拍立得照片与树下的礼物盒，拆开藏在里面的小祝福。',
    '别忘了在雪夜里放飞一颗许愿流星，也可以一键保存属于今天的圣诞明信片留念。',
    '愿你永远被爱包围，自由明媚、平安喜乐。圣诞快乐！',
  ],
  signature: SENDER_NAME,
  date: 'Merry Christmas',
};
