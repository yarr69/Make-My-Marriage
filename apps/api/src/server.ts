import { app } from "./app.js";
import { config } from "./config.js";
import { connectDatabase } from "./models.js";

await connectDatabase(config.MONGODB_URI);
app.listen(config.API_PORT, () => console.log(`Wedding API listening on port ${config.API_PORT}`));
