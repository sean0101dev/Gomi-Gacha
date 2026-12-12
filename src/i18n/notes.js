/**
 * Reusable sorting footnotes, keyed by the `noteKeys` the backend returns.
 * The backend may ALSO send ward-specific free text as `notes: [{ en, ja }]`.
 */
export const notes = {
  pet_cap_label: {
    en: 'The cap and label are plastic, not PET. Take them off and put them out with Plastic.',
    ja: 'キャップとラベルはペットボトルではなくプラスチックです。外してプラスチックの日に出してください。',
  },
  rinse: {
    en: 'Empty it and give it a quick rinse first.',
    ja: '中身を空にして、軽くすすいでから出してください。',
  },
  crush: {
    en: 'Crush it flat to save space.',
    ja: 'つぶしてかさを減らしてください。',
  },
  spray_can: {
    en: 'Spray and gas cans are collected separately. Use them up completely first.',
    ja: 'スプレー缶・ガス缶は別に収集します。使い切ってから出してください。',
  },
  dirty_plastic: {
    en: 'If food won’t wash off, put it out as Burnable instead.',
    ja: '汚れが落ちない場合は、燃やすごみに出してください。',
  },
  greasy_paper: {
    en: 'Paper with grease or food stains can’t be recycled. Put it out as Burnable.',
    ja: '油や食べ物で汚れた紙はリサイクルできません。燃やすごみに出してください。',
  },
  cardboard_flatten: {
    en: 'Flatten clean cardboard and tie it with string.',
    ja: 'きれいな段ボールはたたんで、ひもで縛ってください。',
  },
};
