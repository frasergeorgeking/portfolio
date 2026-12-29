import { clamp, easeTowards, mix, wobble } from "./easing";

const PULSE_CONFIG = {
	// Much bigger and the globe touches the inner icons.
	globeScale: 1.06,
	durationMs: 600,
	pushDelayMs: 120,
} as const;

const CHARGE_CONFIG = {
	// Shorter presses are plain taps.
	tapMs: 150,
	// Time from `tapMs` to a full charge.
	fullMs: 1400,
	// Relative to a tap, which is 1.
	maxForce: 28,
	// Higher saves more force for the end of the hold.
	forceCurve: 2.5,
	maxGlobeScale: 1.3,
	pressShrink: 0.03,
	chargeShrink: 0.13,
	easingMs: 60,
	// Share of the globe's size.
	jiggle: 0.011,
	jiggleDegrees: 1.6,
	// Per second.
	minShakes: 6,
	maxShakes: 15,
} as const;

export interface Push {
	at: number;
	charge: number;
	force: number;
	/** The force from 0 to 1. */
	strength: number;
}

export interface Shake {
	angle: number;
	strength: number;
}

/** Squeezes and jiggles the globe while it's held, then pulses it on release. */
export function createGlobeCharge(
	canvas: HTMLCanvasElement,
	reducedMotion: MediaQueryList,
) {
	let pressedAt: number | undefined;
	// A hold that becomes a swipe keeps its charge.
	let lockedCharge: number | undefined;
	let squeeze = 1;
	let shakes = 0;
	let shakeStrength = 0;
	let pulse: Animation | undefined;

	const setGlobe = (scale: number, x = 0, y = 0, degrees = 0) => {
		canvas.style.setProperty("--squeeze", String(scale));
		canvas.style.setProperty("--jiggle-x", `${x * 100}%`);
		canvas.style.setProperty("--jiggle-y", `${y * 100}%`);
		canvas.style.setProperty("--jiggle-turn", `${degrees}deg`);
	};

	/** Includes any running pulse. */
	const visibleScale = () => {
		const { scale } = getComputedStyle(canvas);
		return scale === "none" ? 1 : Number.parseFloat(scale);
	};

	const level = (now: number) => {
		if (pressedAt === undefined) return 0;
		if (lockedCharge !== undefined) return lockedCharge;
		const heldMs = now - pressedAt - CHARGE_CONFIG.tapMs;
		return clamp(heldMs / CHARGE_CONFIG.fullMs, 0, 1);
	};

	/** The charge, but building quickly at first and slowing towards its limit. */
	const strain = (now: number) => 1 - (1 - level(now)) ** 2;

	const cancel = () => {
		pressedAt = undefined;
		lockedCharge = undefined;
	};

	return {
		level,
		strain,
		cancel,
		isHeld: () => pressedAt !== undefined,

		press() {
			if (reducedMotion.matches) return;
			pressedAt = performance.now();
			squeeze = visibleScale();
			shakes = 0;
			setGlobe(squeeze);
			pulse?.cancel();
		},

		lock() {
			const charge = level(performance.now());
			if (charge > 0) lockedCharge = charge;
			else cancel();
		},

		/** Swipes only push as hard as they were charged. */
		release(isSwipe: boolean): Push | undefined {
			if (pressedAt === undefined || reducedMotion.matches) {
				cancel();
				return;
			}
			const now = performance.now();
			const charge = level(now);
			const start = visibleScale();
			cancel();
			squeeze = 1;
			shakeStrength = 0;
			setGlobe(1);

			// A charged globe is already squeezed, so it skips the dip.
			const dip = mix(0.2, 0, charge);
			const tapScale = isSwipe ? 1 : PULSE_CONFIG.globeScale;
			const peak = mix(tapScale, CHARGE_CONFIG.maxGlobeScale, charge);
			pulse = canvas.animate(
				{
					scale: [start, Math.min(start, 0.95), peak, 1],
					offset: [0, dip, dip + 0.3, 1],
					easing: "ease-in-out",
				},
				{ duration: PULSE_CONFIG.durationMs },
			);

			const force = mix(
				isSwipe ? 0 : 1,
				CHARGE_CONFIG.maxForce,
				charge ** CHARGE_CONFIG.forceCurve,
			);
			return {
				at: now + PULSE_CONFIG.pushDelayMs * mix(1, 0.3, charge),
				charge,
				force,
				strength: force / CHARGE_CONFIG.maxForce,
			};
		},

		/** Returns how the rings should shake, if the globe is moving. */
		update(now: number, elapsedMs: number): Shake | undefined {
			const isHeld = pressedAt !== undefined;
			if (!isHeld && squeeze === 1) return;
			const { easingMs, minShakes, maxShakes, jiggle, jiggleDegrees } =
				CHARGE_CONFIG;
			const charge = level(now);
			const target = isHeld
				? 1 -
					CHARGE_CONFIG.pressShrink -
					strain(now) * CHARGE_CONFIG.chargeShrink
				: 1;
			squeeze = easeTowards(squeeze, target, elapsedMs, easingMs, 0.0005);

			shakes += (mix(minShakes, maxShakes, charge) * elapsedMs) / 1000;
			const angle = shakes * Math.PI * 2;
			// Squared to stay subtle early on.
			shakeStrength = Math.max(
				charge ** 2,
				easeTowards(shakeStrength, 0, elapsedMs, easingMs),
			);
			if (!isHeld && squeeze === 1) shakeStrength = 0;

			const { x, y } = wobble(angle);
			const turn = Math.sin(angle * 0.83 + 2);
			setGlobe(
				squeeze,
				x * jiggle * shakeStrength,
				y * jiggle * shakeStrength,
				turn * jiggleDegrees * shakeStrength,
			);
			return { angle, strength: shakeStrength };
		},
	};
}
