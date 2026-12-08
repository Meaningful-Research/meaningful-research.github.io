import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const inputs = JSON.parse(process.env.SESSION_INPUTS);
const fields = ["date", "title", "participants", "start", "end", "room", "description"];
const session = {};
for (const field of fields) {
  const value = inputs[field] ?? "";
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  if (value.trim()) session[field] = value.trim();
}

const { date, title, start, end } = session;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Enter the date as YYYY-MM-DD.");
const day = new Date(`${date}T00:00:00Z`);
if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
  throw new Error("Enter a valid calendar date.");
}
if (!title) throw new Error("Enter a meeting title.");
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
if ((start && !timePattern.test(start)) || (end && !timePattern.test(end))) {
  throw new Error("Enter times as HH:MM in 24-hour Waterloo time.");
}
if (end && (!start || end <= start)) throw new Error("An end time requires an earlier start time.");

const file = new URL("../sessions.js", import.meta.url);
const source = readFileSync(file, "utf8");
const declaration = /^const sessions = (\[[\s\S]*\]);\s*$/m;
const match = source.match(declaration);
if (!match) throw new Error("Expected a JSON array in the sessions.js declaration.");
const sessions = JSON.parse(match[1]);
const index = sessions.findIndex(existing => existing.date === date);
if (index >= 0 && isDeepStrictEqual(sessions[index], session)) {
  console.log("This meeting is already up to date.");
} else {
  if (index >= 0) {
    sessions[index] = session;
  } else {
    const later = sessions.findIndex(existing => existing.date > date);
    sessions.splice(later < 0 ? sessions.length : later, 0, session);
  }
  const json = JSON.stringify(sessions, null, 2)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  writeFileSync(file, source.replace(declaration, () => `const sessions = ${json};\n`));
  console.log(`Updated the meeting on ${date}.`);
}
