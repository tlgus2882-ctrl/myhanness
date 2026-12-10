export const THEME = {
  overlayBg: '#2a2d38', overlayText: '#f2f2f2', accent: '#ffd34d', paper: '#fdf6e3', ink: '#222222',
  btnBg: '#3c4152', meterBg: '#1f2129', warn: '#ffd34d', bad: '#ff9b9b',
  stageText: '#d0d3de', pageBg: '#1b1d24', mainBg: '#30333d', roomBg: '#444a5c', furnBg: '#5a4a3a', furnOffBg: '#3f3a36', furnOffText: '#c9c9c9', nowBg: '#1f5fc9', nowText: '#ffffff', field: '#ffffff', badgeBg: '#ffd34d', badgeText: '#222222',
} as const;
const T = THEME;
/** app.css가 실제로 쓰는 [글자색, 바탕색] 짝 전부 */
export const PAIRS: [string, string][] = [
  [T.overlayText, T.overlayBg], [T.overlayText, T.btnBg], [T.ink, T.accent], [T.badgeText, T.badgeBg],
  [T.overlayText, T.meterBg], [T.warn, T.meterBg], [T.bad, T.meterBg],
  [T.stageText, T.btnBg], [T.nowText, T.nowBg], [T.ink, T.paper], [T.ink, T.field],
  [T.accent, T.overlayBg], [T.overlayText, T.pageBg], [T.overlayText, T.mainBg], [T.overlayText, T.roomBg], [T.overlayText, T.furnBg], [T.furnOffText, T.furnOffBg],
];
