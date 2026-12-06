export type ToolType =
	| 'pen'
	| 'highlighter'
	| 'eraser'
	| 'line'
	| 'arrow'
	| 'rect'
	| 'ellipse'
	| 'eyedropper'
	| 'hand';

export type StrokeDash = 'solid' | 'dashed' | 'dotted';

export type CanvasBackground = 'white' | 'paper' | 'dark' | 'transparent';

export type CanvasPresetCategory = 'screen' | 'social' | 'print' | 'ai';

export interface Point {
	x: number;
	y: number;
}

export interface CanvasSizePreset {
	id: string;
	category: CanvasPresetCategory;
	name: string;
	label: string;
	ratio: string;
	width: number;
	height: number;
}

export const CANVAS_PRESET_CATEGORIES: { id: CanvasPresetCategory; label: string }[] = [
	{ id: 'screen', label: '화면 · 와이드' },
	{ id: 'social', label: '소셜 미디어' },
	{ id: 'print', label: '인쇄 · 문서' },
	{ id: 'ai', label: 'AI · 아이콘' }
];

export const CANVAS_SIZE_PRESETS: CanvasSizePreset[] = [
	// Screen / General
	{
		id: '4:3',
		category: 'screen',
		name: '스탠다드 4:3',
		label: '4:3 (960×720)',
		ratio: '4:3',
		width: 960,
		height: 720
	},
	{
		id: '16:9-hd',
		category: 'screen',
		name: '와이드 HD',
		label: '16:9 HD (1280×720)',
		ratio: '16:9',
		width: 1280,
		height: 720
	},
	{
		id: '16:9-fhd',
		category: 'screen',
		name: 'Full HD 데스크탑',
		label: 'FHD (1920×1080)',
		ratio: '16:9',
		width: 1920,
		height: 1080
	},
	{
		id: '16:10-laptop',
		category: 'screen',
		name: '노트북 와이드',
		label: '16:10 (1440×900)',
		ratio: '16:10',
		width: 1440,
		height: 900
	},
	{
		id: 'qhd',
		category: 'screen',
		name: 'QHD 고해상도',
		label: 'QHD (2560×1440)',
		ratio: '16:9',
		width: 2560,
		height: 1440
	},

	// Social Media
	{
		id: 'insta-square',
		category: 'social',
		name: '인스타그램 정사각',
		label: '인스타 1:1 (1080×1080)',
		ratio: '1:1',
		width: 1080,
		height: 1080
	},
	{
		id: 'insta-portrait',
		category: 'social',
		name: '인스타그램 피드 세로',
		label: '인스타 4:5 (1080×1350)',
		ratio: '4:5',
		width: 1080,
		height: 1350
	},
	{
		id: 'story-reels',
		category: 'social',
		name: '스토리 · 릴스 · 쇼츠',
		label: '9:16 (1080×1920)',
		ratio: '9:16',
		width: 1080,
		height: 1920
	},
	{
		id: 'x-banner',
		category: 'social',
		name: '배너 · 커버 헤더',
		label: '3:1 배너 (1500×500)',
		ratio: '3:1',
		width: 1500,
		height: 500
	},

	// Print / Document
	{
		id: 'a4-portrait',
		category: 'print',
		name: 'A4 세로 문서',
		label: 'A4 세로 (1240×1754)',
		ratio: '1:1.41',
		width: 1240,
		height: 1754
	},
	{
		id: 'a4-landscape',
		category: 'print',
		name: 'A4 가로 프레젠테이션',
		label: 'A4 가로 (1754×1240)',
		ratio: '1.41:1',
		width: 1754,
		height: 1240
	},
	{
		id: 'card',
		category: 'print',
		name: '엽서 · 카드',
		label: '카드 (1050×600)',
		ratio: '7:4',
		width: 1050,
		height: 600
	},

	// AI / Icon
	{
		id: '1:1',
		category: 'ai',
		name: '정사각 스케치',
		label: '1:1 (800×800)',
		ratio: '1:1',
		width: 800,
		height: 800
	},
	{
		id: 'ai-512',
		category: 'ai',
		name: 'AI 생성 · 아이콘',
		label: 'AI 512 (512×512)',
		ratio: '1:1',
		width: 512,
		height: 512
	}
];

export interface ColorSwatch {
	hex: string;
	name: string;
}

export interface ColorPaletteGroup {
	id: string;
	label: string;
	colors: ColorSwatch[];
}

export const COLOR_PALETTE: ColorSwatch[] = [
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

export const COLOR_PALETTE_GROUPS: ColorPaletteGroup[] = [
	{
		id: 'default',
		label: '기본',
		colors: COLOR_PALETTE
	},
	{
		id: 'pastel',
		label: '파스텔',
		colors: [
			{ hex: '#fecdd3', name: '베이비 핑크' },
			{ hex: '#fde68a', name: '버터 옐로우' },
			{ hex: '#bbf7d0', name: '민트 크림' },
			{ hex: '#bfdbfe', name: '스카이 블루' },
			{ hex: '#ddd6fe', name: '라벤더' },
			{ hex: '#fed7aa', name: '피치' },
			{ hex: '#99f6e4', name: '아쿠아' },
			{ hex: '#fbcfe8', name: '블러쉬' },
			{ hex: '#e2e8f0', name: '클라우드 그레이' },
			{ hex: '#fef9c3', name: '레몬' }
		]
	},
	{
		id: 'vivid',
		label: '비비드',
		colors: [
			{ hex: '#ef4444', name: '크림슨' },
			{ hex: '#f97316', name: '네온 오렌지' },
			{ hex: '#eab308', name: '선플라워' },
			{ hex: '#22c55e', name: '네온 그린' },
			{ hex: '#06b6d4', name: '일렉트릭 시안' },
			{ hex: '#3b82f6', name: '로열 블루' },
			{ hex: '#8b5cf6', name: '일렉트릭 퍼플' },
			{ hex: '#ec4899', name: '핫 핑크' },
			{ hex: '#14b8a6', name: '틸' },
			{ hex: '#84cc16', name: '라임' }
		]
	},
	{
		id: 'mono',
		label: '모노톤',
		colors: [
			{ hex: '#020617', name: '딥 블랙' },
			{ hex: '#1e293b', name: '다크 슬레이트' },
			{ hex: '#334155', name: '차콜' },
			{ hex: '#475569', name: '스틸 그레이' },
			{ hex: '#64748b', name: '미드 그레이' },
			{ hex: '#94a3b8', name: '실버' },
			{ hex: '#cbd5e1', name: '라이트 그레이' },
			{ hex: '#e2e8f0', name: '페일 그레이' },
			{ hex: '#f8fafc', name: '오프 화이트' },
			{ hex: '#ffffff', name: '퓨어 화이트' }
		]
	}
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
	dash?: StrokeDash;
}

export interface LineElement {
	id: string;
	type: 'line';
	points: [number, number, number, number];
	color: string;
	width: number;
	opacity: number;
	dash?: StrokeDash;
}

export interface ArrowElement {
	id: string;
	type: 'arrow';
	points: [number, number, number, number];
	color: string;
	width: number;
	opacity: number;
	dash?: StrokeDash;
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
	dash?: StrokeDash;
	cornerRadius?: number;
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
	dash?: StrokeDash;
}

export type DrawElement =
	| FreehandElement
	| LineElement
	| ArrowElement
	| RectElement
	| EllipseElement;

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
