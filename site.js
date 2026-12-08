const timeZone = "America/Toronto";
const now = new Date();
const waterlooDate = new Intl.DateTimeFormat("en", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
const dateParts = Object.fromEntries(waterlooDate.formatToParts(now)
  .map(({ type, value }) => [type, value]));
const today = [dateParts.year, dateParts.month, dateParts.day].join("-");
const readableDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric"
});
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const calendarEncoder = new TextEncoder();

function clockParts(time) {
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  return { clock: `${hour % 12 || 12}:${minutes}`, period: hour < 12 ? "a.m." : "p.m." };
}

function sessionHours(start, end) {
  if (!start) return "";
  const from = clockParts(start);
  if (!end) return `${from.clock} ${from.period} ET`;
  const to = clockParts(end);
  const startPeriod = from.period === to.period ? "" : ` ${from.period}`;
  return `${from.clock}${startPeriod}–${to.clock} ${to.period} ET`;
}

function calendarText(value) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[;,]/g, "\\$&");
}

function foldCalendarLine(line) {
  let folded = "";
  let bytes = 0;
  // iCalendar lines fold at 75 UTF-8 octets, without splitting a character.
  for (const character of line) {
    const width = calendarEncoder.encode(character).length;
    if (bytes + width > 75) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += character;
    bytes += width;
  }
  return folded;
}

function calendarLink(session, start, end) {
  const day = session.date.replaceAll("-", "");
  const eventStart = `${day}T${start.replace(":", "")}00`;
  const location = session.room ? `${session.room}, Perimeter Institute` : "Perimeter Institute";
  const description = ["Meaningful Research in the Age of AI", session.participants, session.description]
    .filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meaningful Research in the Age of AI//Session Calendar//EN",
    "BEGIN:VTIMEZONE",
    `TZID:${timeZone}`,
    "BEGIN:DAYLIGHT",
    "DTSTART:20070311T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0400",
    "TZNAME:EDT",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "DTSTART:20071104T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0500",
    "TZNAME:EST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:meaningful-research-ai-${eventStart}@perimeterinstitute.ca`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;TZID=${timeZone}:${eventStart}`
  ];
  if (end) lines.push(`DTEND;TZID=${timeZone}:${day}T${end.replace(":", "")}00`);
  lines.push(
    `SUMMARY:${calendarText(session.title)}`,
    `LOCATION:${calendarText(location)}`,
    `DESCRIPTION:${calendarText(description)}`,
    "END:VEVENT",
    "END:VCALENDAR"
  );

  const calendar = lines.map(foldCalendarLine).join("\r\n") + "\r\n";
  const link = document.createElement("a");
  link.className = "calendar-link";
  link.textContent = "Add to calendar";
  link.setAttribute("aria-label", `Add to calendar for ${session.title}`);
  link.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`;
  link.download = `meaningful-research-ai-${session.date}.ics`;
  return link;
}

function paragraph(text, className) {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}

function renderSession(session, featured = false) {
  const date = document.createElement("time");
  date.dateTime = session.date;
  date.textContent = readableDate.format(new Date(session.date));

  const details = document.createElement("div");
  details.append(paragraph(session.title, featured ? "next-title" : "session-title"));
  if (session.participants) details.append(paragraph(session.participants, "session-byline"));
  const start = clockTime.test(session.start) ? session.start : undefined;
  const end = clockTime.test(session.end) && session.end > start ? session.end : undefined;
  const logistics = [sessionHours(start, end), session.room].filter(Boolean).join(" · ");
  if (logistics) details.append(paragraph(logistics, "session-meta"));
  if (session.description) details.append(paragraph(session.description, "session-description"));
  if (start && session.date >= today) details.append(calendarLink(session, start, end));

  if (featured) {
    const next = document.querySelector("#next-session");
    next.replaceChildren(date, details);
    return;
  }

  const item = document.createElement("li");
  item.append(date, details);
  return item;
}

const ordered = sessions.filter(({ date }) => date).sort((a, b) => a.date.localeCompare(b.date));
const [next, ...upcoming] = ordered.filter(session => session.date >= today);
const past = ordered.filter(session => session.date < today).reverse();

if (next) renderSession(next, true);
if (upcoming.length) {
  const list = document.querySelector("#more-sessions");
  list.append(...upcoming.map(session => renderSession(session)));
  list.hidden = false;
}
document.querySelector("#past-sessions").append(...past.map(session => renderSession(session)));
document.querySelector("#archive-empty").hidden = past.length > 0;
