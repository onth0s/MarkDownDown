/**
 * Subgraph containment indexing and ancestor lookup for compound diagram layout.
 */
import type { DiagramModel, DiagramNode, DiagramSubgraph } from './types.js';

export interface ContainmentIndex {
  subgraphsByParent: Map<string | undefined, DiagramSubgraph[]>;
  nodesByParent: Map<string | undefined, DiagramNode[]>;
}

/** Index subgraphs and nodes by their direct parent subgraph ID. */
export function buildContainmentIndex(model: DiagramModel): ContainmentIndex {
  const subgraphsByParent = new Map<string | undefined, DiagramSubgraph[]>();
  for (const sg of model.subgraphs.values()) {
    const list = subgraphsByParent.get(sg.parentId);
    if (list) list.push(sg);
    else subgraphsByParent.set(sg.parentId, [sg]);
  }

  const nodesByParent = new Map<string | undefined, DiagramNode[]>();
  for (const n of model.nodes.values()) {
    const parentId = model.nodeToSubgraph.get(n.id);
    const list = nodesByParent.get(parentId);
    if (list) list.push(n);
    else nodesByParent.set(parentId, [n]);
  }

  return { subgraphsByParent, nodesByParent };
}

/** Resolve the direct child ID of `containerId` that owns `itemId` (if any). */
export function getAncestorInContainer(model: DiagramModel, itemId: string, containerId?: string): string | null {
  if (model.subgraphs.has(itemId)) {
    let curr = model.subgraphs.get(itemId);
    if (curr?.parentId === containerId) return itemId;
    while (curr) {
      if (curr.parentId === containerId) return curr.id;
      curr = curr.parentId ? model.subgraphs.get(curr.parentId) : undefined;
    }
    return null;
  }
  let currSgId = model.nodeToSubgraph.get(itemId);
  if (currSgId === containerId) return itemId;
  if (!currSgId) return containerId === undefined ? itemId : null;
  while (currSgId) {
    const sg = model.subgraphs.get(currSgId);
    if (!sg) break;
    if (sg.parentId === containerId) return sg.id;
    currSgId = sg.parentId;
  }
  return null;
}
