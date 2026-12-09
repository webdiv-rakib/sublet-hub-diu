import fs from "fs";
import { defineConfig } from "tsup";

export default defineConfig({
	entry: ["src/server.ts"],
	format: ["esm"],
	target: "esnext",
	outDir: "dist",
	clean: true,
	bundle: true,
	splitting: false,
	sourcemap: true,
	// Add banner to shim require() for CJS dependencies in ESM context
	banner: {
		js: `
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    `,
	},
	onSuccess: async () => {
		fs.cpSync("src/templates", "dist/templates", { recursive: true });
	},
});
