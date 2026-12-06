import type { CanvasBackground, DrawElement, PersistedDrawing } from './types';

export const STORAGE_KEY = 'yumi-draw:v1:canvas';
export const DEFAULT_MAX_HISTORY = 100;

export interface HistoryState<T> {
	past: T[][];
	present: T[];
	future: T[][];
	maxHistory: number;
}

export function createHistory<T>(
	initial: T[] = [],
	maxHistory = DEFAULT_MAX_HISTORY
): HistoryState<T> {
	return {
		past: [],
		present: [...initial],
		future: [],
		maxHistory
	};
}

export function pushSnapshot<T>(state: HistoryState<T>, nextPresent: T[]): HistoryState<T> {
	const nextPast = [...state.past, state.present];
	if (nextPast.length > state.maxHistory) {
		nextPast.shift();
	}

	return {
		...state,
		past: nextPast,
		present: [...nextPresent],
		future: []
	};
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
	if (state.past.length === 0) return state;

	const previous = state.past[state.past.length - 1];
	const nextPast = state.past.slice(0, -1);

	return {
		...state,
		past: nextPast,
		present: previous,
		future: [state.present, ...state.future]
	};
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
	if (state.future.length === 0) return state;

	const [next, ...restFuture] = state.future;

	return {
		...state,
		past: [...state.past, state.present],
		present: next,
		future: restFuture
	};
}

export function canUndo<T>(state: HistoryState<T>): boolean {
	return state.past.length > 0;
}

export function canRedo<T>(state: HistoryState<T>): boolean {
	return state.future.length > 0;
}

const VALID_BACKGROUNDS = new Set<CanvasBackground>(['white', 'paper', 'dark', 'transparent']);

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNumberArray(value: unknown, minLength = 2): value is number[] {
	return Array.isArray(value) && value.length >= minLength && value.every(isFiniteNumber);
}

function isValidElement(item: unknown): item is DrawElement {
	if (!item || typeof item !== 'object') return false;
	const el = item as Record<string, unknown>;

	if (typeof el.id !== 'string' || typeof el.color !== 'string' || !isFiniteNumber(el.opacity)) {
		return false;
	}

	switch (el.type) {
		case 'freehand':
			return (
				(el.tool === 'pen' || el.tool === 'highlighter' || el.tool === 'eraser') &&
				isNumberArray(el.points, 2) &&
				isFiniteNumber(el.width) &&
				el.width > 0
			);
		case 'line':
		case 'arrow':
			return isNumberArray(el.points, 4) && el.points.length === 4 && isFiniteNumber(el.width);
		case 'rect':
			return (
				isFiniteNumber(el.x) &&
				isFiniteNumber(el.y) &&
				isFiniteNumber(el.width) &&
				isFiniteNumber(el.height) &&
				isFiniteNumber(el.strokeWidth) &&
				(el.fill === null || typeof el.fill === 'string')
			);
		case 'ellipse':
			return (
				isFiniteNumber(el.x) &&
				isFiniteNumber(el.y) &&
				isFiniteNumber(el.radiusX) &&
				isFiniteNumber(el.radiusY) &&
				isFiniteNumber(el.strokeWidth) &&
				(el.fill === null || typeof el.fill === 'string')
			);
		default:
			return false;
	}
}

export function serializeDrawing(data: PersistedDrawing): string {
	return JSON.stringify(data);
}

export function deserializeDrawing(raw: string | null): PersistedDrawing | null {
	if (!raw) return null;

	try {
		const parsed = JSON.parse(raw) as Record<string, unknown>;
		if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
			return null;
		}

		const canvasWidth = parsed.canvasWidth;
		const canvasHeight = parsed.canvasHeight;
		const background = parsed.background;
		const showGrid = parsed.showGrid;
		const elements = parsed.elements;

		if (
			!isFiniteNumber(canvasWidth) ||
			!isFiniteNumber(canvasHeight) ||
			canvasWidth < 100 ||
			canvasHeight < 100 ||
			canvasWidth > 4096 ||
			canvasHeight > 4096 ||
			!VALID_BACKGROUNDS.has(background as CanvasBackground) ||
			typeof showGrid !== 'boolean' ||
			!Array.isArray(elements)
		) {
			return null;
		}

		const validElements = elements.filter(isValidElement);

		return {
			version: 1,
			canvasWidth,
			canvasHeight,
			background: background as CanvasBackground,
			showGrid,
			elements: validElements
		};
	} catch {
		return null;
	}
}
