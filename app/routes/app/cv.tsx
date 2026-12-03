import { useState } from "react";
import { PageSection, SANS_PAGE } from "~/components/ui/page-section";
import { SideBlock, SideRow } from "~/components/ui/side-block";
import { Form, redirect, useFetcher, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/cv";
import { CV_SECTIONS, CvEditor } from "~/components/cv";
import { CvTabs, MAX_CV_CATEGORY, MAX_CV_NAME } from "~/components/cv/cv-list";
import { RoleCvs } from "~/components/cv/role-cvs";
import { TailoredCvList } from "~/components/cv/tailored-grid";
import { AtsChecks } from "~/components/cv/ats-checks";
import { JevCvSection } from "~/components/cv/jev-score";
import { CvPreview, PdfButton } from "~/components/cv/cv-preview";
import { DesignPicker } from "~/components/cv/design-picker";
import { Button } from "~/components/ui/button";
import { SettingsNav } from "~/components/ui/settings-nav";
import { stagger, PageTitle } from "~/components/ui/terminal";
import { UnsavedBar } from "~/components/ui/unsaved-bar";
import { UnsavedDialog } from "~/components/ui/unsaved-dialog";
import { parseSavedAts } from "~/lib/ats";
import { cvContent, personFor, pdfCv } from "~/lib/cv";
import { userContext } from "~/server/auth/session.server";
import { envContext } from "~/server/context.server";
import { cleanCv } from "~/server/cv/clean";
import { importCv, MAX_PDF_BYTES, pdfText } from "~/server/cv/import.server";
import { MAX_TITLE_CHARS } from "~/server/cv/tailoring/role";
import { getDb } from "~/server/db/client.server";
import { cvJevView, scoreMasterCv } from "~/server/services/cv-score.server";
import { jsonField } from "~/server/form.server";
import { createCv, deleteCv, getMasterCv, listCvs, renameCv, saveCv, saveCvAts, saveCvDesign, setDefaultCv } from "~/server/db/queries/master-cv.server";
import { getProfile } from "~/server/db/queries/profile.server";
import { createRoleCv, listRoleCvs } from "~/server/db/queries/role-cv.server";
import { tailoredCvCards, tailoredJobsByCv } from "~/server/db/queries/tailored-cv.server";
import { cvDesign, type Cv } from "~/types/cv";
import { WordTitle } from "~/components/shell/brand-word";

const chosenCv = (request: Request) => new URL(request.url).searchParams.get("cv");
const field = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(envContext);
  const user = context.get(userContext);
  const db = getDb(env.DB);
  const [master, list, profile, tailored, roles, jobCounts] = await Promise.all([
    getMasterCv(db, user.id, chosenCv(request)),
    listCvs(db, user.id),
    getProfile(db, user.id),
    tailoredCvCards(db, user.id),
    listRoleCvs(db, user.id),
    tailoredJobsByCv(db, user.id),
  ]);
  const jobs = new Map(jobCounts.map((row) => [row.cvId, Number(row.count)]));
  const ids = new Set(list.map((cv) => cv.id));
  const orphaned = jobCounts.filter((row) => !row.cvId || !ids.has(row.cvId)).reduce((n, row) => n + Number(row.count), 0);
  const cvs = list.map((cv) => ({ ...cv, jobs: (jobs.get(cv.id) ?? 0) + (cv.isDefault ? orphaned : 0) }));
  return { ...master, jev: await cvJevView(master), cvs, person: personFor(profile.personal, user), tailored, roles };
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.get(envContext);
  const user = context.get(userContext);
  const db = getDb(env.DB);
  const form = await request.formData();
  const current = await getMasterCv(db, user.id, chosenCv(request));
  const id = current.id;
  if (form.get("intent") === "import-cv") {
    const file = form.get("file");
    if (file instanceof File && file.size > MAX_PDF_BYTES) {
      return { imported: { error: "That PDF is over 5 MB. Paste the text instead." } };
    }
    const text = file instanceof File && file.size ? await pdfText(file).catch(() => "") : String(form.get("text") ?? "");
    return { imported: await importCv(env, db, user.id, text) };
  }
  if (form.get("intent") === "new-cv") {
    const name = field(form, "name", MAX_CV_NAME);
    if (!name) return { ok: false };
    const cv = form.get("copy") ? current.cv : undefined;
    const created = await createCv(db, user.id, { name, category: field(form, "category", MAX_CV_CATEGORY) || null, cv });
    throw redirect(`/cv?cv=${created}${cv ? "" : "&edit"}`);
  }
  if (form.get("intent") === "role") {
    const title = field(form, "title", MAX_TITLE_CHARS);
    if (title) throw redirect(`/cv/roles/${await createRoleCv(db, user.id, title, id)}`);
    return { ok: true };
  }
  if (!id && form.get("intent")) return { ok: false };
  if (form.get("intent") === "jev-score") return scoreMasterCv(env, db, user.id, id);
  if (id && form.get("intent") === "design") {
    await saveCvDesign(db, user.id, id, cvDesign(form.get("design")));
    return { design: true };
  }
  if (id && form.get("intent") === "save-ats") {
    const saved = parseSavedAts(jsonField(form, "ats", "null"));
    if (saved) await saveCvAts(db, user.id, id, saved);
    return { ats: !!saved };
  }
  if (id && form.get("intent") === "rename") {
    const name = field(form, "name", MAX_CV_NAME);
    if (name) await renameCv(db, user.id, id, { name, category: field(form, "category", MAX_CV_CATEGORY) || null });
    return { ok: !!name };
  }
  if (id && form.get("intent") === "default") {
    await setDefaultCv(db, user.id, id);
    return { ok: true };
  }
  if (id && form.get("intent") === "delete-cv") {
    await deleteCv(db, user.id, id);
    throw redirect("/cv");
  }
  await saveCv(db, user.id, id, cleanCv(jsonField(form, "cv", "{}")));
  return { ok: true };
}

