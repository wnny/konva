export type ToolType =
	| 'pen'
	| 'highlighter'
	| 'eraser'
	| 'line'
	| 'rect'
	| 'ellipse'
	| 'eyedropper'
	| 'hand';

export type CanvasBackground = 'white' | 'paper' | 'dark' | 'transparent';

export interface Point {
	x: number;
	y: number;
}

export interface CanvasSizePreset {
	id: string;
	label: string;
	width: number;
	height: number;
}

export const CANVAS_SIZE_PRESETS: CanvasSizePreset[] = [
	{ id: '4:3', label: '4:3 (960×720)', width: 960, height: 720 },
	{ id: '16:9', label: '16:9 (1280×720)', width: 1280, height: 720 },
	{ id: '1:1', label: '1:1 (800×800)', width: 800, height: 800 }
];

export const COLOR_PALETTE: { hex: string; name: string }[] = [
	{ hex: '#0f172a', name: '차콜 블랙' },
	{ hex: '#2563eb', name: '코발트 블루' },
	{ hex: '#e11d48', name: '로즈 레드' },
	{ hex: '#10b981', name: '에메랄드' },
	{ hex: '#f59e0b', name: '앰버 옐로우' },
	{ hex: '#7c3aed', name: '바이올렛' },
	{ hex: '#06b6d4', name: '시안' },
	{ hex: '#f97316', name: '오렌지' },
	{ hex: '#64748b', name: '슬레이트' },
	{ hex: '#ffffff', name: '화이트' }
];

export const BACKGROUND_OPTIONS: {
	id: CanvasBackground;
	label: string;
	fill: string | null;
	preview: string;
}[] = [
	{ id: 'white', label: '화이트', fill: '#ffffff', preview: '#ffffff' },
	{ id: 'paper', label: '아이보리', fill: '#fdfbf7', preview: '#fdfbf7' },
	{ id: 'dark', label: '다크 보드', fill: '#0f172a', preview: '#0f172a' },
	{ id: 'transparent', label: '투명 배경', fill: null, preview: 'transparent' }
];

export interface FreehandElement {
	id: string;
	type: 'freehand';
	tool: 'pen' | 'highlighter' | 'eraser';
	points: number[];
	color: string;
	width: number;
	opacity: number;
}

export interface LineElement {
	id: string;
	type: 'line';
	points: [number, number, number, number];
	color: string;
	width: number;
	opacity: number;
}

export interface RectElement {
	id: string;
	type: 'rect';
	x: number;
	y: number;
	width: number;
	height: number;
	color: string;
	strokeWidth: number;
	fill: string | null;
	opacity: number;
}

export interface EllipseElement {
	id: string;
	type: 'ellipse';
	x: number;
	y: number;
	radiusX: number;
	radiusY: number;
	color: string;
	strokeWidth: number;
	fill: string | null;
	opacity: number;
}

export type DrawElement = FreehandElement | LineElement | RectElement | EllipseElement;

export interface PersistedDrawing {
	version: 1;
	canvasWidth: number;
	canvasHeight: number;
	background: CanvasBackground;
	showGrid: boolean;
	elements: DrawElement[];
}

export type ExportFormat = 'png-2x' | 'png-transparent' | 'png-ai-224' | 'clipboard';

export function createElementId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `el-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
