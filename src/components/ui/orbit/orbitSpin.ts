import { easeTowards } from "./easing";

// Rates are multiples of the normal speed.
const HOVER_CONFIG = {
	rate: 0.05,
	easingMs: 130,
	resumeDelayMs: 200,
	settleThreshold: 0.005,
} as const;

/**
 * Turns the scene by changing the speed of the icons' CSS animations, which
 * stay smooth when the page is busy.
 */
export function createOrbitSpin(stage: HTMLElement, lapMs: number) {
	let rate = 1;
	let targetRate = 1;
	let resumeTimer: number | undefined;

	// Looked up each time, as the browser can replace animation objects.
	const animations = () =>
		stage
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSAnimation);

	const clock = () => Number(animations()[0]?.currentTime ?? 0);

	const setRate = (next: number) => {
		rate = next;
		for (const animation of animations()) animation.playbackRate = rate;
	};

	return {
		angle: () => ((clock() % lapMs) / lapMs) * Math.PI * 2,

		slow() {
			window.clearTimeout(resumeTimer);
			targetRate = HOVER_CONFIG.rate;
		},

		resume() {
			window.clearTimeout(resumeTimer);
			// Wait a moment, so moving between icons doesn't lurch.
			resumeTimer = window.setTimeout(() => {
				targetRate = 1;
			}, HOVER_CONFIG.resumeDelayMs);
		},

		update(elapsedMs: number) {
			if (rate === targetRate) return;
			setRate(
				easeTowards(
					rate,
					targetRate,
					elapsedMs,
					HOVER_CONFIG.easingMs,
					HOVER_CONFIG.settleThreshold,
				),
			);
		},

		/** For when updates stop, as the animations keep running without them. */
		settle() {
			setRate(targetRate);
		},
	};
}
