import type { Point } from './types';

export const MIN_SCALE = 0.25;
export const MAX_SCALE = 5;

export function clampScale(scale: number): number {
	return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function screenToCanvas(pointer: Point, stagePos: Point, scale: number): Point {
	return {
		x: (pointer.x - stagePos.x) / scale,
		y: (pointer.y - stagePos.y) / scale
	};
}

export function computeZoomAroundPoint(
	pointer: Point,
	stagePos: Point,
	oldScale: number,
	targetScale: number
): { scale: number; position: Point } {
	const clampedScale = clampScale(targetScale);
	const mousePointTo = screenToCanvas(pointer, stagePos, oldScale);

	return {
		scale: clampedScale,
		position: {
			x: pointer.x - mousePointTo.x * clampedScale,
			y: pointer.y - mousePointTo.y * clampedScale
		}
	};
}

export interface ViewportPadding {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

export function fitCanvasToViewport(
	viewportWidth: number,
	viewportHeight: number,
	canvasWidth: number,
	canvasHeight: number,
	padding: number | ViewportPadding = 48
): { scale: number; position: Point } {
	const pad: ViewportPadding =
		typeof padding === 'number'
			? { top: padding, right: padding, bottom: padding, left: padding }
			: padding;

	const availWidth = Math.max(120, viewportWidth - pad.left - pad.right);
	const availHeight = Math.max(120, viewportHeight - pad.top - pad.bottom);
	const rawScale = Math.min(availWidth / canvasWidth, availHeight / canvasHeight, 1);
	const scale = clampScale(Number(rawScale.toFixed(3)));

	return {
		scale,
		position: {
			x: Math.round(pad.left + (availWidth - canvasWidth * scale) / 2),
			y: Math.round(pad.top + (availHeight - canvasHeight * scale) / 2)
		}
	};
}

export function constrainLineEndpoint(start: Point, end: Point, shiftKey: boolean): Point {
	if (!shiftKey) return end;

	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const length = Math.hypot(dx, dy);
	if (length === 0) return end;

	// Snap angle to 45-degree increments
	const angle = Math.atan2(dy, dx);
	const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);

	return {
		x: start.x + Math.cos(snappedAngle) * length,
		y: start.y + Math.sin(snappedAngle) * length
	};
}

export function computeRectFromDrag(
	start: Point,
	end: Point,
	shiftKey: boolean
): { x: number; y: number; width: number; height: number } {
	let dx = end.x - start.x;
	let dy = end.y - start.y;

	if (shiftKey) {
		const side = Math.max(Math.abs(dx), Math.abs(dy));
		dx = Math.sign(dx || 1) * side;
		dy = Math.sign(dy || 1) * side;
	}

	return {
		x: dx < 0 ? start.x + dx : start.x,
		y: dy < 0 ? start.y + dy : start.y,
		width: Math.abs(dx),
		height: Math.abs(dy)
	};
}

export function computeEllipseFromDrag(
	start: Point,
	end: Point,
	shiftKey: boolean
): { x: number; y: number; radiusX: number; radiusY: number } {
	const rect = computeRectFromDrag(start, end, shiftKey);
	return {
		x: rect.x + rect.width / 2,
		y: rect.y + rect.height / 2,
		radiusX: rect.width / 2,
		radiusY: rect.height / 2
	};
}

export function getTouchDistance(p1: Point, p2: Point): number {
	return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

export function getTouchCenter(p1: Point, p2: Point): Point {
	return {
		x: (p1.x + p2.x) / 2,
		y: (p1.y + p2.y) / 2
	};
}
