/**
 * Trash categories, keyed by the `category` code the backend returns.
 * The backend sends ONLY the code (e.g. "pet_bottle"); names, colors and the
 * one-line "how to put it out" come from here, in both languages.
 * Colors are CSS tokens defined in src/styles/tokens.css (--cat-<code>).
 * Add a new code here first, then tell Backend/Data the exact key.
 */
export const categories = {
  burnable: {
    color: 'var(--cat-burnable)',
    name: { en: 'Burnable', ja: '燃やすごみ' },
    how: { en: 'Put out in a clear or semi-clear bag.', ja: '透明・半透明の袋に入れて出してください。' },
  },
  non_burnable: {
    color: 'var(--cat-non_burnable)',
    name: { en: 'Ceramics, glass & metal', ja: '陶器・ガラス・金属ごみ' },
    how: { en: 'Wrap sharp pieces in paper and mark the bag “危険”.', ja: '割れ物は紙に包み、袋に「危険」と書いてください。' },
  },
  plastic: {
    color: 'var(--cat-plastic)',
    name: { en: 'Plastic', ja: 'プラスチック' },
    how: { en: 'Empty and rinse, then put out in a clear bag.', ja: '中身を出してすすぎ、透明の袋に入れて出してください。' },
  },
  pet_bottle: {
    color: 'var(--cat-pet_bottle)',
    name: { en: 'PET bottles', ja: 'ペットボトル' },
    how: { en: 'Remove cap and label, rinse, and crush flat.', ja: 'キャップとラベルを外し、すすいでつぶしてください。' },
  },
  bottles_cans: {
    color: 'var(--cat-bottles_cans)',
    name: { en: 'Bottles & cans', ja: 'びん・缶' },
    how: { en: 'Empty and rinse. Put out at the collection point.', ja: '中身を空にしてすすぎ、集積所に出してください。' },
  },
  paper: {
    color: 'var(--cat-paper)',
    name: { en: 'Paper & cardboard', ja: '古紙' },
    how: { en: 'Flatten and tie with string. Keep dry.', ja: 'たたんでひもで縛ってください。濡らさないでください。' },
  },
  hazardous: {
    color: 'var(--cat-hazardous)',
    name: { en: 'Hazardous', ja: '有害ごみ' },
    how: { en: 'Batteries, bulbs, spray cans: bag separately from other trash.', ja: '電池・電球・スプレー缶は、ほかのごみと分けて出してください。' },
  },
  bulky: {
    color: 'var(--cat-bulky)',
    name: { en: 'Oversized', ja: '粗大ごみ' },
    how: { en: 'Book a pickup with the ward and buy a sticker.', ja: '区に申し込み、処理券を貼って出してください。' },
  },
  conditional: {
    color: 'var(--cat-unknown)',
    name: { en: 'Depends on condition', ja: '状態による分別' },
    how: { en: 'Check the item’s condition before choosing an option.', ja: '状態に応じた分別方法を確認してください。' },
  },
  unknown: {
    color: 'var(--cat-unknown)',
    name: { en: 'Unknown', ja: '不明' },
    how: { en: 'Check your ward’s sorting guide.', ja: '区の分別ガイドを確認してください。' },
  },
};

export function categoryMeta(code) {
  return categories[code] ?? categories.unknown;
}
