import { describe, expect, it } from "vitest";
import { EMPTY_CV } from "~/lib/cv";
import { createCv, deleteCv, getCv, getMasterCv, listCvs, saveCv, setDefaultCv } from "~/server/db/queries/master-cv.server";
import { testDb, USER_ID } from "./db";

describe("master CVs", () => {
  it("falls back to the default, shares answers and keeps the default undeletable", async () => {
    const { db } = testDb();
    expect((await getMasterCv(db, USER_ID)).id).toBeNull();

    const tech = await saveCv(db, USER_ID, null, { ...EMPTY_CV, targetRoles: ["Engineer"], confirmed: [{ term: "SQL", has: true, detail: "" }] });
    const retail = await createCv(db, USER_ID, { name: "Retail", category: "Retail" });

    expect((await listCvs(db, USER_ID)).map((cv) => [cv.name, cv.isDefault])).toEqual([["Main CV", true], ["Retail", false]]);
    expect((await getCv(db, USER_ID, "missing")).targetRoles).toEqual(["Engineer"]);
    expect((await getCv(db, USER_ID, retail)).confirmed.map((c) => c.term)).toEqual(["SQL"]);

    await deleteCv(db, USER_ID, tech);
    expect(await listCvs(db, USER_ID)).toHaveLength(2);

    await setDefaultCv(db, USER_ID, retail);
    expect((await getMasterCv(db, USER_ID)).id).toBe(retail);
    await deleteCv(db, USER_ID, tech);
    expect((await listCvs(db, USER_ID)).map((cv) => cv.id)).toEqual([retail]);
  });
});
