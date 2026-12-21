/**
 * The Google APIs this CLI uses. Import them from here, not from "googleapis":
 * its entry point loads every API Google publishes, which made the bundle 22MB
 * and more than doubled the startup time.
 */
import { auth, calendar } from "googleapis/build/src/apis/calendar/index.js";
import { tasks } from "googleapis/build/src/apis/tasks/index.js";

export type { calendar_v3 } from "googleapis/build/src/apis/calendar/index.js";

export const google = { auth, calendar, tasks };
