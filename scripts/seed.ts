import "dotenv/config";

import fs from "fs";
import * as XLSX from "xlsx";
import path from "path";
import { prisma } from "../src/config/db";
import { seedQualifications } from "./seed-qualifications";

// industry / skills / language / function / qualification / job-role sheets
// still live in the original master file.
const MASTER_DATA_FILE_PATH = path.join(
  __dirname,
  "../data/All_Data_Update_in_Portal.xlsx",
);

// Locations now come from their own, much bigger file (400+ city columns,
// state-wise coverage instead of ~7 metro areas). Drop the file the client
// sends you at data/Master-data.xlsx and this picks it up automatically.
const LOCATION_FILE_PATH = path.join(__dirname, "../data/Master-data.xlsx");

type Row = Record<string, any>;

const normalize = (value: unknown) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const firstValue = (row: Row) => {
  const value = Object.values(row).find(
    (v) => String(v ?? "").trim().length > 0,
  );
  return String(value ?? "").trim();
};

const readJsonSeed = (fileName: string) =>
  JSON.parse(
    fs.readFileSync(path.join(__dirname, "../data", fileName), "utf8"),
  ) as string[];

// ───────────── Location header parsing ─────────────
// The "Location" sheet is horizontal: each column header names a
// state/city pair (e.g. "Uttar Pradesh/Noida", sometimes with a trailing
// "/ Locality" label or odd spacing/casing), and every non-empty cell
// below it is one locality inside that city. With ~400 columns, hand
// mapping each header (like the old script did for ~18 columns) isn't
// viable, so headers are parsed dynamically instead.

const INDIAN_STATES = new Set([
  "andhra pradesh",
  "arunachal pradesh",
  "assam",
  "bihar",
  "chhattisgarh",
  "goa",
  "gujarat",
  "haryana",
  "himachal pradesh",
  "jharkhand",
  "karnataka",
  "kerala",
  "madhya pradesh",
  "maharashtra",
  "manipur",
  "meghalaya",
  "mizoram",
  "nagaland",
  "odisha",
  "punjab",
  "rajasthan",
  "sikkim",
  "tamil nadu",
  "telangana",
  "tripura",
  "uttar pradesh",
  "uttarakhand",
  "west bengal",
  "andaman and nicobar islands",
  "chandigarh",
  "dadra and nagar haveli and daman and diu",
  "delhi",
  "jammu and kashmir",
  "ladakh",
  "lakshadweep",
  "puducherry",
]);

// Spelling fixes seen in the raw sheet — keyed by the lowercased,
// title-cased-then-lowered value so both state and city columns can share
// one lookup. Extend this if the client's next sheet has new typos.
const NAME_ALIASES: Record<string, string> = {
  mahrastra: "Maharashtra",
  maharastra: "Maharashtra",
  rajesthan: "Rajasthan",
  "arunchal pradesh": "Arunachal Pradesh",
  luckknow: "Lucknow",
  vadodra: "Vadodara",
};

const toTitleCase = (value: string) =>
  value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const cleanName = (raw: string) => {
  const titled = toTitleCase(raw);
  return NAME_ALIASES[titled.toLowerCase()] ?? titled;
};

const parseLocationHeader = (
  rawHeader: unknown,
): { state: string; city: string } | null => {
  const header = String(rawHeader ?? "").trim();
  if (!header) return null;

  const parts = header
    .split("/")
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^locality$/i.test(p));

  // Columns like "Goa/" with nothing after the slash have no usable city —
  // skip them instead of seeding a location with a blank city.
  if (parts.length < 2) return null;

  let [first, second] = parts;
  let state = cleanName(first);
  let city = cleanName(second);

  // A few columns are written "City / State" instead of "State / City" —
  // flip them using the known state list so state/city always land right.
  if (
    !INDIAN_STATES.has(state.toLowerCase()) &&
    INDIAN_STATES.has(city.toLowerCase())
  ) {
    [state, city] = [city, state];
  }

  if (!state || !city) return null;
  return { state, city };
};

