import { easeTowards, mix, wobble } from "./easing";
import type { Push, Shake } from "./globeCharge";

const DRIFT_CONFIG = {
	// Share of ring size.
	amount: 0.072,
	// Longer pushes send the rings further.
	pushMs: 150,
	outMs: 80,
	backMs: 500,
	rippleMs: 70,
	// Much above this, inner icons hit the outer ones.
	chargedRippleMs: 25,
} as const;

const PULL_CONFIG = {
	// Share of ring size. Much above this, icons touch.
	amount: 0.12,
	easingMs: 120,
} as const;

const SHAKE_CONFIG = {
	// Share of the globe's size.
	amount: 0.0055,
	iconDegrees: 1.7,
	// Relative to the globe's jiggle.
	iconSpeed: 0.55,
	// Radians. Much above this, icons collide.
	ringLag: 0.5,
} as const;

/** Moves the rings in and out, and shakes them. Expects the innermost first. */
export function createRingMotion(rings: HTMLElement[]) {
	const drift = rings.map(() => 0);
	let pull = 0;
	let pushAt = 0;
	// Counted down by frame, so a slow one can't swallow the push.
	let pushLeftMs = 0;
	let pushForce = 0;
	let rippleMs: number = DRIFT_CONFIG.rippleMs;

	const shake = ({ angle, strength }: Shake) => {
		const { amount, iconDegrees, iconSpeed, ringLag } = SHAKE_CONFIG;
		rings.forEach((ring, index) => {
			const trailing = angle - (index + 1) * ringLag;
			const { x, y } = wobble(trailing);
			const rattle = Math.sin(trailing * iconSpeed + 2) * iconDegrees;
			ring.style.setProperty("--shake-x", String(x * amount * strength));
			ring.style.setProperty("--shake-y", String(y * amount * strength));
			ring.style.setProperty("--rattle", `${rattle * strength}deg`);
		});
	};

	return {
		shake,

		push({ at, charge, force }: Push) {
			pushAt = at;
			pushLeftMs = DRIFT_CONFIG.pushMs;
			pushForce = force;
			rippleMs = mix(
				DRIFT_CONFIG.rippleMs,
				DRIFT_CONFIG.chargedRippleMs,
				charge,
			);
			shake({ angle: 0, strength: 0 });
		},

		/** `strain` is how hard the globe is pulling, from 0 to 1. */
		update(now: number, elapsedMs: number, strain: number) {
			const isPushing = now >= pushAt && pushLeftMs > 0;
			if (isPushing) pushLeftMs -= elapsedMs;

			// Pulled in together so icons don't collide.
			const previousPull = pull;
			pull = easeTowards(
				pull,
				strain * PULL_CONFIG.amount,
				elapsedMs,
				PULL_CONFIG.easingMs,
				0.0002,
			);

			// Each ring follows the one inside it.
			let target = isPushing ? pushForce : 0;
			rings.forEach((ring, index) => {
				const current = drift[index];
				let easingMs = rippleMs;
				if (index === 0) {
					easingMs =
						target > current ? DRIFT_CONFIG.outMs : DRIFT_CONFIG.backMs;
				}
				const next = easeTowards(current, target, elapsedMs, easingMs, 0.0005);
				if (next !== current || pull !== previousPull) {
					drift[index] = next;
					const scale = 1 + next * DRIFT_CONFIG.amount - pull;
					ring.style.setProperty("--drift", String(scale));
				}
				target = next;
			});
		},
	};
}
