#!/usr/bin/env node
// Builds data/calendar/<year>.json, the liturgical calendar behind the home page's Today panel:
// every day of the General Roman Calendar with the US proper and the Indianapolis patron (Ascension, Epiphany and Corpus Christi on Sunday).
//
//   mkdir /tmp/cal && cd /tmp/cal && npm init -y && npm i romcal@dev @romcal/calendar.united-states@dev
//   node <repo>/scripts/build_calendar.js 2026 2035
//
// Each day is a list of [rank, name, colour], the day's own celebration first.
//   rank:   S solemnity, F feast, M memorial, O optional memorial, U Sunday, D weekday, C commemoration (in Lent
//           and Dec 17-24, 29-31, when a memorial may only be commemorated), X civil or national observance,
//           A All Souls
//   colour: w white, r red, g green, v violet, p rose
// Data comes from romcal (MIT); the fixes below were checked against the printed 2027 Ordo.
const fs = require("fs"), path = require("path");
const here = (m) => require(require.resolve(m, { paths: [process.cwd()] }));
const { Romcal } = here("romcal");
const { UnitedStates_En } = here("@romcal/calendar.united-states");
const RANK = { SOLEMNITY: "S", FEAST: "F", MEMORIAL: "M", OPTIONAL_MEMORIAL: "O", SUNDAY: "U", WEEKDAY: "D" };
const COLOR = { WHITE: "w", GOLD: "w", RED: "r", GREEN: "g", PURPLE: "v", BLACK: "v", ROSE: "p" };
const cap = (s) => s.replace(/of the ([a-z-]+) week of/, (_, n) => "of the " + n.replace(/(^|-)([a-z])/g, (_, a, b, i) => a + (a ? b : b.toUpperCase())) + " Week of");

function fix(day, list) {
  let l = list.map((x) => [RANK[x.rank], cap(x.name), COLOR[x.colors && x.colors[0]] || ""]);
  // Holy Thursday comes twice: keep the evening Mass.
  if (l.some((x) => /Lord.s Supper/.test(x[1]))) l = [["D", "Thursday of the Lord’s Supper (Holy Thursday)", "w"]];
  const memorials = l.filter((x) => x[0] === "M");
  const base = l.find((x) => x[0] === "D");
  for (const x of l) {
    if (/^Friday of the Passion/.test(x[1])) x[1] = "Friday of the Passion of the Lord (Good Friday)";
    if (/^Holy Saturday/.test(x[1])) x[1] = "Holy Saturday and the Easter Vigil";
    if (/^December \d+$/.test(x[1])) x[1] = "Advent Weekday, " + x[1];
    if (/Faithful Departed/.test(x[1])) x[0] = "A";
    if (/^(Thanksgiving Day|Day of Prayer for)/.test(x[1])) x[0] = "X";
    // No colour of its own means a memorial that may only be commemorated, in the weekday's colour.
    if ("MO".includes(x[0]) && !x[2]) { x[0] = "C"; x[2] = base ? base[2] : ""; }
  }
  // Two obligatory memorials on one day are both optional that year (Immaculate Heart with another).
  if (memorials.length > 1 && !base) {
    memorials.forEach((x) => { x[0] = "O"; });
    l.push(["D", new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) + " in Ordinary Time", "g"]);
  }
  // In the Archdiocese of Indianapolis its principal patron's day is a feast.
  if (day.slice(5) === "12-03" && l[0][0] !== "U") l = [["F", "Saint Francis Xavier, Priest, Principal Patron of the Archdiocese of Indianapolis", "w"]];
  const order = "SAFUMDXOC";
  return l.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}

(async () => {
  const [from, to] = [+process.argv[2], +process.argv[3]];
  if (!from || !to) { console.error("usage: node build_calendar.js FIRST_YEAR LAST_YEAR"); process.exit(2); }
  const dir = path.join(__dirname, "..", "data", "calendar");
  fs.mkdirSync(dir, { recursive: true });
  for (let y = from; y <= to; y++) {
    const cal = await new Romcal({ localizedCalendar: UnitedStates_En, scope: "gregorian" }).generateCalendar(y);
    const days = Object.keys(cal).sort();
    fs.writeFileSync(path.join(dir, y + ".json"), "{\n" + days.map((d) => JSON.stringify(d) + ":" + JSON.stringify(fix(d, cal[d]))).join(",\n") + "\n}\n");
    console.log(y, days.length, "days");
  }
})();
