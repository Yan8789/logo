/**
 * 預設校徽 / 系徽清單設定檔
 *
 * 新增更多校徽或系徽時：
 * 1. 把圖片（建議透明背景 PNG、WebP 或 SVG）放進 `logo/` 資料夾
 * 2. 在下方 BADGE_PRESETS 陣列新增或修改對應項目即可！
 */
window.BADGE_PRESETS = [
  {
    id: 'school-1',
    name: '校徽 1',
    category: '校徽',
    src: './logo/校徽1.png'
  },
  {
    id: 'school-2',
    name: '校徽 2',
    category: '校徽',
    src: './logo/校徽2.png'
  },
  {
    id: 'school-secondary',
    name: '第二校徽',
    category: '校徽',
    src: './logo/第二校徽.webp'
  },
  {
    id: 'dept-with-bg',
    name: '系徽（有底）',
    category: '系徽',
    src: './logo/系徽_有底.png'
  },
  {
    id: 'dept-no-bg',
    name: '系徽（無底）',
    category: '系徽',
    src: './logo/系徽_無底.png'
  }
];
