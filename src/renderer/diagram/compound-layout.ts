import { DIAGRAM as C } from '../../constants.js';
import { measureText } from '../text-metrics.js';
import type { DiagramModel, DiagramNode, DiagramSubgraph } from './types.js';
import { assignRanks, assignDagRanks, orderByBarycenter } from './dag.js';
import { computeLrGap } from './layout.js';

interface LayoutItem {
  id: string;
  w: number;
  h: number;
  isSubgraph: boolean;
}

interface LocalPos {
  x: number;
  y: number;
  top: number;
}

interface ContainmentIndex {
  subgraphsByParent: Map<string | undefined, DiagramSubgraph[]>;
  nodesByParent: Map<string | undefined, DiagramNode[]>;
}

function buildContainmentIndex(model: DiagramModel): ContainmentIndex {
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

function getAncestorInContainer(model: DiagramModel, itemId: string, containerId?: string): string | null {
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

function equalizeCompoundTbWidths(
  model: DiagramModel,
  items: LayoutItem[],
  itemMap: Map<string, LayoutItem>,
  itemRanks: string[][],
): void {
  const isLinear = itemRanks.every(r => r.length === 1);
  const nonDiamonds = items.filter(it => model.nodes.get(it.id)?.shape !== 'diamond');
  if (isLinear && nonDiamonds.length > 0) {
    const maxW = Math.max(...nonDiamonds.map(it => it.w), C.MIN_W);
    for (const it of nonDiamonds) {
      it.w = maxW;
      const node = model.nodes.get(it.id);
      if (node) node.w = maxW;
    }
    return;
  }
  if (!isLinear) {
    for (const rid of itemRanks) {
      const rowNodes = rid
        .map(id => model.nodes.get(id))
        .filter((n): n is DiagramNode => Boolean(n && n.shape !== 'diamond'));
      if (rowNodes.length > 0) {
        const rowMaxW = Math.max(...rowNodes.map(n => n.w));
        for (const n of rowNodes) {
          n.w = rowMaxW;
          const it = itemMap.get(n.id);
          if (it) it.w = rowMaxW;
        }
      }
    }
  }
}

function layoutRankGrid(
  itemRanks: string[][],
  itemMap: Map<string, LayoutItem>,
  isLR: boolean,
  hGap: number,
  vGap: number,
  itemLocalPos: Map<string, LocalPos>,
): { totalW: number; totalH: number } {
  const orderedRanks = itemRanks;
  const primaryGap = isLR ? hGap : vGap;
  const crossGap = isLR ? vGap : hGap;

  let maxCross = 0;
  const rankPrimarySizes: number[] = [];
  const rankCrossSizes: number[] = [];

  for (const rankIds of orderedRanks) {
    let pMax = 0;
    let cSum = 0;
    for (const id of rankIds) {
      const it = itemMap.get(id);
      if (!it) continue;
      pMax = Math.max(pMax, isLR ? it.w : it.h);
      cSum += (isLR ? it.h : it.w) + crossGap;
    }
    if (rankIds.length > 0) cSum -= crossGap;
    rankPrimarySizes.push(pMax);
    rankCrossSizes.push(cSum);
    maxCross = Math.max(maxCross, cSum);
  }

  let curPrimary = 0;
  for (let r = 0; r < orderedRanks.length; r++) {
    const rankIds = orderedRanks[r];
    const pSize = rankPrimarySizes[r];
    const cSize = rankCrossSizes[r];
    let curCross = (maxCross - cSize) / 2;

    for (const id of rankIds) {
      const it = itemMap.get(id);
      if (!it) continue;
      if (isLR) {
        const localX = curPrimary + it.w / 2;
        const localTop = curCross;
        const localY = curCross + it.h / 2;
        itemLocalPos.set(it.id, { x: localX, y: localY, top: localTop });
        curCross += it.h + crossGap;
      } else {
        const localX = curCross + it.w / 2;
        const localTop = curPrimary;
        const localY = curPrimary + it.h / 2;
        itemLocalPos.set(it.id, { x: localX, y: localY, top: localTop });
        curCross += it.w + crossGap;
      }
    }
    curPrimary += pSize + primaryGap;
  }

  const totalPrimary = curPrimary - (orderedRanks.length > 0 ? primaryGap : 0);
  return isLR
    ? { totalW: totalPrimary, totalH: maxCross }
    : { totalW: maxCross, totalH: totalPrimary };
}

export function diagramCompoundLayout(model: DiagramModel): void {
  const index = buildContainmentIndex(model);
  const lrGap = computeLrGap(model);

  const runCompoundPass = (isLR: boolean): void => {
    const itemLocalPos = new Map<string, LocalPos>();

    const layoutContainer = (containerId?: string): void => {
      const childSubgraphs = index.subgraphsByParent.get(containerId) ?? [];
      for (const csg of childSubgraphs) {
        layoutContainer(csg.id);
      }

      const directNodes = index.nodesByParent.get(containerId) ?? [];
      const items: LayoutItem[] = [
        ...directNodes.map(n => ({ id: n.id, w: isLR ? (n.lrW ?? n.w) : n.w, h: n.h, isSubgraph: false })),
        ...childSubgraphs.map(sg => ({
          id: sg.id,
          w: isLR ? (sg.lrW ?? sg.w) : sg.w,
          h: isLR ? (sg.lrH ?? sg.h) : sg.h,
          isSubgraph: true,
        })),
      ];

      if (items.length === 0) {
        if (containerId) {
          const sg = model.subgraphs.get(containerId);
          if (sg) {
            if (isLR) {
              sg.lrW = C.SUBGRAPH_MIN_W;
              sg.lrH = C.SUBGRAPH_MIN_H;
            } else {
              sg.w = C.SUBGRAPH_MIN_W;
              sg.h = C.SUBGRAPH_MIN_H;
            }
          }
        }
        return;
      }

      const itemIds = new Set(items.map(it => it.id));
      const inducedEdges: Array<{ from: string; to: string }> = [];
      const edgeSet = new Set<string>();

      for (const e of model.edges) {
        const ancFrom = getAncestorInContainer(model, e.from, containerId);
        const ancTo = getAncestorInContainer(model, e.to, containerId);
        if (ancFrom && ancTo && ancFrom !== ancTo && itemIds.has(ancFrom) && itemIds.has(ancTo)) {
          const key = `${ancFrom}->${ancTo}`;
          if (!edgeSet.has(key)) {
            edgeSet.add(key);
            inducedEdges.push({ from: ancFrom, to: ancTo });
          }
        }
      }

      const rankMap = assignDagRanks(items.map(it => it.id), inducedEdges);
      const itemRanks: string[][] = [];
      for (const it of items) {
        const r = rankMap.get(it.id) ?? 0;
        (itemRanks[r] ||= []).push(it.id);
      }

      orderByBarycenter(itemRanks, inducedEdges);

      const itemMap = new Map(items.map(it => [it.id, it]));
      if (items.every(it => !it.isSubgraph) && !isLR) {
        equalizeCompoundTbWidths(model, items, itemMap, itemRanks);
      }

      const orientedRanks =
        (!isLR && model.direction === 'BT') || (isLR && model.direction === 'RL')
          ? [...itemRanks].reverse()
          : itemRanks;

      const isTopLevel = containerId === undefined;
      const vGap = isTopLevel ? (isLR ? C.V_GAP / 2 : C.V_GAP) : C.V_GAP;
      const hGap = isTopLevel ? (isLR ? lrGap : C.SUBGRAPH_HEADER_H) : C.H_GAP;

      const { totalW, totalH } = layoutRankGrid(orientedRanks, itemMap, isLR, hGap, vGap, itemLocalPos);

      if (containerId) {
        const sg = model.subgraphs.get(containerId);
        if (sg) {
          sg.headerH = C.SUBGRAPH_HEADER_H;
          const titleW = measureText(sg.label, C.SUBGRAPH_TITLE_SIZE, { bold: true }) + C.SUBGRAPH_TITLE_PAD * 2 + 4;
          const boxW = Math.max(totalW + C.SUBGRAPH_PAD * 2, titleW + C.SUBGRAPH_PAD * 2);
          const boxH = Math.max(totalH + sg.headerH + C.SUBGRAPH_PAD * 2, sg.headerH + C.SUBGRAPH_ROOT_PAD);
          if (isLR) {
            sg.lrW = boxW;
            sg.lrH = boxH;
          } else {
            sg.w = boxW;
            sg.h = boxH;
          }

          const xShift = (boxW - totalW) / 2;
          const yShift = sg.headerH + C.SUBGRAPH_PAD;
          for (const it of items) {
            const pos = itemLocalPos.get(it.id);
            if (pos) {
              itemLocalPos.set(it.id, {
                x: pos.x + xShift,
                y: pos.y + yShift,
                top: pos.top + yShift,
              });
            }
          }
        }
      } else {
        const rootW = totalW + C.SUBGRAPH_ROOT_PAD * 2;
        const rootH = totalH + C.SUBGRAPH_ROOT_PAD * 2;
        if (isLR) {
          model.lrMaxX = rootW;
          model.lrMaxY = rootH;
        } else {
          model.maxX = rootW;
          model.maxY = rootH;
        }
        for (const it of items) {
          const pos = itemLocalPos.get(it.id);
          if (pos) {
            itemLocalPos.set(it.id, {
              x: pos.x + C.SUBGRAPH_ROOT_PAD,
              y: pos.y + C.SUBGRAPH_ROOT_PAD,
              top: pos.top + C.SUBGRAPH_ROOT_PAD,
            });
          }
        }
      }
    };

    const propagate = (currContainerId?: string, originX = 0, originY = 0): void => {
      const directChildren = index.nodesByParent.get(currContainerId) ?? [];
      for (const n of directChildren) {
        const pos = itemLocalPos.get(n.id);
        if (pos) {
          const targetX = currContainerId === undefined ? pos.x : originX + pos.x;
          const targetY = currContainerId === undefined ? pos.y : originY + pos.y;
          if (isLR) {
            model.lrCx?.set(n.id, targetX);
            model.lrCy?.set(n.id, targetY);
          } else {
            model.cx.set(n.id, targetX);
            model.cy.set(n.id, targetY);
          }
        }
      }

      const directSubs = index.subgraphsByParent.get(currContainerId) ?? [];
      for (const sg of directSubs) {
        const pos = itemLocalPos.get(sg.id);
        if (pos) {
          const curW = isLR ? (sg.lrW ?? sg.w) : sg.w;
          const targetX = currContainerId === undefined ? pos.x - curW / 2 : originX + (pos.x - curW / 2);
          const targetY = currContainerId === undefined ? pos.top : originY + pos.top;
          if (isLR) {
            sg.lrX = targetX;
            sg.lrY = targetY;
          } else {
            sg.x = targetX;
            sg.y = targetY;
          }
          propagate(sg.id, targetX, targetY);
        }
      }
    };

    layoutContainer(undefined);
    propagate(undefined, 0, 0);
  };

  model.horizontal = model.direction === 'LR' || model.direction === 'RL';
  model.lrCx = new Map();
  model.lrCy = new Map();
  model.lrGap = lrGap;

  runCompoundPass(false);
  runCompoundPass(true);

  const rank = assignRanks(model);
  const ranks: string[][] = [];
  for (const [id] of model.nodes) {
    const r = rank.get(id) ?? 0;
    (ranks[r] ||= []).push(id);
  }
  model.rank = rank;
  model.ranks = ranks;
}
