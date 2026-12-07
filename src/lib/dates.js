'use strict';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days between an ISO timestamp and `now` (never negative). */
function wholeDaysSince(isoString, now) {
  const then = Date.parse(isoString);
  if (Number.isNaN(then)) return 0;
  const diff = now.getTime() - then;
  if (diff <= 0) return 0;
  return Math.floor(diff / MS_PER_DAY);
}

/** Parse an ISO date/datetime string to a Date, or null when invalid. */
function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

module.exports = { wholeDaysSince, parseDate, MS_PER_DAY };
