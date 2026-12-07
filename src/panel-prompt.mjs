// The bridge puts a wrapper before the owner's panel message. 2.3.4 tightened it
// into a full wake envelope with several instruction lines (回应方式 / 禁 QQ
// 工具 / 等待说明), so the wrapper no longer fits on three fixed lines: match
// from the 【来自桌面面板 · 不发 QQ】 marker through 【面板消息】, keep only what
// the owner typed, and stop at the media appendix or the snapshot block.
//
// Rows written before 2.3.4-rc.4 have no marker; only treat a bare 【面板消息】
// line as a wrapper when the text also carries wake-envelope markers
// (【会话令牌】/【当前唤醒】), so an ordinary message that merely mentions the
// marker stays intact.
const PANEL_WRAPPER = /【来自桌面面板 · 不发 QQ】[\s\S]*?【面板消息】(?:\r?\n|$)/;
const PANEL_BARE = /(?:^|\r?\n)[ \t]*【面板消息】(?:\r?\n|$)/;
const PANEL_ENVELOPE_HINT = /【会话令牌】|【当前唤醒】/;
const PANEL_TAIL = /\r?\n【(?:附带图片|本次消息快照)】/;

export function panelPromptText(prompt) {
  const raw = String(prompt || '');
  const wrapped = PANEL_WRAPPER.exec(raw) || (PANEL_ENVELOPE_HINT.test(raw) ? PANEL_BARE.exec(raw) : null);
  if (!wrapped) return null;
  return raw.slice(wrapped.index + wrapped[0].length).split(PANEL_TAIL)[0].trim();
}
