// Declarative actions only. No executable handlers or external URLs.
export const stories = [
  {
    id: 'token',
    from: 'laundromat_drum',
    to: 'arcade_coin',
    delay: 4,
    action: 'rhythm',
    pending: { en: 'Something is rattling in the washer…', zh: '滚筒里有东西在响……' },
    found: { en: 'A token! Follow the gold ring to Retro Arcade.', zh: '滚筒里掉出一枚游戏币，跟着金圈去街机厅。' },
    lead: { en: 'To the arcade!', zh: '去街机厅，跟我来！' },
    use: { en: '[F] Use token · Tap F when the screens flash', zh: '[F] 投币开局 · 屏幕闪亮时按 F' },
    done: { en: 'Perfect timing! The arcade lights up.', zh: '节拍挑战成功！整排机台为你亮灯。' },
  },
  {
    id: 'record',
    from: 'antique_clock',
    to: 'bar_music',
    delay: 1.8,
    action: 'track',
    notes: [220, 329.63, 392, 493.88, 440, 329.63, 293.66, 246.94, 196, 293.66, 369.99, 440, 392, 293.66, 246.94, 220],
    pending: { en: 'A sleeve slips from the clock…', zh: '钟摆后面露出一只唱片袋……' },
    found: { en: 'Vinyl found · Follow the gold ring to Afterglow Bar', zh: '找到一张黑胶唱片，跟着金圈去酒吧。' },
    lead: { en: 'This way to Afterglow!', zh: '来，我带你去酒吧！' },
    use: { en: '[F] Turn on the jukebox for the new record', zh: '[F] 打开点唱机播放新唱片' },
    done: { en: 'Now playing · Last Tram Home', zh: '正在播放《末班电车》' },
  },
];
