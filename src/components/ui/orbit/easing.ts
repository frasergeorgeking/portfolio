export const clamp = (value: number, min: number, max: number) =>
	Math.min(Math.max(value, min), max);

export const mix = (from: number, to: number, amount: number) =>
	from + (to - from) * amount;

/**
 * Eases towards a target at the same pace on any frame rate. Snaps to it once
 * closer than `snapWithin`.
 */
export function easeTowards(
	current: number,
	target: number,
	elapsedMs: number,
	easingMs: number,
	snapWithin = 0,
) {
	const next = mix(target, current, Math.exp(-elapsedMs / easingMs));
	return Math.abs(next - target) < snapWithin ? target : next;
}
