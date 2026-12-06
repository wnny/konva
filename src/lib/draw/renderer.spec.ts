import { describe, expect, it } from 'vitest';
import { getBackgroundFill, rgbToHex } from './renderer';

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
});
