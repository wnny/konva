import { describe, expect, it } from 'vitest';
import { getBackgroundFill, getDashArray, rgbToHex } from './renderer';

describe('draw/renderer', () => {
	it('converts RGB channels into lowercase 6-digit hex strings with clamping', () => {
		expect(rgbToHex(37, 99, 235)).toBe('#2563eb');
		expect(rgbToHex(0, 0, 0)).toBe('#000000');
		expect(rgbToHex(255, 255, 255)).toBe('#ffffff');
		expect(rgbToHex(-10, 300, 15.6)).toBe('#00ff10');
	});

	it('resolves canvas background fills accurately', () => {
		expect(getBackgroundFill('white')).toBe('#ffffff');
		expect(getBackgroundFill('paper')).toBe('#fdfbf7');
		expect(getBackgroundFill('dark')).toBe('#0f172a');
		expect(getBackgroundFill('transparent')).toBeNull();
	});

	it('computes stroke dash arrays for solid, dashed, and dotted styles', () => {
		expect(getDashArray('solid', 5)).toBeUndefined();
		expect(getDashArray(undefined, 5)).toBeUndefined();
		expect(getDashArray('dashed', 5)).toEqual([13, 9]);
		expect(getDashArray('dotted', 5)).toEqual([1, 9.5]);
	});
});