export default function CvRoute(props: Route.ComponentProps) {
  return <CvPage key={props.loaderData.id ?? "new"} {...props} />;
}

function CvPage({ loaderData, actionData }: Route.ComponentProps) {
  const [cv, setCv] = useState<Cv>(loaderData.cv);
  const current = loaderData.cvs.find((c) => c.id === loaderData.id) ?? null;
  const [dirty, setDirty] = useState(false);
  const nav = useNavigation();
  const saving = nav.state === "submitting" && nav.formData?.get("intent") !== "import-cv";
  const saved = actionData && "ok" in actionData && nav.state === "idle" && !dirty;
  const [params, setParams] = useSearchParams();
  const editing = params.has("edit");
  const setMode = (mode: "edit" | null) =>
    setParams(
      (next) => {
        if (mode) next.set(mode, "");
        else next.delete("edit");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const designFetcher = useFetcher();
  const saveFetcher = useFetcher();
  const design = cvDesign(designFetcher.formData?.get("design") ?? loaderData.design);
  const chooseDesign = (value: string) => designFetcher.submit({ intent: "design", design: value }, { method: "post" });
  const data = pdfCv(loaderData.person, cvContent(cv), design);
  const savedData = pdfCv(loaderData.person, cvContent(loaderData.cv), design);

  const save = (
    <Button type="submit" size="medium" disabled={saving || !dirty}>
      {saving ? "Saving…" : "Save changes"}
    </Button>
  );

  return (
    <Form
      method="post"
      onSubmit={() => setDirty(false)}
      className={`flex flex-col gap-10 ${SANS_PAGE}`}
    >
      <input type="hidden" name="cv" value={JSON.stringify(cv)} />

      <header className="rise flex flex-wrap items-end justify-between gap-6" style={stagger(0)}>
        <div>
          <PageTitle
            title={<WordTitle word="resume" label="Your CV" />}
            sub="Everything you've done, in your own words. Keep one CV per kind of job; each job's tailored CV is rewritten from the one it picks."
          />
        </div>
        <div className="flex items-center gap-4">
          {saved && <span className="text-[13.5px] text-green-primary">Saved</span>}
          {editing && save}
          {editing ? (
            <Button type="button" variant="ghost" size="medium" onClick={() => setMode(null)} data-tour="done-cv">
              Done
            </Button>
          ) : (
            <Button type="button" size="medium" onClick={() => setMode("edit")} data-tour="edit-cv">
              Edit CV
            </Button>
          )}
        </div>
      </header>

      <div className="rise -mb-6" style={stagger(1)}>
        <CvTabs cvs={loaderData.cvs} current={current} />
      </div>

      {!editing && (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-12">
          <aside className="flex flex-col gap-5 lg:sticky lg:top-16 lg:self-start">
            <CvPreview cv={data} width={380} filename={`${loaderData.person.name || "CV"} - CV.pdf`} />
            <PdfButton cv={data} filename={`${loaderData.person.name || "CV"} - CV.pdf`} />
            <DesignPicker value={design} onChange={chooseDesign} />
            <AtsChecks cv={savedData} saved={loaderData.ats} />
            <SideBlock title="What's in it">
              <div className="flex flex-col gap-2">
                <SideRow label="Roles" value={cv.experience.length} />
                <SideRow label="Education" value={cv.education.length} />
                <SideRow
                  label="Projects"
                  note={cv.projects.some((p) => p.optional) ? `${cv.projects.filter((p) => p.optional).length} in reserve` : undefined}
                  value={cv.projects.length}
                />
                <SideRow label="Skills" value={cv.skills.reduce((n, g) => n + g.items.length, 0)} />
                <SideRow label="Answers for tailoring" value={cv.confirmed.length} />
              </div>
            </SideBlock>
          </aside>

          <div className="flex min-w-0 flex-col gap-10">
            <JevCvSection score={loaderData.jev.score} stale={loaderData.jev.stale} />
            <PageSection id="tailored" title="Tailored CVs" description={`The latest for each job${loaderData.tailored.length ? ` · ${loaderData.tailored.length} in total` : ""}.`}>
              <TailoredCvList cards={loaderData.tailored} />
            </PageSection>
            <PageSection id="roles" title="Tailor to a role" description="No job description needed: just the job title.">
              <RoleCvs roles={loaderData.roles} />
            </PageSection>
          </div>
        </div>
      )}

      {editing && (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr] xl:grid-cols-[200px_minmax(0,1fr)_300px]">
          <aside className="hidden lg:block">
            <SettingsNav items={CV_SECTIONS.map((s) => ({ href: `#${s.id}`, label: s.title }))} />
          </aside>
          <main className="flex flex-col gap-12">
            <CvEditor
              value={cv}
              onChange={(patch) => {
                setCv((current) => ({ ...current, ...patch }));
                setDirty(true);
              }}
            />
          </main>
          <aside className="flex flex-col gap-3 lg:col-start-2 xl:sticky xl:top-16 xl:col-start-3 xl:row-start-1 xl:self-start">
            <p className="text-[14px] font-medium text-text-primary">Preview</p>
            <CvPreview cv={data} width={300} filename={`${loaderData.person.name || "CV"} - CV.pdf`} />
            <div className="mt-3">
              <AtsChecks cv={savedData} saved={loaderData.ats} stale={dirty} />
            </div>
          </aside>
        </div>
      )}

      {dirty && (
        <UnsavedBar
          busy={saving}
          onDiscard={() => {
            setCv(loaderData.cv);
            setDirty(false);
          }}
        >
          {save}
        </UnsavedBar>
      )}
      <UnsavedDialog
        dirty={dirty}
        leaving={({ currentLocation, nextLocation }) =>
          nextLocation.pathname !== currentLocation.pathname || !new URLSearchParams(nextLocation.search).has("edit")
        }
        onSave={() => {
          saveFetcher.submit({ cv: JSON.stringify(cv) }, { method: "post" });
          setDirty(false);
        }}
        onDiscard={() => {
          setCv(loaderData.cv);
          setDirty(false);
        }}
      />
    </Form>
  );
}
