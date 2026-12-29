import { clamp, easeTowards } from "./easing";

// Rates are multiples of the normal speed.
const HOVER_CONFIG = {
	rate: 0.05,
	easingMs: 130,
	resumeDelayMs: 200,
	settleThreshold: 0.005,
	// Icons whizzing past a resting cursor shouldn't catch the scene.
	maxCatchRate: 3,
} as const;

// Speeds are in radians per second.
const SPIN_CONFIG = {
	// Higher trails the pointer more.
	followMs: 100,
	// Higher settles sooner.
	damping: 2.6,
	// Multiplies the release speed.
	releaseBoost: 3.1,
	// Much above this, the middle ring seems to turn backwards at 60fps.
	maxSpeed: 26,
	settleThreshold: 0.01,
	// WebKit misplaces the icons if their animations stop completely.
	restingRate: 0.0001,
} as const;

const REWIND_LAPS = 6000;

/**
 * Turns the scene by changing the speed of the icons' CSS animations, which
 * stay smooth when the page is busy.
 */
export function createOrbitSpin(
	stage: HTMLElement,
	lapMs: number,
	reducedMotion: MediaQueryList,
) {
	const msPerRadian = lapMs / (Math.PI * 2);
	const radiansPerSecondToRate = (speed: number) =>
		(speed * msPerRadian) / 1000;

	let rate = 1;
	let targetRate = 1;
	let goal = 1;
	let isGliding = false;
	let isDragging = false;
	let dragTime = 0;
	let resumeTimer: number | undefined;

	// Looked up each time, as the browser can replace animation objects.
	const animations = () =>
		stage
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSAnimation);

	const timeOf = (animation?: Animation) => Number(animation?.currentTime ?? 0);
	const clock = () => timeOf(animations()[0]);

	const setRate = (next: number) => {
		rate = next;
		for (const animation of animations()) animation.playbackRate = rate;
	};

	const seekBy = (ms: number) => {
		for (const animation of animations()) {
			animation.currentTime = timeOf(animation) + ms;
		}
	};

	// Reversed animations stop for good at zero, so skip each ahead by whole laps.
	const makeRoomToRewind = () => {
		for (const animation of animations()) {
			const duration = Number(animation.effect?.getComputedTiming().duration);
			const room = duration * REWIND_LAPS;
			const time = timeOf(animation);
			if (time < room / 2) animation.currentTime = time + room;
		}
	};

	const followPointer = (elapsedMs: number) => {
		if (elapsedMs === 0) return;
		const time = clock();
		const step =
			easeTowards(time, dragTime, elapsedMs, SPIN_CONFIG.followMs) - time;
		if (reducedMotion.matches) {
			// The animations are paused, so speed has no effect.
			seekBy(step);
			return;
		}
		const next = step / elapsedMs;
		const { restingRate } = SPIN_CONFIG;
		setRate(Math.abs(next) < restingRate ? restingRate : next);
	};

	return {
		angle: () => ((clock() % lapMs) / lapMs) * Math.PI * 2,

		canCatch: () => !isDragging && Math.abs(rate) < HOVER_CONFIG.maxCatchRate,

		slow() {
			window.clearTimeout(resumeTimer);
			targetRate = HOVER_CONFIG.rate;
			isGliding = false;
		},

		resume() {
			window.clearTimeout(resumeTimer);
			// Wait a moment, so moving between icons doesn't lurch.
			resumeTimer = window.setTimeout(() => {
				targetRate = 1;
			}, HOVER_CONFIG.resumeDelayMs);
		},

		startDrag() {
			isDragging = true;
			isGliding = false;
			makeRoomToRewind();
			dragTime = clock();
		},

		drag(radians: number) {
			dragTime += radians * msPerRadian;
		},

		endDrag(isReleased: boolean) {
			isDragging = false;
			window.clearTimeout(resumeTimer);
			targetRate = 1;
			if (reducedMotion.matches) {
				seekBy(dragTime - clock());
				setRate(1);
			} else if (isReleased) {
				const maxRate = radiansPerSecondToRate(SPIN_CONFIG.maxSpeed);
				isGliding = true;
				setRate(clamp(rate * SPIN_CONFIG.releaseBoost, -maxRate, maxRate));
			}
		},

		update(elapsedMs: number, isHeld: boolean) {
			if (isDragging) {
				followPointer(elapsedMs);
				return;
			}
			if (isHeld) isGliding = false;
			goal = isHeld ? SPIN_CONFIG.restingRate : targetRate;
			if (rate === goal) return;
			setRate(
				isGliding
					? easeTowards(
							rate,
							goal,
							elapsedMs,
							1000 / SPIN_CONFIG.damping,
							radiansPerSecondToRate(SPIN_CONFIG.settleThreshold),
						)
					: easeTowards(
							rate,
							goal,
							elapsedMs,
							HOVER_CONFIG.easingMs,
							HOVER_CONFIG.settleThreshold,
						),
			);
			if (rate === goal) isGliding = false;
		},

		/** For when updates stop, as the animations keep running without them. */
		settle() {
			isGliding = false;
			setRate(isDragging ? SPIN_CONFIG.restingRate : goal);
		},
	};
}
