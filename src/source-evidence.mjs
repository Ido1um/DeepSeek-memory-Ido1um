const UNCERTAIN = /没决定|未决定|不确定|不一定|也许|可能|或许|大概|好像|我猜|假设|如果|要是|万一|听说|据说|据传|据他|据她|[？?]|(?:他说|她说|朋友说|同学说)/;
const NEGATIVE = /尚未|还没|从未|没有|不是|不再|并未|未曾|取消|撤销|不(?:喜欢|想|准备|打算|要|买|去|用|吃|做)/;
const OTHER_SUBJECT = /(?:^|[。！？；\n])\s*(?:他们|她们|他|她|别人|我妈|我爸|我朋友|我同学|朋友|同学|同事|室友|我家人)(?=[\p{L}\p{N}])/u;
const tidy = (text) => String(text || '').normalize('NFKC').trim();
const compact = (text) => tidy(text).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');

// Only use an individual real utterance. Identical fragments across turns
// require the model to choose the turn explicitly.
export function bindEvidence(rows, quote, turn = 0) {
  const fragment = String(quote || '').trim();
  if (compact(fragment).length < 2) return null;
  const matches = rows.filter((row) => row.at > 0
    && (!turn || Number(turn) === row.turn) && String(row.text || '').includes(fragment));
  if (matches.length !== 1) return null;
  const { text, at, turn: sourceTurn, sessionId, messageId, speaker, channel } = matches[0];
  return { at, turn: sourceTurn, sessionId, messageId, speaker, channel,
    offset: text.indexOf(fragment), length: fragment.length, quote: fragment };
}

// Automatic writes require text that is demonstrably present. Ambiguous
// paraphrases keep their evidence for review.
export function supportsValue(value, quote, message = quote) {
  const v = compact(value);
  const q = compact(quote);
  if (v.length < 2 || !q.includes(v) || UNCERTAIN.test(message) || OTHER_SUBJECT.test(message)) return false;
  if (NEGATIVE.test(message) && !NEGATIVE.test(value)) return false;
  return true;
}
