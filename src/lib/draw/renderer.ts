import Konva from 'konva';
import {
	BACKGROUND_OPTIONS,
	type CanvasBackground,
	type DrawElement,
	type StrokeDash
} from './types';

export function getBackgroundFill(bg: CanvasBackground): string | null {
	const found = BACKGROUND_OPTIONS.find((opt) => opt.id === bg);
	return found ? found.fill : '#ffffff';
}

export function getDashArray(dash: StrokeDash | undefined, strokeWidth: number): number[] | undefined {
	if (!dash || dash === 'solid') return undefined;
	const unit = Math.max(3, strokeWidth);
	if (dash === 'dashed') return [unit * 2.6, unit * 1.8];
	if (dash === 'dotted') return [1, unit * 1.9];
	return undefined;
}

export function createKonvaNode(element: DrawElement): Konva.Shape {
	switch (element.type) {
		case 'freehand':
			return new Konva.Line({
				id: element.id,
				points: element.points,
				stroke: element.color,
				strokeWidth: element.width,
				dash: element.tool === 'pen' ? getDashArray(element.dash, element.width) : undefined,
				opacity: element.tool === 'eraser' ? 1 : element.opacity,
				lineCap: 'round',
				lineJoin: 'round',
				tension: element.tool === 'highlighter' ? 0.35 : 0.45,
				globalCompositeOperation: element.tool === 'eraser' ? 'destination-out' : 'source-over',
				listening: false,
				perfectDrawEnabled: false
			});

		case 'line':
			return new Konva.Line({
				id: element.id,
				points: element.points,
				stroke: element.color,
				strokeWidth: element.width,
				dash: getDashArray(element.dash, element.width),
				opacity: element.opacity,
				lineCap: 'round',
				lineJoin: 'round',
				listening: false,
				perfectDrawEnabled: false
			});

		case 'arrow':
			return new Konva.Arrow({
				id: element.id,
				points: element.points,
				stroke: element.color,
				fill: element.color,
				strokeWidth: element.width,
				pointerLength: Math.max(10, element.width * 3.2),
				pointerWidth: Math.max(9, element.width * 2.8),
				dash: getDashArray(element.dash, element.width),
				opacity: element.opacity,
				lineCap: 'round',
				lineJoin: 'round',
				listening: false,
				perfectDrawEnabled: false
			});

		case 'rect':
			return new Konva.Rect({
				id: element.id,
				x: element.x,
				y: element.y,
				width: element.width,
				height: element.height,
				stroke: element.color,
				strokeWidth: element.strokeWidth,
				dash: getDashArray(element.dash, element.strokeWidth),
				cornerRadius: element.cornerRadius ?? 0,
				fill: element.fill ?? undefined,
				opacity: element.opacity,
				lineJoin: 'round',
				listening: false,
				perfectDrawEnabled: false
			});

		case 'ellipse':
			return new Konva.Ellipse({
				id: element.id,
				x: element.x,
				y: element.y,
				radiusX: Math.max(0.5, element.radiusX),
				radiusY: Math.max(0.5, element.radiusY),
				stroke: element.color,
				strokeWidth: element.strokeWidth,
				dash: getDashArray(element.dash, element.strokeWidth),
				fill: element.fill ?? undefined,
				opacity: element.opacity,
				listening: false,
				perfectDrawEnabled: false
			});
	}
}

function createCheckerPatternCanvas(): HTMLCanvasElement {
	const size = 24;
	const tile = document.createElement('canvas');
	tile.width = size;
	tile.height = size;
	const ctx = tile.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, size, size);
		ctx.fillStyle = '#e2e8f0';
		ctx.fillRect(0, 0, size / 2, size / 2);
		ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
	}
	return tile;
}

export function renderBackgroundLayer(
	bgLayer: Konva.Layer,
	width: number,
	height: number,
	background: CanvasBackground
): void {
	bgLayer.destroyChildren();

	const fill = getBackgroundFill(background);

	const artboard = new Konva.Rect({
		x: 0,
		y: 0,
		width,
		height,
		fill: fill ?? undefined,
		stroke: background === 'dark' ? '#334155' : '#cbd5e1',
		strokeWidth: 1,
		shadowColor: 'rgba(15, 23, 42, 0.14)',
		shadowBlur: 28,
		shadowOffset: { x: 0, y: 12 },
		listening: false
	});

	if (fill === null) {
		artboard.fillPatternImage(createCheckerPatternCanvas() as unknown as HTMLImageElement);
		artboard.fillPatternRepeat('repeat');
	}

	bgLayer.add(artboard);
	bgLayer.batchDraw();
}

export function renderGridLayer(
	gridLayer: Konva.Layer,
	width: number,
	height: number,
	background: CanvasBackground,
	showGrid: boolean,
	spacing = 32
): void {
	gridLayer.destroyChildren();
	if (!showGrid) {
		gridLayer.batchDraw();
		return;
	}

	const gridColor = background === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.14)';

	const gridShape = new Konva.Shape({
		x: 0,
		y: 0,
		listening: false,
		sceneFunc(ctx) {
			ctx.beginPath();
			for (let x = spacing; x < width; x += spacing) {
				ctx.moveTo(x, 0);
				ctx.lineTo(x, height);
			}
			for (let y = spacing; y < height; y += spacing) {
				ctx.moveTo(0, y);
				ctx.lineTo(width, y);
			}
			ctx.strokeStyle = gridColor;
			ctx.lineWidth = 1;
			ctx.stroke();
		}
	});

	gridLayer.add(gridShape);
	gridLayer.batchDraw();
}

export function syncDrawingLayer(
	drawingLayer: Konva.Layer,
	elements: DrawElement[],
	width: number,
	height: number
): void {
	drawingLayer.destroyChildren();
	drawingLayer.clip({ x: 0, y: 0, width, height });

	for (const element of elements) {
		drawingLayer.add(createKonvaNode(element));
	}

	drawingLayer.batchDraw();
}

export function rgbToHex(r: number, g: number, b: number): string {
	const toHex = (n: number) =>
		Math.max(0, Math.min(255, Math.round(n)))
			.toString(16)
			.padStart(2, '0');
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function sampleColorAtPointer(
	bgLayer: Konva.Layer,
	drawingLayer: Konva.Layer,
	pointer: { x: number; y: number },
	background: CanvasBackground
): string | null {
	const scratch = document.createElement('canvas');
	scratch.width = 1;
	scratch.height = 1;
	const ctx = scratch.getContext('2d');
	if (!ctx) return null;

	const bgFill = getBackgroundFill(background) ?? '#ffffff';
	ctx.fillStyle = bgFill;
	ctx.fillRect(0, 0, 1, 1);

	for (const layer of [bgLayer, drawingLayer]) {
		const nativeCanvas = layer.getNativeCanvasElement();
		const ratio = layer.getCanvas().getPixelRatio();
		const sx = Math.floor(pointer.x * ratio);
		const sy = Math.floor(pointer.y * ratio);
		if (sx >= 0 && sy >= 0 && sx < nativeCanvas.width && sy < nativeCanvas.height) {
			ctx.drawImage(nativeCanvas, sx, sy, 1, 1, 0, 0, 1, 1);
		}
	}

	const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
	return rgbToHex(r, g, b);
}

