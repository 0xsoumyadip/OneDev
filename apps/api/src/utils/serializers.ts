export function serializePullRequest<T extends { prId: bigint }>(
  pullRequest: T,
) {
  const { prId, ...rest } = pullRequest;
  return { ...rest, prId: prId.toString() };
}
