import createNextIntlPlugin from "next-intl/plugin";
import { config as loadDotEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
loadDotEnv({ path: resolve(projectRoot, ".env") });

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
export default withNextIntl({ transpilePackages: ["@wedding/shared"] });
