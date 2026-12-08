/**
 * 2D bounding-box overlap validation for laid-out diagram nodes.
 */
import { DIAGRAM as C } from '../../constants.js';
import { CompileError } from '../../util/error.js';
import { boxOverlaps } from '../svg-helpers.js';
import type { DiagramModel } from './types.js';

export interface NodeBox {
  id: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** Validate that no two 2D boxes overlap. */
export function checkBoxesOverlap(boxes: NodeBox[], layoutName = 'layout'): void {
  if (boxes.length < 2) return;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    const boxA = {
      minX: a.cx - a.w / 2,
      minY: a.cy - a.h / 2,
      maxX: a.cx + a.w / 2,
      maxY: a.cy + a.h / 2,
    };

    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      const boxB = {
        minX: b.cx - b.w / 2,
        minY: b.cy - b.h / 2,
        maxX: b.cx + b.w / 2,
        maxY: b.cy + b.h / 2,
      };
      if (boxOverlaps(boxA, boxB, C.OVERLAP_TOLERANCE)) {
        throw new CompileError(`Diagram compilation error: nodes "${a.id}" and "${b.id}" overlap in ${layoutName}.`);
      }
    }
  }
}

/** Validate that no two nodes overlap in 2D space. */
export function validateNoNodeOverlap(model: DiagramModel, isLR: boolean): void {
  const boxes: NodeBox[] = [];
  for (const node of model.nodes.values()) {
    const cx = isLR ? model.lrCx?.get(node.id) : model.cx.get(node.id);
    const cy = isLR ? model.lrCy?.get(node.id) : model.cy.get(node.id);
    const w = isLR ? (node.lrW ?? node.w) : node.w;
    if (cx !== undefined && cy !== undefined) {
      boxes.push({ id: node.id, cx, cy, w, h: node.h });
    }
  }
  checkBoxesOverlap(boxes, isLR ? 'LR layout' : 'layout');
}
