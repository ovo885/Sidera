export type SnapshotTopic = { id: string; title: string; count: number };
type TopicFlow = { before: string; after: string; shared: number };
export type SnapshotTopics = {
  before: SnapshotTopic[]; after: SnapshotTopic[];
  links: { before: string; after: string; relation: string; overlap: number }[];
  flows?: TopicFlow[];
};
export type Successor = SnapshotTopic & { overlap?: number; shared?: number };

export function topicSuccessors(pair: SnapshotTopics, from: string) {
  const links = new Map(pair.links.filter(item => item.before === from).map(item => [item.after, item.overlap]));
  const flows = new Map(pair.flows?.filter(item => item.before === from).map(item => [item.after, item.shared]));
  const choices = pair.after.filter(topic => !links.size || links.has(topic.id) || flows.has(topic.id))
    .map(topic => ({ ...topic, overlap: links.get(topic.id), shared: flows.get(topic.id) }))
    .sort((a, b) => (b.shared ?? 0) - (a.shared ?? 0) || (b.overlap ?? 0) - (a.overlap ?? 0));
  // A member in common is a lead to inspect. Only a unique recorded successor can advance automatically.
  const automatic = choices.length === 1 && links.has(choices[0].id) ? choices[0] : undefined;
  return { choices: choices.length ? choices : pair.after, automatic };
}

export function topicFlows(pair: SnapshotTopics) {
  const before = new Map(pair.before.map(topic => [topic.id, topic]));
  const after = new Map(pair.after.map(topic => [topic.id, topic]));
  const outgoing = new Map<string, TopicFlow[]>(), incoming = new Map<string, TopicFlow[]>();
  for (const flow of pair.flows ?? []) {
    if (!before.has(flow.before) || !after.has(flow.after) || flow.shared <= 0) continue;
    const out = outgoing.get(flow.before) ?? [], into = incoming.get(flow.after) ?? [];
    out.push(flow); into.push(flow);
    outgoing.set(flow.before, out); incoming.set(flow.after, into);
  }
  return {
    before, after, outgoing, incoming,
    splits: pair.before.filter(topic => (outgoing.get(topic.id)?.length ?? 0) > 1),
    merges: pair.after.filter(topic => (incoming.get(topic.id)?.length ?? 0) > 1),
    newGroups: pair.after.filter(topic => topic.count > 0 && !incoming.has(topic.id)),
    absentGroups: pair.before.filter(topic => topic.count > 0 && !outgoing.has(topic.id)),
  };
}
