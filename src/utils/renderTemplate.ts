import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import ejs from "ejs";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Resolves an EJS template from source, dist, or bundled relative paths and renders it.
 */
export const renderTemplate = async (
	templateName: string,
	data: Record<string, unknown>,
): Promise<string> => {
	const candidatePaths = [
		path.join(process.cwd(), "src/templates", templateName),
		path.join(process.cwd(), "dist/templates", templateName),
		path.resolve(currentDir, "templates", templateName),
		path.resolve(currentDir, "../templates", templateName),
	];

	const resolvedPath = candidatePaths.find((candidate) =>
		fs.existsSync(candidate),
	);

	if (!resolvedPath) {
		throw new Error(`Email template not found: ${templateName}`);
	}

	return ejs.renderFile(resolvedPath, data);
};
