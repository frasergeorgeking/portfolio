/** Reads the scene's angle from the icons' CSS animations. */
export function createOrbitSpin(stage: HTMLElement, lapMs: number) {
	// Looked up each time, as the browser can replace animation objects.
	const animations = () =>
		stage
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSAnimation);

	const clock = () => Number(animations()[0]?.currentTime ?? 0);

	return {
		angle: () => ((clock() % lapMs) / lapMs) * Math.PI * 2,
	};
}
