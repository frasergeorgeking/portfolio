import type { IconPaths } from "@/components/shared/iconPaths";

interface Tech {
	label: string;
	icon: keyof typeof IconPaths;
}

/** Each group is one orbit ring. */
export const techStack = {
	tools: [
		{ label: "Claude Code", icon: "claude-code-logo" },
		{ label: "OpenCode", icon: "opencode-logo" },
		{ label: "Codex", icon: "codex-logo" },
		{ label: "Raycast", icon: "raycast-logo" },
		{ label: "VS Code", icon: "vscode-logo" },
	],
	development: [
		{ label: "TypeScript", icon: "typescript-logo" },
		{ label: "Python", icon: "python-logo" },
		{ label: "C#", icon: "csharp-logo" },
		{ label: "PixiJS", icon: "pixi-js-logo" },
		{ label: "Three.js", icon: "threejs-logo" },
		{ label: "GSAP", icon: "gsap-logo" },
		{ label: "Astro", icon: "astro-logo" },
	],
	infrastructure: [
		{ label: "Google Cloud", icon: "google-cloud-logo" },
		{ label: "Terraform", icon: "terraform-logo" },
		{ label: "Docker", icon: "docker-logo" },
		{ label: "GitHub", icon: "github-mark-logo" },
		{ label: "GitLab", icon: "gitlab-logo" },
	],
} satisfies Record<string, Tech[]>;
