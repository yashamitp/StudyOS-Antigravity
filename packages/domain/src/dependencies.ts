export interface DependencyNode {
  id: string;
  dependencyIds: string[];
}

/**
 * Detect whether adding edge `taskId -> newDependencyId` introduces a dependency cycle.
 */
export function wouldCreateCycle(
  nodes: DependencyNode[],
  taskId: string,
  newDependencyId: string
): boolean {
  if (taskId === newDependencyId) return true;
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    adj.set(n.id, [...n.dependencyIds]);
  }
  const existing = adj.get(taskId) ?? [];
  if (!existing.includes(newDependencyId)) {
    adj.set(taskId, [...existing, newDependencyId]);
  }

  // DFS from newDependencyId to see if we can reach taskId
  const visited = new Set<string>();
  const stack = [newDependencyId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of adj.get(cur) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export function getUnresolvedDependencies(
  dependencyIds: string[],
  completedTaskIds: Set<string>
): string[] {
  return dependencyIds.filter((id) => !completedTaskIds.has(id));
}