const seed = async () => {
  const masterWorkbook = XLSX.readFile(MASTER_DATA_FILE_PATH);

  const getSheet = (name: string) => {
    const matchedKey = masterWorkbook.SheetNames.find(
      (s) => s.trim().toLowerCase() === name.trim().toLowerCase(),
    );

    if (!matchedKey) {
      console.warn(`Sheet "${name}" not found, skipping`);
      return [] as Row[];
    }

    return XLSX.utils.sheet_to_json<Row>(masterWorkbook.Sheets[matchedKey]);
  };

  // ===================== Industry =====================
  const industryRows = getSheet("industry");
  await prisma.industry.createMany({
    data: industryRows
      .map((r) => ({ name: firstValue(r) }))
      .filter((x) => x.name),
    skipDuplicates: true,
  });
  console.log(`Seeded ${industryRows.length} industries`);

  // ===================== Skills =====================
  const skillRows = getSheet("SKILLS");
  await prisma.skill.createMany({
    data: skillRows.map((r) => ({ name: firstValue(r) })).filter((x) => x.name),
    skipDuplicates: true,
  });
  console.log(`Seeded ${skillRows.length} skills`);

  // ===================== Languages =====================
  const languageRows = getSheet("Language");
  await prisma.language.createMany({
    data: languageRows
      .map((r) => ({ name: firstValue(r) }))
      .filter((x) => x.name),
    skipDuplicates: true,
  });
  console.log(`Seeded ${languageRows.length} languages`);

  // ===================== Job Functions =====================
  const functionSeed = readJsonSeed("JobFunctions.seed.json");
  await prisma.jobFunction.createMany({
    data: functionSeed.map((name) => ({ name })),
    skipDuplicates: true,
  });
  console.log(`Seeded ${functionSeed.length} functions`);

  // ===================== Qualifications =====================
  await seedQualifications();

  // ===================== Benefits =====================
  const benefits = [
    "Cab",
    "Meal",
    "Insurance",
    "PF",
    "Medical Benefits",
    "Accommodation",
    "Full Accommodation",
  ];
  await prisma.benefit.createMany({
    data: benefits.map((name) => ({ name })),
    skipDuplicates: true,
  });
  console.log(`Seeded ${benefits.length} benefits`);

  // ===================== Assets =====================
  const assets = ["Bike/Car", "LICENSE", "AADHAR CARD", "PAN CARD", "LAPTOP"];
  await prisma.asset.createMany({
    data: assets.map((name) => ({ name })),
    skipDuplicates: true,
  });
  console.log(`Seeded ${assets.length} assets`);

  // ===================== Locations =====================
  const locationWorkbook = XLSX.readFile(LOCATION_FILE_PATH);
  const locationSheetName = locationWorkbook.SheetNames.find(
    (s) => s.trim().toLowerCase() === "location",
  );

  if (!locationSheetName) {
    console.warn(
      `Sheet "Location" not found in ${LOCATION_FILE_PATH}, skipping locations`,
    );
  } else {
    const sheet = locationWorkbook.Sheets[locationSheetName];
    const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, {
      header: 1,
      defval: "",
    });

    const headerRow = matrix[0] ?? [];

    const columns = headerRow
      .map((h, colIndex) => ({ colIndex, parsed: parseLocationHeader(h) }))
      .filter(
        (
          c,
        ): c is { colIndex: number; parsed: { state: string; city: string } } =>
          c.parsed !== null,
      );

    console.log(
      `Parsed ${columns.length} state/city columns out of ${headerRow.length} header cells`,
    );

    const seen = new Set<string>();
    const locations: { state: string; city: string; locality: string }[] = [];

    for (const { colIndex, parsed } of columns) {
      let localityCount = 0;

      for (let rowIndex = 1; rowIndex < matrix.length; rowIndex++) {
        const cell = matrix[rowIndex]?.[colIndex];
        const locality = String(cell ?? "").trim();
        if (!locality) continue;

        const key = `${parsed.state}|${parsed.city}|${locality}`.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        locations.push({ state: parsed.state, city: parsed.city, locality });
        localityCount++;
      }

      // A city column with zero locality rows still gets one entry (the
      // city name as its own locality), so the city shows up under
      // GET /master/locations/states/:state/cities even before its
      // localities are filled in.
      if (localityCount === 0) {
        const key =
          `${parsed.state}|${parsed.city}|${parsed.city}`.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          locations.push({
            state: parsed.state,
            city: parsed.city,
            locality: parsed.city,
          });
        }
      }
    }

    console.log(`Parsed ${locations.length} total locations. Sample:`);
    console.log(locations.slice(0, 5));

    const BATCH_SIZE = 2000;
    let seeded = 0;
    for (let i = 0; i < locations.length; i += BATCH_SIZE) {
      const batch = locations.slice(i, i + BATCH_SIZE);
      const result = await prisma.location.createMany({
        data: batch,
        skipDuplicates: true,
      });
      seeded += result.count;
    }

    console.log(
      `Seeded ${seeded} locations (${locations.length} parsed, duplicates skipped)`,
    );
  }

  // ===================== Job Roles =====================
  // This sheet contains only role names, no function mapping.
  // So we seed them with functionId = null.
  const jobRoleRows = getSheet("Job Role");

  await prisma.jobRole.createMany({
    data: jobRoleRows
      .map((r) => ({
        name: firstValue(r),
        functionId: null,
      }))
      .filter((x) => x.name),
    skipDuplicates: true,
  });

  console.log(`Seeded ${jobRoleRows.length} job roles`);

  console.log("✅ Seed complete");
};

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
