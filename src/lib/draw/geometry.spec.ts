import { describe, expect, it } from 'vitest';
import {
	MAX_SCALE,
	MIN_SCALE,
	clampScale,
	computeEllipseFromDrag,
	computeRectFromDrag,
	computeZoomAroundPoint,
	constrainLineEndpoint,
	fitCanvasToViewport,
	getTouchCenter,
	getTouchDistance,
	screenToCanvas
} from './geometry';

describe('draw/geometry', () => {
	it('clamps scale within MIN_SCALE and MAX_SCALE', () => {
		expect(clampScale(0.05)).toBe(MIN_SCALE);
		expect(clampScale(1.5)).toBe(1.5);
		expect(clampScale(20)).toBe(MAX_SCALE);
	});

	it('converts screen coordinates to logical canvas coordinates', () => {
		const canvasPt = screenToCanvas({ x: 300, y: 200 }, { x: 100, y: 50 }, 2);
		expect(canvasPt).toEqual({ x: 100, y: 75 });
	});

	it('keeps the canvas point under the cursor anchored when zooming', () => {
		const pointer = { x: 400, y: 300 };
		const oldPos = { x: 80, y: 60 };
		const oldScale = 1.2;

		const before = screenToCanvas(pointer, oldPos, oldScale);
		const result = computeZoomAroundPoint(pointer, oldPos, oldScale, 2.4);
		const after = screenToCanvas(pointer, result.position, result.scale);

		expect(result.scale).toBeCloseTo(2.4, 5);
		expect(after.x).toBeCloseTo(before.x, 5);
		expect(after.y).toBeCloseTo(before.y, 5);
	});

	it('fits and centers canvas inside viewport with padding', () => {
		const smallViewport = fitCanvasToViewport(500, 400, 960, 720, 40);
		expect(smallViewport.scale).toBeCloseTo(420 / 960, 2);
		expect(smallViewport.position.x).toBeGreaterThanOrEqual(38);
		expect(smallViewport.position.y).toBeGreaterThanOrEqual(38);

		const largeViewport = fitCanvasToViewport(1600, 1000, 960, 720, 48);
		expect(largeViewport.scale).toBe(1);
		expect(largeViewport.position).toEqual({ x: 320, y: 140 });

		const asymmetric = fitCanvasToViewport(1280, 656, 960, 720, {
			top: 74,
			right: 36,
			bottom: 96,
			left: 36
		});
		expect(asymmetric.position.y).toBeGreaterThanOrEqual(74);
		expect(asymmetric.position.y + 720 * asymmetric.scale).toBeLessThanOrEqual(656 - 96 + 1);
	});

	it('snaps line endpoint to 45-degree increments when shiftKey is pressed', () => {
		const free = constrainLineEndpoint({ x: 0, y: 0 }, { x: 100, y: 12 }, false);
		expect(free).toEqual({ x: 100, y: 12 });

		const horizontal = constrainLineEndpoint({ x: 0, y: 0 }, { x: 100, y: 12 }, true);
		expect(horizontal.y).toBeCloseTo(0, 5);
		expect(horizontal.x).toBeCloseTo(Math.hypot(100, 12), 5);

		const diagonal = constrainLineEndpoint({ x: 10, y: 10 }, { x: 110, y: 95 }, true);
		expect(diagonal.x - 10).toBeCloseTo(diagonal.y - 10, 5);
	});

	it('computes normalized rectangles and shift-constrained squares for any drag direction', () => {
		const rect = computeRectFromDrag({ x: 100, y: 100 }, { x: 40, y: 150 }, false);
		expect(rect).toEqual({ x: 40, y: 100, width: 60, height: 50 });

		const square = computeRectFromDrag({ x: 100, y: 100 }, { x: 40, y: 120 }, true);
		expect(square).toEqual({ x: 40, y: 100, width: 60, height: 60 });
	});

	it('computes ellipse geometry and shift-constrained circles', () => {
		const ellipse = computeEllipseFromDrag({ x: 10, y: 20 }, { x: 110, y: 80 }, false);
		expect(ellipse).toEqual({ x: 60, y: 50, radiusX: 50, radiusY: 30 });

		const circle = computeEllipseFromDrag({ x: 10, y: 20 }, { x: 110, y: 80 }, true);
		expect(circle.radiusX).toBe(50);
		expect(circle.radiusY).toBe(50);
	});

	it('computes touch distance and center accurately', () => {
		expect(getTouchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
		expect(getTouchCenter({ x: 10, y: 20 }, { x: 30, y: 60 })).toEqual({ x: 20, y: 40 });
	});
});
