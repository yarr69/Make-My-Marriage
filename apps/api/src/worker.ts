import { config } from "./config.js";
import { connectDatabase } from "./models.js";
import { processEmailBatch, queueDueReminders } from "./services/email.js";

await connectDatabase(config.MONGODB_URI);
const reminders = await queueDueReminders();
const result = await processEmailBatch(100);
console.log(JSON.stringify({ job: "scheduled-work", remindersQueued: reminders, ...result }));
process.exit(0);
