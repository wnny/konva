import { describe, expect, it } from 'vitest';
import {
	canRedo,
	canUndo,
	createHistory,
	deserializeDrawing,
	pushSnapshot,
	redoHistory,
	serializeDrawing,
	undoHistory
} from './history';
import type { DrawElement, PersistedDrawing } from './types';

describe('draw/history', () => {
	it('supports push, undo, redo, and clears redo stack on new push', () => {
		let state = createHistory<string>([]);
		expect(canUndo(state)).toBe(false);
		expect(canRedo(state)).toBe(false);

		state = pushSnapshot(state, ['a']);
		state = pushSnapshot(state, ['a', 'b']);
		expect(state.present).toEqual(['a', 'b']);
		expect(canUndo(state)).toBe(true);
		expect(canRedo(state)).toBe(false);

		state = undoHistory(state);
		expect(state.present).toEqual(['a']);
		expect(canRedo(state)).toBe(true);

		state = redoHistory(state);
		expect(state.present).toEqual(['a', 'b']);
		expect(canRedo(state)).toBe(false);

		state = undoHistory(state);
		state = pushSnapshot(state, ['a', 'c']);
		expect(state.present).toEqual(['a', 'c']);
		expect(canRedo(state)).toBe(false);
	});

	it('enforces maxHistory cap', () => {
		let state = createHistory<number>([], 2);
		state = pushSnapshot(state, [1]);
		state = pushSnapshot(state, [1, 2]);
		state = pushSnapshot(state, [1, 2, 3]);

		expect(state.past).toHaveLength(2);
		expect(state.past[0]).toEqual([1]);
		expect(state.past[1]).toEqual([1, 2]);
	});

	it('round-trips valid drawing persistence data', () => {
		const elements: DrawElement[] = [
			{
				id: '1',
				type: 'freehand',
				tool: 'pen',
				points: [0, 0, 10, 15],
				color: '#2563eb',
				width: 5,
				opacity: 1
			},
			{
				id: '2',
				type: 'line',
				points: [5, 5, 50, 80],
				color: '#0f172a',
				width: 3,
				opacity: 0.9
			},
			{
				id: '3',
				type: 'rect',
				x: 10,
				y: 20,
				width: 100,
				height: 60,
				color: '#e11d48',
				strokeWidth: 4,
				fill: '#e11d48',
				opacity: 0.8
			},
			{
				id: '4',
				type: 'ellipse',
				x: 120,
				y: 120,
				radiusX: 40,
				radiusY: 25,
				color: '#10b981',
				strokeWidth: 2,
				fill: null,
				opacity: 1
			}
		];

		const drawing: PersistedDrawing = {
			version: 1,
			canvasWidth: 960,
			canvasHeight: 720,
			background: 'paper',
			showGrid: true,
			elements
		};

		const raw = serializeDrawing(drawing);
		const restored = deserializeDrawing(raw);
		expect(restored).toEqual(drawing);
	});

	it('rejects corrupted payloads and strips invalid elements safely', () => {
		expect(deserializeDrawing(null)).toBeNull();
		expect(deserializeDrawing('not-json')).toBeNull();
		expect(deserializeDrawing(JSON.stringify({ version: 2 }))).toBeNull();
		expect(
			deserializeDrawing(
				JSON.stringify({
					version: 1,
					canvasWidth: 50,
					canvasHeight: 720,
					background: 'white',
					showGrid: false,
					elements: []
				})
			)
		).toBeNull();

		const partial = deserializeDrawing(
			JSON.stringify({
				version: 1,
				canvasWidth: 800,
				canvasHeight: 600,
				background: 'dark',
				showGrid: false,
				elements: [
					{ id: 'bad', type: 'freehand', tool: 'pen', points: [1], color: '#000', width: 2, opacity: 1 },
					{
						id: 'good',
						type: 'freehand',
						tool: 'eraser',
						points: [0, 0, 5, 5],
						color: '#000',
						width: 10,
						opacity: 1
					}
				]
			})
		);

		expect(partial).not.toBeNull();
		expect(partial?.elements).toHaveLength(1);
		expect(partial?.elements[0].id).toBe('good');
	});
});
