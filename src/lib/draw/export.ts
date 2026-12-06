import Konva from 'konva';
import { createKonvaNode, getBackgroundFill } from './renderer';
import type { CanvasBackground, DrawElement } from './types';

interface RenderExportOptions {
	elements: DrawElement[];
	width: number;
	height: number;
	background: CanvasBackground;
	transparent?: boolean;
	pixelRatio?: number;
}

/**
 * Renders the exact logical canvas to an offscreen HTMLCanvasElement,
 * independent of the live stage's current zoom/pan and excluding UI guides.
 */
export function renderArtworkToCanvas({
	elements,
	width,
	height,
	background,
	transparent = false,
	pixelRatio = 2
}: RenderExportOptions): HTMLCanvasElement {
	const host = document.createElement('div');
	const offscreenStage = new Konva.Stage({
		container: host,
		width,
		height
	});

	try {
		const bgFill = transparent ? null : getBackgroundFill(background);
		if (bgFill) {
			const bgLayer = new Konva.Layer();
			bgLayer.add(
				new Konva.Rect({
					x: 0,
					y: 0,
					width,
					height,
					fill: bgFill,
					listening: false
				})
			);
			offscreenStage.add(bgLayer);
		}

		const artLayer = new Konva.Layer({
			clipX: 0,
			clipY: 0,
			clipWidth: width,
			clipHeight: height
		});
		for (const el of elements) {
			artLayer.add(createKonvaNode(el));
		}
		offscreenStage.add(artLayer);
		offscreenStage.draw();

		return offscreenStage.toCanvas({
			x: 0,
			y: 0,
			width,
			height,
			pixelRatio
		});
	} finally {
		offscreenStage.destroy();
	}
}

/**
 * Resizes an artwork canvas into a square 224x224 canvas (aspect-ratio preserved & centered)
 * suitable for vision AI model inputs.
 */
export function renderAi224Canvas(
	sourceCanvas: HTMLCanvasElement,
	background: CanvasBackground,
	targetSize = 224
): HTMLCanvasElement {
	const output = document.createElement('canvas');
	output.width = targetSize;
	output.height = targetSize;
	const ctx = output.getContext('2d');
	if (!ctx) return output;

	const bgFill = getBackgroundFill(background) ?? '#ffffff';
	ctx.fillStyle = bgFill;
	ctx.fillRect(0, 0, targetSize, targetSize);

	const scale = Math.min(targetSize / sourceCanvas.width, targetSize / sourceCanvas.height);
	const drawWidth = sourceCanvas.width * scale;
	const drawHeight = sourceCanvas.height * scale;
	const offsetX = (targetSize - drawWidth) / 2;
	const offsetY = (targetSize - drawHeight) / 2;

	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(sourceCanvas, offsetX, offsetY, drawWidth, drawHeight);

	return output;
}

function triggerDownload(dataUrl: string, filename: string): void {
	const link = document.createElement('a');
	link.download = filename;
	link.href = dataUrl;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}

function getTimestampSuffix(): string {
	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export function downloadArtworkPng(options: RenderExportOptions, prefix = 'yumi-artwork'): void {
	const canvas = renderArtworkToCanvas(options);
	const suffix = options.transparent ? 'transparent' : getTimestampSuffix();
	triggerDownload(canvas.toDataURL('image/png'), `${prefix}-${suffix}.png`);
}

export function downloadArtworkAi224(options: RenderExportOptions): void {
	const source = renderArtworkToCanvas({ ...options, pixelRatio: 1 });
	const resized = renderAi224Canvas(source, options.background, 224);
	triggerDownload(resized.toDataURL('image/png'), `yumi-artwork-224x224-${getTimestampSuffix()}.png`);
}

export async function copyArtworkToClipboard(options: RenderExportOptions): Promise<boolean> {
	if (typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
		return false;
	}

	const canvas = renderArtworkToCanvas(options);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) return false;

	await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
	return true;
}
