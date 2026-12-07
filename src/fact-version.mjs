// Shared by model entry writes and the workbench's dispute resolution.
export function replacementFields(fact) {
  return {
    value: fact.value, text: fact.text || fact.quote || '', quote: fact.quote || '',
    source: fact.source || null, saidAt: fact.saidAt || 0,
    dates: fact.dates || [], validUntil: fact.validUntil || 0,
    timePhrase: fact.timePhrase || '', timeConfidence: fact.timeConfidence || 0,
    birthday: fact.birthday || null, entities: fact.entities || {},
    task: fact.task === true, due: fact.due || '', dueAt: fact.dueAt || 0,
    duePhrase: fact.duePhrase || '', recurring: fact.recurring === true
  };
}

export function versionOf(fact) {
  return JSON.stringify([fact.id, fact.versions || 1, fact.value, fact.text, fact.saidAt, fact.status]);
}
