import { DIAGRAM as C } from '../../../constants.js';
import { measureText } from '../../text-metrics.js';
import type { Box, Point } from '../../svg-helpers.js';
import { unionBox } from '../../svg-helpers.js';
import { routeBox, type EdgeRoute } from './route-primitives.js';
import type { DiagramModel } from '../types.js';
import type { Orientation, PlacedEdge, PlacedSubgraph, DiagramGeometry, Obstacle } from './types.js';
import { rhombusHalfWidth, edgeNodeCollisions, polylinesCross } from './collisions.js';
import { placeNodes, placeSubgraphs, graphBounds, isObstacleForEdge } from './place.js';
import { buildPortMaps, chooseReturnSide, spreadPort } from './ports.js';
import { routeSelfLoop, routeBackEdge, routeForward, routeAround } from './route.js';
import { placeLabel } from './labels.js';

/**
 * Resolve all geometry for one orientation, validating and repairing as it goes.
 */
export function resolveGeometry(model: DiagramModel, orientation: Orientation): DiagramGeometry {
  const nodes = placeNodes(model, orientation);
  const subgraphNodes = placeSubgraphs(model, orientation);
  const byId = new Map([
    ...nodes.map(p => [p.node.id, p] as const),
    ...subgraphNodes.map(p => [p.node.id, p] as const),
  ]);
  const bounds = graphBounds([...nodes, ...subgraphNodes]);
  const ports = buildPortMaps(model, nodes, orientation);
  const warnings: string[] = [];

  const isLR = orientation === 'LR';
  const subgraphTitleObstacles: Array<{ id: string; sgId: string; box: Box }> = [];
  if (model.subgraphs) {
    for (const sg of model.subgraphs.values()) {
      const sgX = isLR ? (sg.lrX ?? sg.x) : sg.x;
      const sgY = isLR ? (sg.lrY ?? sg.y) : sg.y;
      const sgW = isLR ? (sg.lrW ?? sg.w) : sg.w;
      const headerH = sg.headerH || C.SUBGRAPH_HEADER_H;
      const titleW = measureText(sg.label, C.SUBGRAPH_TITLE_SIZE, { bold: true });
      const titleBox: Box = {
        minX: sgX,
        minY: sgY,
        maxX: Math.min(sgX + sgW, sgX + C.SUBGRAPH_TITLE_PAD + titleW + C.SUBGRAPH_TITLE_PAD),
        maxY: sgY + headerH,
      };
      subgraphTitleObstacles.push({
        id: `${sg.id} (title)`,
        sgId: sg.id,
        box: titleBox,
      });
    }
  }

  const placed: PlacedEdge[] = [];

  for (const edge of model.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;

    const side = chooseReturnSide(from, to, nodes, orientation);

    let route: EdgeRoute;
    if (edge.from === edge.to) {
      route = routeSelfLoop(from, orientation, side);
    } else if (edge.isBackEdge) {
      route = routeBackEdge(from, to, orientation, bounds, side);
      for (const hit of edgeNodeCollisions(route, nodes)) {
        warnings.push(
          `return arc ${edge.from} -> ${edge.to} passes through node "${hit.nodeId}"`
        );
      }
    } else {
      const outIdx = ports.outIndex.get(edge) ?? 0;
      const outTotal = ports.outTotal.get(edge.from) ?? 1;
      const inIdx = ports.inIndex.get(edge) ?? 0;
      const inTotal = ports.inTotal.get(edge.to) ?? 1;

      let start: Point;
      let end: Point;
      const fromW = from.box.maxX - from.box.minX;
      const fromH = from.box.maxY - from.box.minY;
      const toW = to.box.maxX - to.box.minX;
      const toH = to.box.maxY - to.box.minY;
      if (orientation === 'TB') {
        const reversed = to.cy < from.cy;
        const sx = from.node.shape === 'diamond'
          ? from.cx
          : spreadPort(from.cx, outIdx, outTotal, fromW, C.PORT_SPREAD_RATIO);
        const ex = to.node.shape === 'diamond'
          ? to.cx
          : spreadPort(to.cx, inIdx, inTotal, toW, C.PORT_SPREAD_RATIO);
        start = { x: sx, y: reversed ? from.cy - fromH / 2 : from.cy + fromH / 2 };
        end = { x: ex, y: reversed ? to.cy + toH / 2 : to.cy - toH / 2 };
      } else {
        const reversed = to.cx < from.cx;
        const sy = from.node.shape === 'diamond'
          ? from.cy
          : spreadPort(from.cy, outIdx, outTotal, fromH, C.PORT_SPREAD_RATIO);
        const ey = to.node.shape === 'diamond'
          ? to.cy
          : spreadPort(to.cy, inIdx, inTotal, toH, C.PORT_SPREAD_RATIO);
        start = { x: reversed ? from.cx - fromW / 2 : from.cx + fromW / 2, y: sy };
        end = { x: reversed ? to.cx + toW / 2 : to.cx - toW / 2, y: ey };
      }

      route = routeForward(start, end, orientation);

      const others: Obstacle[] = [
        ...nodes.filter(n => isObstacleForEdge(n, edge.from, edge.to, model)),
        ...subgraphNodes.filter(n => isObstacleForEdge(n, edge.from, edge.to, model)),
        ...subgraphTitleObstacles.filter(
          t => t.sgId !== edge.from && t.sgId !== edge.to,
        ),
      ];
      const hits = edgeNodeCollisions(route, others);
      if (hits.length) {
        const obsId = (o: Obstacle) => ('node' in o ? o.node.id : o.id);
        const obstacles = others.filter(n => hits.some(h => h.nodeId === obsId(n)));
        const detour = routeAround(start, end, obstacles, orientation, others, placed);
        if (detour) {
          route = detour;
        } else {
          warnings.push(
            `edge ${edge.from} -> ${edge.to} passes through node "${hits[0].nodeId}" and could not be re-routed`
          );
        }
      }
    }

    const label = edge.label ? placeLabel(route, edge.label, [...nodes, ...subgraphTitleObstacles]) : undefined;
    placed.push({ edge, route, label });
  }

  const crossingPairs: string[] = [];
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j];
      const sharesNode =
        a.edge.from === b.edge.from || a.edge.from === b.edge.to ||
        a.edge.to === b.edge.from || a.edge.to === b.edge.to;
      if (sharesNode) continue;
      if (polylinesCross(a.route.points, b.route.points)) {
        crossingPairs.push(`${a.edge.from}->${a.edge.to} x ${b.edge.from}->${b.edge.to}`);
      }
    }
  }
  if (crossingPairs.length) {
    warnings.push(`${crossingPairs.length} edge crossing pair(s): ${crossingPairs.join(', ')}`);
  }

  for (const p of nodes) {
    const metrics = p.node.metrics;
    if (!metrics || p.node.shape !== 'diamond') continue;
    for (const line of metrics.lines) {
      const half = line.width / 2;
      const avail = rhombusHalfWidth(p.node.w, p.node.h, line.dy);
      if (half > avail + 0.5) {
        warnings.push(
          `node "${p.node.id}" text "${line.text.slice(0, 24)}" is wider than the diamond at that line`
        );
      }
    }
  }

  const placedSubgraphs: PlacedSubgraph[] = subgraphNodes
    .map(p => {
      const sg = model.subgraphs.get(p.node.id);
      return sg ? { subgraph: sg, box: p.box } : null;
    })
    .filter((s): s is PlacedSubgraph => s !== null);

  let ink: Box | undefined;
  for (const p of nodes) ink = unionBox(ink, p.box);
  for (const s of placedSubgraphs) ink = unionBox(ink, s.box);
  for (const e of placed) {
    ink = unionBox(ink, routeBox(e.route));
    if (e.label) ink = unionBox(ink, e.label.box);
  }

  return {
    orientation,
    nodes,
    edges: placed,
    subgraphs: placedSubgraphs,
    ink: ink ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    warnings,
  };
}
