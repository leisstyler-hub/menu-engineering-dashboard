import { validateExperienceChange } from "../../src/features/ssmt/ssmtAudit.js";
import { test, expect } from "@playwright/test";
const item = {
  id: "source-item",
  label: "Smash Burger",
  name: "Smash Burger",
  fohColumn: "R FBB | GRILL | SMASH BURGER ENT BF",
  description: "Beef burger",
  mrn: "00083821.10",
  modifierGroups: ["bread"],
  seaPrice: 0,
  areaPrices: { SEA: 0 },
  dietaryPreference: "Vegetarian",
  calories: "540",
  lockedForCentric: false,
};
const source = {
  id: "source",
  name: "Source Menu",
  type: "Core",
  phase: "IT complete",
  fixyDesignation: "GRILL",
  items: [item],
};
const target = {
  id: "target",
  name: "Target Menu",
  type: "Core",
  phase: "Culinary draft",
  items: [],
};
const workspace = () => ({
  menus: structuredClone([source, target]),
  modifierGroups: [
    {
      id: "bread",
      name: "Bread",
      alias: "BREADS",
      modifierType: "Force",
      minQty: "1",
      maxQty: "1",
      choices: [{ id: "bun", label: "Bun", mrn: "00042", price: 0 }],
    },
  ],
  priceBook: [],
  priceBookArchives: [],
  deletedMenuKeys: [],
  modifierClipboardSlots: [],
  seedMenuTypeCorrectionsApplied: true,
  selectedMenuId: "target",
});
async function isolated(
  page,
  {
    role = "Chef",
    tyler = false,
    workflowFixtures = false,
    stationSideFixtures = false,
    dietaryFixtures = false,
    conflict = false,
    failLoad = false,
    extraGroups = false,
    missingFixy = false,
    leadingDivider = false,
    chiang = false,
    duplicateTarget = false,
    sourceWithoutFixy = false,
    lockedSource = false,
    culinaryDraftSource = false,
    alphabeticalFixtures = false,
    reviewSource = false,
    expiredPromotion = false,
    experienceLanding = false,
    mrnDraft = false,
    reviewSections = false,
    selectorGroups = false,
    categoryFixtures = false,
    timedAutosave = false,
    presence = false,
  } = {},
) {
  let shared = workspace();
  let signedIn = false;
  if (selectorGroups) shared.menus.push(
    {...structuredClone(source), id:"z-review", name:"Zebra review", phase:"Experience review"},
    {...structuredClone(source), id:"a-review", name:"apple review", phase:"Experience review"},
    {...structuredClone(source), id:"a-menu", name:"alpha menu"},
  );
  if (mrnDraft) { shared.menus[1].items = [{...structuredClone(item),id:"draft-match",label:"Draft dish",fohColumn:"",description:"Draft description",modifierGroups:[],additionalSubmenuIds:[]}]; shared.menus[1].flags = [{id:"draft-flag",itemId:"draft-match",itemName:"Draft dish",reason:"Description correction",note:"Keep this flag",createdAt:"2026-11-05T17:00:00Z"}]; }
  if (expiredPromotion) Object.assign(shared.menus[0], {type:"Promotion", activeEnd:"2020-01-01", hidden:false});
  if (missingFixy) shared.menus[0].items.push({ ...structuredClone(item), id: "missing-fixy", label: "Missing Code Dish", name: "Missing Code Dish", fohColumn: "", mrn: "00999" });
  if(workflowFixtures) shared.menus[1]={...shared.menus[1],fixyDesignation:"TARGET",items:[
    {...structuredClone(item),id:"new1",name:"NEW FISH",label:"NEW FISH",mrn:"",fohColumn:"",modifierGroups:[]},
    {...structuredClone(item),id:"new2",name:"NEW BAKED",label:"NEW BAKED",mrn:"",fohColumn:"",modifierGroups:[]},
    {...structuredClone(item),id:"side1",name:"CHIPS",label:"CHIPS",mrn:"000111.10",fohColumn:"R FSX | TARGET | CHIPS SNK",dietaryPreference:"Vegan",modifierGroups:[]},
    {...structuredClone(item),id:"side2",name:"FRIES",label:"FRIES",mrn:"000222.10",fohColumn:"R FFF | TARGET | FRIES SNK",dietaryPreference:"Vegetarian",modifierGroups:[]},
  ]};
  if(stationSideFixtures) shared.menus[1]={...shared.menus[1],type:"New Unit Openings",stations:[{id:"grill",name:"Grill",fixyDesignation:"GRILL",globalMenus:[]}],items:[
    {...structuredClone(item),id:"parent",label:"PARENT",modifierGroups:[]},
    {...structuredClone(item),id:"unassigned-side",label:"UNASSIGNED SIDE",secondaryCategory:"Side",fohColumn:"",modifierGroups:[],mrn:"0001.10"},
    {...structuredClone(item),id:"grill-side",label:"GRILL SIDE",secondaryCategory:"Side",stationId:"grill",modifierGroups:[]},
    {...structuredClone(item),id:"week-side",label:"WEEK TWO SIDE",secondaryCategory:"Side",weeks:[2],modifierGroups:[]}
  ]};
  if (extraGroups) {
    shared.modifierGroups.push({
      id: "cheese",
      name: "Cheese",
      alias: "CHEESE",
      modifierType: "Addition",
      choices: [{ id: "cheddar", label: "Cheddar", mrn: "00099", price: 0 }],
    });
    shared.menus[0].items[0].modifierGroups.push("cheese");
  }
  if (chiang) {
    shared.menus[0].name = "AMZ: Chiang Mai";
    shared.menus[0].items = [
      { id: "section", recordType: "divider", dividerKind: "submenu", name: "Desserts", modifierGroups: [] },
      { ...structuredClone(item), id: "banana", label: "THAI BANANA PANCAKE", name: "THAI BANANA PANCAKE", mrn: "000123.10", fohColumn: "R FSO | CHIANG MAI | Thai Banana Pancake SNK ", seaPrice: "$3.85", modifierGroups: ["N/A"] },
      { ...structuredClone(item), id: "mango", label: "MANGO STICKY RICE", name: "MANGO STICKY RICE", mrn: "000124.10", fohColumn: "R FSO | CHIANG MAI | Mango Sticky Rice SNK ", seaPrice: "$3.85", modifierGroups: ["N/A"] },
      { ...structuredClone(item), id: "broken", label: "BROKEN SOURCE DISH", name: "BROKEN SOURCE DISH", mrn: "000125.10", modifierGroups: ["Missing sauce"] },
    ];
  }
  if (duplicateTarget) shared.menus[1].items = [{ ...structuredClone(shared.menus[0].items.find(i => i.id === "banana")), id: "existing-banana" }];
  if (sourceWithoutFixy) shared.menus[0].items[0].fohColumn = "";
  if (leadingDivider) shared.menus[0].items.unshift({id:"section-first",recordType:"divider",dividerKind:"submenu",name:"Grill section",modifierGroups:[]});
  if (lockedSource) shared.menus[0].items[0].lockedForCentric = true;
  if (culinaryDraftSource) shared.menus[0].phase = "Culinary draft";
  if (alphabeticalFixtures) {
    shared.menus.push({ ...structuredClone(source), id: "alpha-menu", name: "alpha menu", items: [{ ...structuredClone(item), id: "z-item", label: "Zebra" }, { ...structuredClone(item), id: "a-item", label: "apple" }] });
  }
  if (reviewSource) { shared.menus[0].phase = "Experience review"; shared.menus[0].items[0].lockedForCentric = true; }
  if (dietaryFixtures) shared.menus[0].items.push(
    { ...structuredClone(item), id: "vegan", label: "Vegan Dish", dietaryPreference: "Vegan" },
    { ...structuredClone(item), id: "unset", label: "Unset Dish", dietaryPreference: "" },
  );
  if (reviewSections) shared.menus[0].items = [
    structuredClone(item),
    {id:"lunch",recordType:"divider",dividerKind:"submenu",title:"Lunch"},
    {id:"mains",recordType:"divider",dividerKind:"category",title:"Mains"},
    {...structuredClone(item),id:"soup",label:"Soup",mrn:"00001.00"},
    {id:"empty",recordType:"divider",dividerKind:"category",title:"Coming soon"},
    {id:"dinner",recordType:"divider",dividerKind:"submenu",title:"Dinner"},
  ];
  if (categoryFixtures) {
    shared.priceBook = [
      {id:"price-1-base-burger-w-side",category:"Base Burger w/ side",selectorLabel:"$11.25 - Base Burger w/ side",areas:{SEA:"11.25"}},
      {id:"price-guide-2026-row-46",category:"Brunch Burger",selectorLabel:"$9.20 - Brunch Burger",areas:{SEA:"9.20"}},
      {id:"price-guide-2026-row-40",category:"Chicken Chesapeake Sandwich",selectorLabel:"$9.20 - Chicken Chesapeake Sandwich",areas:{SEA:"9.20"}},
      {id:"price-guide-2026-row-82",category:"Deli Sandwich - Meat  No Side",selectorLabel:"$9.20 - Deli Sandwich - Meat  No Side",areas:{SEA:"9.20"}},
    ];
    shared.plannedPriceBook = {effectiveDate:"",priceBook:structuredClone(shared.priceBook)};
    shared.menus[1].items = [
      {...structuredClone(item),id:"linked",label:"Legacy linked dish",fohColumn:"",priceSelectorId:"price-guide-2026-row-46"},
      {...structuredClone(item),id:"unlinked",label:"Unlinked dish",fohColumn:"",priceSelectorId:""},
    ];
    shared.modifierGroups[0].choices[0].priceSelectorId = "price-guide-2026-row-40";
  }
  const saves = [];
  const member = {
    presenceEnabled:presence,
    id: "test-user",
    name: "Test Chef",
    email: tyler ? "tyler.leiss@compass-usa.com" : "chef@example.test",
    role,
    isAdmin: role === "Chef",
  };
  await page.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.ticketOpens = [];
    window.open = (url, target, features) => {window.ticketOpens.push({url, target, features});return null;};
  });
  // Never let any storage request escape the test.
  await page.route("**/api/storage/records**", (r) =>
    r.fulfill({
      status: 500,
      json: {
        ok: false,
        message: "Legacy writes forbidden in isolated account test",
      },
    }),
  );
  await page.route("**/api/smartsheet/records**", (r) =>
    r.fulfill({ json: { ok: true, records: [] } }),
  );
  await page.route("**/api/ssmt**", async (r) => {
    const req = r.request(),
      body = req.method() === "POST" ? req.postDataJSON() : null;
    const action =
      body?.action || new URL(req.url()).searchParams.get("action");
    if (action === "status")
      return r.fulfill({ json: { ok: true, enabled: true } });
    if (action === "calendar")
      return r.fulfill({ json: { ok: true, menus: [] } });
    if (action === "session" && timedAutosave && signedIn) return r.fulfill({ json: { ok: true, member } });
    if (action === "session")
      return r.fulfill({
        status: 401,
        json: { ok: false, message: "Sign in to SSMT." },
      });
    if (action === "login") { signedIn = true; return r.fulfill({ json: { ok: true, member } }); }
    if (action === "members") return r.fulfill({ json: { ok: true, members: [
      { user_id: "one", email: "chef@example.test", display_name: "Test Chef", work_role: "Chef", is_admin: true, active: true, last_sign_in_at: "2026-10-21T04:00:00Z" },
      { user_id: "two", email: "new@example.test", work_role: "IT", is_admin: false, active: true, last_sign_in_at: null },
    ] } });
    if (action === "workspace")
      return r.fulfill({
        status: failLoad ? 503 : 200,
        json: failLoad
          ? { ok: false, message: "Unavailable" }
          : { ok: true, workspace: shared, revision: "rev-1" },
      });
    if (action === "save") {
      if (role === "Experience") {
        const denied = validateExperienceChange(shared, body.workspace);
        if (denied)
          return r.fulfill({
            status: 403,
            json: { ok: false, message: denied },
          });
      }
      saves.push(body);
      if (!conflict) shared = body.workspace;
      return r.fulfill({
        status: conflict ? 409 : 200,
        json: conflict
          ? {
              ok: false,
              message:
                "The shared workspace changed. Reload and reconcile your draft before saving.",
            }
          : { ok: true, revision: "rev-2" },
      });
    }
    if (action === "presence") return r.fulfill({json:{ok:true,enabled:presence,peers:presence?[{userId:'peer',sessionId:'peer-tab',name:'Alex Example',screen:'editor',menuId:'source',field:'Description',activity:'editing',updatedAt:new Date().toISOString()}]:[]}});
    if (action === "history")
      return r.fulfill({
        json: {
          ok: true,
          entries: [
            {
              id: 1,
              created_at: "2026-10-20T21:00:00Z",
              actor_name: "Test Chef",
              actor_email: "chef@example.test",
              events: [
                {
                  entityId: "item/test",
                  kind: "item",
                  label: "Smash Burger",
                  action: "edited",
                  changes: { description: { before: "Old", after: "New" } },
                },
              ],
            },
          ],
        },
      });
    return r.fulfill({
      status: 400,
      json: { ok: false, message: `Unexpected isolated action ${action}` },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /open ssmt/i }).click();
  await expect(
    page.getByRole("heading", { name: "SSMT Sign in" }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("chef@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("a private test password");
  await page
    .getByRole("button", { name: "Sign in to SSMT", exact: true })
    .click();
  if (role === "Experience" && !experienceLanding && !failLoad) await page.locator('[data-menu-name="Source Menu"]').click();
  return { saves, getWorkspace: () => shared, switchRole: (next) => { role = next; member.role = next; } };
}
async function openTarget(page) {
  await page
    .getByRole("button", { name: "Menu Selector / New Menu", exact: true })
    .click();
  await page.locator('[data-menu-name="Target Menu"]').click();
}

test("admin Settings shows users and last sign-in; non-admins have no entry", async ({ page }) => {
  await isolated(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "User administration", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Manage access" });
  await expect(panel.getByText("Last sign-in:", { exact: false }).first()).toBeVisible();
  await expect(panel.getByText("Never signed in", { exact: false })).toBeVisible();
  await expect(panel.getByText(/Last sign-in:.*2026/)).toBeVisible();
  await expect(panel.getByText("chef@example.test", { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: "C:/Users/leiss/.buzz/WORK_LOGS/SSMT_USER_ADMIN_2026_10_20.png" });
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await isolated(page, { role: "Experience" });
  await expect(page.getByRole("button", { name: "Manage access", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "User administration", exact: true })).toHaveCount(0);
});

test("item import excludes unfinished menus and flags missing source FIXY before selection", async ({ page }) => {
  await isolated(page, { missingFixy: true });
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("MFP DAY");
  await page.getByRole("button", { name: "Add from Menu", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add from Menu" });
  await expect(panel.getByLabel("Source menu").locator('option[value="target"]')).toHaveCount(0);
  await panel.getByLabel("Source menu").selectOption("source");
  await expect(panel.getByText("Smash Burger", { exact: false }).first()).toBeVisible();
  await expect(panel.getByText("Source FIXY missing or malformed.", { exact: false })).toBeVisible();
  const missingCode = panel.getByLabel("Import Missing Code Dish", { exact: true });
  await missingCode.focus();
  await missingCode.press("Space");
  await expect(missingCode).toBeChecked();
  await panel.getByRole("button", { name: "Preview copies" }).click();
  await expect(panel.getByRole("alert")).toContainText("Source FIXY missing or malformed");
  await panel.getByRole("button", { name: "Select ready items" }).click();
  await panel.getByRole("button", { name: "Preview copies" }).click();
  await expect(panel.getByRole("heading", { name: "Review before applying" })).toBeVisible();
  await expect(panel.getByText("1 items / 1", { exact: false })).toBeVisible();
  await page.screenshot({ path: "C:/Users/leiss/.buzz/WORK_LOGS/SSMT_IMPORT_PREFLIGHT_2026_10_20.png" });
});
test("accounts gate only SSMT and imports independent items, prices and modifiers", async ({
  page,
}) => {
  const fixture = await isolated(page);
  await openTarget(page);
  await page
    .getByRole("button", { name: "Generate FIXY", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("designation");
  await page
    .getByLabel("Menu FIXY designation", { exact: true })
    .fill("MFP DAY");
  await page
    .getByRole("button", { name: "Generate FIXY", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("zero items");
  await page
    .getByRole("button", { name: "Add from Menu", exact: true })
    .click();
  let dialog = page.getByRole("dialog", { name: "Add from Menu", exact: true });
  await dialog.getByLabel("Source menu").selectOption("source");
  await dialog.getByRole("button", { name: "Select ready items" }).click();
  await dialog.getByRole("button", { name: "Preview copies" }).click();
  await expect(dialog).toContainText("R FBB | MFP DAY | SMASH BURGER ENT BF");
  await dialog.getByRole("button", { name: "Apply copies" }).click();
  await expect(
    page.getByLabel("Fixy for Smash Burger", { exact: true }),
  ).toHaveValue("R FBB | MFP DAY | SMASH BURGER ENT BF");
  await page
    .getByRole("button", { name: "Save SSMT workspace", exact: true })
    .click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  const saved = fixture.getWorkspace();
  const imported = saved.menus.find((m) => m.id === "target").items[0];
  expect(imported.mrn).toBe("00083821.10");
  expect(imported.seaPrice).toBe(0);
  expect(imported.modifierGroups[0]).not.toBe("bread");
  expect(saved.menus[0].items[0].fohColumn).toBe(item.fohColumn);
  await page
    .getByRole("button", { name: "SSMT Change Log", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "SSMT Change Log" }),
  ).toContainText("Test Chef");
});
test("FIXY preview requires explicit facts and applies only after confirmation", async ({
  page,
}) => {
  await isolated(page, { sourceWithoutFixy: true });
  await page
    .getByRole("button", { name: "Menu Selector / New Menu", exact: true })
    .click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page
    .getByRole("button", { name: "Generate FIXY", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Generate FIXY",
    exact: true,
  });
  await dialog.getByRole("button", { name: "Preview FIXY" }).click();
  await expect(dialog.getByRole("alert")).toContainText("food type");
  await dialog.getByLabel("Food type", { exact: true }).selectOption("FBB");
  await dialog.getByLabel("Serving role", { exact: true }).selectOption("ENT");
  await dialog.getByLabel("Protein", { exact: true }).selectOption("BEF");
  await dialog.getByRole("button", { name: "Preview FIXY" }).click();
  await expect(dialog).toContainText("R FBB | GRILL | SMASH BURGER ENT BEF");
  await dialog.getByRole("button", { name: "Apply FIXY" }).click();
  await expect(dialog).toHaveCount(0);
});
test("modifier loader uses group names and preserves all saved data without alias controls", async ({
  page,
}) => {
  const fixture = await isolated(page);
  const before = structuredClone(fixture.getWorkspace());
  await openTarget(page);
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: /View modifiers Mods \(0\)/ }).click();
  await page
    .getByRole("button", { name: "Load Modifier Groups", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Load Modifier Groups",
    exact: true,
  });
  await dialog.getByLabel("Search group name").fill("Bread");
  await dialog.getByLabel("Search group name").fill("BREADS");
  await expect(dialog.getByText("Source Menu / Smash Burger", { exact: false })).toHaveCount(0);
  await dialog.getByLabel("Search group name").fill("Bread");
  await expect(dialog).not.toContainText("BREADS");
  await expect(dialog).toContainText("Source Menu / Smash Burger");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("button", { name: "Preview copies" }).click();
  await dialog.getByRole("button", { name: "Apply copies" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Modifier detail" })
      .getByLabel("Modifier group name", { exact: true }),
  ).toHaveValue("Bread");
  await expect(page.getByLabel(/Shared alias for/)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  const after = fixture.getWorkspace();
  expect(after.modifierGroups.find(g => g.id === "bread")).toEqual(before.modifierGroups[0]);
  expect(after.menus[0]).toEqual(before.menus[0]);
  expect(after.priceBook).toEqual(before.priceBook);
  expect(after.modifierGroups).toHaveLength(2);
  expect(after.menus[1].items).toHaveLength(1);
});
test("Experience only sees descriptions/handoff and a failed shared load cannot save", async ({
  page,
}) => {
  const fixture = await isolated(page, { role: "Experience", failLoad: true });
  await expect(
    page.getByText(
      "Reconnecting to your shared workspace",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save SSMT workspace", exact: true }),
  ).toHaveCount(0);
  expect(fixture.saves).toHaveLength(0);
});
test("a conflicting save preserves the draft and prevents a retry overwrite", async ({
  page,
}) => {
  const fixture = await isolated(page, { conflict: true });
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("GRILL");
  await page
    .getByRole("button", { name: "Save SSMT workspace", exact: true })
    .click();
  await expect(page.getByTestId("ssmt-workspace-sync")).toContainText(
    "Reload and reconcile",
  );
  await page
    .getByRole("button", { name: "Save SSMT workspace", exact: true })
    .click();
  expect(fixture.saves).toHaveLength(1);
  await expect(
    page.getByLabel("Menu FIXY designation", { exact: true }),
  ).toHaveValue("GRILL");
});

test("Experience description edits save without granting wider controls", async ({
  page,
}) => {
  const fixture = await isolated(page, { role: "Experience" });
  await page.getByLabel("Experience menu").selectOption("source");
  await page
    .getByLabel("Description for Smash Burger")
    .fill("Reviewed description");
  await expect(
    page.getByRole("button", { name: "Manage access", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add item", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Save SSMT workspace", exact: true })
    .click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  expect(fixture.getWorkspace().menus[0].items[0].description).toBe(
    "Reviewed description",
  );
});

test("public home keeps a read-only calendar while SSMT accounts are enabled", async ({
  page,
}) => {
  const now = new Date(2026,9,26,12),
    date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  await page.clock.setFixedTime(now);
  await page.route("**/api/ssmt**", (r) => {
    const action = new URL(r.request().url()).searchParams.get("action");
    return r.fulfill({
      json:
        action === "status"
          ? { ok: true, enabled: true }
          : {
              ok: true,
              menus: [
                {
                  id: "public-promo",
                  name: "Public Promotion",
                  type: "Promotion",
                  phase: "Culinary draft",
                  activeStart: date,
                  activeEnd: date,
                },
              ],
            },
    });
  });
  await page.goto("/");
  const calendar = page.getByTestId("landing-promotion-calendar");
  if (![0, 6].includes(now.getDay()))
    await expect(
      calendar.getByText("Public Promotion", { exact: true }),
    ).toBeVisible();
  await expect(
    calendar.getByRole("button", { name: "Public Promotion", exact: true }),
  ).toHaveCount(1);
  const publicTrigger=calendar.getByRole('button',{name:'Public Promotion',exact:true});
  // Background scrolling intentionally dismisses previews; settle the viewport first.
  await publicTrigger.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
  await expect(publicTrigger).toBeInViewport();
  await publicTrigger.click();
  await expect(page.getByRole('dialog',{name:'Public Promotion preview'})).toBeVisible();
  await expect(page.getByRole("heading", { name: "SSMT Sign in" })).toHaveCount(
    0,
  );
});

test("SSMT account controls and import preview stay contained on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await isolated(page);
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("GRILL");
  await page
    .getByRole("button", { name: "Add from Menu", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add from Menu",
    exact: true,
  });
  await dialog.getByLabel("Source menu").selectOption("source");
  await dialog.getByRole("button", { name: "Select ready items" }).click();
  await dialog.getByRole("button", { name: "Preview copies" }).click();
  await expect(dialog).toContainText("R FBB | GRILL | SMASH BURGER ENT BF");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: ".scratch/SSMT_IMPORT_PREVIEW_PHONE.png",
    fullPage: false,
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("modifier selections survive typing a different group name", async ({
  page,
}) => {
  await isolated(page, { extraGroups: true });
  await openTarget(page);
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: /View modifiers Mods \(0\)/ }).click();
  await page
    .getByRole("button", { name: "Load Modifier Groups", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Load Modifier Groups",
    exact: true,
  });
  await dialog.getByLabel("Search group name").fill("Bread");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByLabel("Search group name").fill("CHEESE");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("button", { name: "Preview copies" }).click();
  await expect(dialog).toContainText("2 independent modifier groups");
  await dialog.getByRole("button", { name: "Apply copies" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Modifier detail" })
      .getByLabel("Modifier group name", { exact: true }),
  ).toHaveCount(2);
});


test("Chiang Mai picker hides sections, preflights real links and imports N/A desserts", async ({ page }) => {
  const fixture = await isolated(page, { chiang: true });
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("CHAING MAI");
  await page.getByRole("button", { name: "Add from Menu", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add from Menu", exact: true });
  await panel.getByLabel("Source menu").selectOption("source");
  await expect(panel).not.toContainText("FIXY missing");
  await expect(panel.getByRole("checkbox")).toHaveCount(4);
  await panel.getByLabel("Import BROKEN SOURCE DISH", { exact: true }).check();
  await expect(panel).toContainText("1 selected / 0 ready / 1 need source corrections");
  await panel.getByRole("button", { name: "Preview copies" }).click();
  await expect(panel.getByRole("alert")).toContainText("Missing sauce");
  await expect(panel.getByRole("button", { name: "Apply copies" })).toHaveCount(0);
  expect(fixture.saves).toHaveLength(0);
  await panel.getByLabel("Import BROKEN SOURCE DISH", { exact: true }).uncheck();
  await expect(panel).toContainText("Missing sauce");
  await expect(panel).toContainText("3 items");
  await panel.getByLabel("Search items").fill("BANANA");
  await expect(panel.getByLabel("Import MANGO STICKY RICE", { exact: true })).toHaveCount(0);
  await panel.getByLabel("Search items").fill("");
  await panel.getByRole("button", { name: "Select ready items" }).click();
  await expect(panel.getByLabel("Import THAI BANANA PANCAKE", { exact: true })).toBeChecked();
  await expect(panel.getByLabel("Import MANGO STICKY RICE", { exact: true })).toBeChecked();
  await page.screenshot({ path: "C:/Users/leiss/.buzz/WORK_LOGS/SSMT_CHIANG_PICKER_2026_10_20.png" });
  await panel.getByRole("button", { name: "Preview copies" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel).toContainText("2 items / 0 independent modifier groups");
  await expect(panel).toContainText("R FSO | CHAING MAI | Thai Banana Pancake SNK");
  await panel.getByRole("button", { name: "Apply copies" }).click();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  const saved = fixture.getWorkspace(), destination = saved.menus.find(m => m.id === "target");
  expect(destination.items).toHaveLength(2);
  expect(destination.items[0].mrn).toBe("000123.10");
  expect(destination.items[0].seaPrice).toBe("$3.85");
  expect(destination.items[0].modifierGroups).toEqual([]);
  expect(saved.menus[0].items[1].modifierGroups).toEqual(["N/A"]);
  expect(saved.menus[0].items[1].fohColumn).toBe("R FSO | CHIANG MAI | Thai Banana Pancake SNK ");
});

test("item selection survives search and discloses duplicate skips before applying", async ({ page }) => {
  const fixture = await isolated(page, { chiang: true, duplicateTarget: true });
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("DESTINATION");
  await page.getByRole("button", { name: "Add from Menu", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add from Menu", exact: true });
  await panel.getByLabel("Source menu").selectOption("source");
  await panel.getByLabel("Import THAI BANANA PANCAKE", { exact: true }).check();
  await panel.getByLabel("Search items").fill("MANGO");
  const mango = panel.getByLabel("Import MANGO STICKY RICE", { exact: true });
  await mango.focus();
  await mango.press("Space");
  await panel.getByLabel("Search items").fill("");
  await expect(panel.getByLabel("Import THAI BANANA PANCAKE", { exact: true })).toBeChecked();
  await expect(mango).toBeChecked();
  await expect(panel).toContainText("2 selected / 1 ready / 0 need source corrections / 1 duplicates skipped");
  await expect(panel).toContainText("Skipped duplicates: THAI BANANA PANCAKE");
  await panel.getByRole("button", { name: "Preview copies" }).click();
  await expect(panel).toContainText("1 items / 0 independent modifier groups");
  await panel.getByRole("button", { name: "Apply copies" }).click();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  expect(fixture.getWorkspace().menus.find(m => m.id === "target").items).toHaveLength(2);
});


test("SSMT change log and primary navigation are prominent and identify the active view", async ({ page }) => {
  await isolated(page);
  const history = page.getByRole("button", { name: "SSMT Change Log", exact: true });
  await expect(history).toBeVisible();
  expect((await history.boundingBox()).height).toBeGreaterThanOrEqual(32);
  await history.click();
  await expect(page.getByRole("dialog", { name: "SSMT Change Log", exact: true })).toContainText("Saved changes only");
  await page.getByRole("dialog", { name: "SSMT Change Log", exact: true }).getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("button", { name: "SSMT Start", exact: true })).toHaveCount(0);
  for (const label of ["Pricing Structure", "Menu Selector / New Menu"]) {
    const control=page.getByRole("button", { name: label, exact: true });
    const box=await control.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(32);
    expect(box.width).toBeGreaterThanOrEqual(110);
    await control.click();
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Back to SSMT", exact: true }).click();
  }
  await page.screenshot({path:"C:/Users/leiss/.buzz/WORK_LOGS/SSMT_PROMINENT_CONTROLS_2026_10_20.png"});
});


test('modifier type switches preserve entered group and choice values after save', async ({page}) => {
 const fixture=await isolated(page);await openTarget(page);
 await page.getByRole('button',{name:'Add item',exact:true}).click();
 await page.getByRole('button',{name:/View modifiers Mods \(0\)/}).click();
 const dialog=page.getByRole('dialog',{name:'Modifier detail',exact:true});
 await dialog.getByRole('button',{name:'Add modifier group',exact:true}).click();
 await dialog.getByLabel('Modifier group name').fill('keep my group');
 await dialog.getByLabel('Minimum selections').fill('1');
 await dialog.getByLabel('Maximum selections').fill('7');
 await dialog.getByLabel('Modifier MRN').fill('000123.70');
 for(const type of ['Remove','Custom','Force','Addition']) {
  await dialog.getByLabel('Modifier group type').selectOption(type);
  await expect(dialog.getByLabel('Modifier group name')).toHaveValue('keep my group');
  await expect(dialog.getByLabel('Minimum selections')).toHaveValue('1');
  await expect(dialog.getByLabel('Maximum selections')).toHaveValue('7');
  await expect(dialog.getByLabel('Modifier MRN')).toHaveValue('000123.70');
 }
 await dialog.getByRole('button',{name:'Save modifiers',exact:true}).click();
 await expect.poll(()=>fixture.saves.length).toBeGreaterThan(0);
 expect(fixture.getWorkspace().modifierGroups.at(-1)).toMatchObject({name:'keep my group',minQty:'1',maxQty:'7',choices:[{mrn:'000123.70',price:'0.00'}]});
});


test("FIXY excludes coded items and hides the single NEW choice", async ({ page }) => {
  await isolated(page, { missingFixy: true });
  await page.getByRole('button', { name: 'Menu Selector / New Menu', exact: true }).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole('button', { name: 'Generate FIXY', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Generate FIXY', exact: true });
  await expect(dialog.getByLabel('FIXY item').locator('option')).toHaveText(['Missing Code Dish']);
  await expect(dialog.getByText('Approved completed-menu candidates', { exact: true })).toHaveCount(0);
});

test("locked item explains why loading modifier groups is disabled", async ({ page }) => {
  await isolated(page, { lockedSource: true });
  await page.getByRole('button', { name: 'Menu Selector / New Menu', exact: true }).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole('button', { name: /View modifiers/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifier detail', exact: true });
  await expect(dialog.getByRole('button', { name: 'Load Modifier Groups', exact: true })).toBeDisabled();
  await expect(dialog).toContainText('Item locked');
  await expect(dialog.getByRole('button', { name: 'Load Modifier Groups', exact: true })).toHaveCSS('opacity', '0.6');
});


test("reuse menu and source-item dropdowns are alphabetical", async ({ page }) => {
  await isolated(page, { alphabeticalFixtures: true });
  await openTarget(page);
  await page.getByRole('button', { name: 'Add from Menu', exact: true }).click();
  let panel = page.getByRole('dialog', { name: 'Add from Menu', exact: true });
  const assertSorted = async (locator) => {
    const values = (await locator.locator('option').allTextContents()).slice(1);
    expect(values).toEqual([...values].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })));
  };
  await assertSorted(panel.getByLabel('Source menu', { exact: true }));
  await panel.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  await page.getByRole('button', { name: /View modifiers/ }).click();
  await page.getByRole('button', { name: 'Load Modifier Groups', exact: true }).click();
  panel = page.getByRole('dialog', { name: 'Load Modifier Groups', exact: true });
  await assertSorted(panel.getByLabel('Source menu', { exact: true }));
  await panel.getByLabel('Source menu', { exact: true }).selectOption('alpha-menu');
  await expect(panel.getByLabel('Source item').locator('option')).toHaveText(['All items', 'apple', 'Zebra']);
});

test("autosave uses two-minute ticks despite click-away and continuing edits", async ({ page }) => {
  await page.clock.install();
  const advance = async milliseconds => {
    for (let elapsed = 0; elapsed < milliseconds; elapsed += 1000) {
      await page.clock.runFor(Math.min(1000, milliseconds - elapsed));
      // Let intercepted session/save responses settle before advancing request timeouts.
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };
  const fixture = await isolated(page, { timedAutosave: true });
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.getByRole('button', { name: 'Menu Selector / New Menu', exact: true }).click();
  await page.getByLabel('New menu name', { exact: true }).fill('Isolated autosave menu');
  await page.getByLabel('New menu FIXY designation', { exact: true }).fill('TEST');
  await page.getByRole('button', { name: 'Create menu', exact: true }).click();
  await page.getByRole('heading').first().click();
  await advance(60000);
  expect(fixture.saves).toHaveLength(0);
  // Another edit must not restart the two-minute timer.
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  await advance(61000);
  await expect.poll(() => fixture.saves.length).toBe(1);
  expect(fixture.getWorkspace().menus.find(menu => menu.name === 'Isolated autosave menu').items).toHaveLength(2);
  await advance(120000);
  expect(fixture.saves).toHaveLength(1);
  await page.getByRole('button', { name: 'Delete menu', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete menu', exact: true });
  await dialog.getByLabel(/Retype menu name/i).fill('Isolated autosave menu');
  await dialog.getByRole('button', { name: 'Delete menu', exact: true }).click();
  await page.getByRole('button', { name: 'Save SSMT workspace', exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBe(2);
  expect(fixture.getWorkspace().menus.some(menu => menu.name === 'Isolated autosave menu')).toBe(false);
  expect(fixture.getWorkspace().menus.find(menu => menu.id === 'source').items[0]).toMatchObject(item);
});

test("FIXY generator offers Turkey and applies the TUR protein code", async ({ page }) => {
  await isolated(page, { sourceWithoutFixy: true });
  await page.getByRole("button", { name: "Menu Selector / New Menu", exact: true }).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole("button", { name: "Generate FIXY", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Generate FIXY", exact: true });
  await expect(dialog.getByLabel("Protein", { exact: true }).locator('option[value="TUR"]')).toContainText("Turkey");
  await dialog.getByLabel("Food type", { exact: true }).selectOption("FBB");
  await dialog.getByLabel("Serving role", { exact: true }).selectOption("ENT");
  await dialog.getByLabel("Protein", { exact: true }).selectOption("TUR");
  await dialog.getByRole("button", { name: "Preview FIXY" }).click();
  await expect(dialog).toContainText("R FBB | GRILL | SMASH BURGER ENT TUR");
  await dialog.getByRole("button", { name: "Apply FIXY" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('input[value="R FBB | GRILL | SMASH BURGER ENT TUR"]')).toBeVisible();
});


test("Experience review copies selected details, checks spelling and persists into the Chef menu", async ({ page }) => {
  const fixture = await isolated(page, { role: "Experience" });
  await page.evaluate(() => { window.reviewCopy = ""; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.reviewCopy = text; } } }); });
  await page.getByLabel("Experience menu").selectOption("source");
  const description = page.getByLabel("Description for Smash Burger", { exact: true });
  await expect(description).toHaveAttribute("spellcheck", "true");
  await expect(description).toHaveAttribute("lang", "en-US");
  await expect(page.getByText("Vegetarian", { exact: true })).toBeVisible();
  await expect(page.getByText("540 calories", { exact: true })).toBeVisible();
  await page.getByText("View modifiers (1)", { exact: true }).click();
  await expect(page.getByText("Bun", { exact: true })).toBeVisible();
  const modifierPanel = page.getByTestId("ssmt-experience-modifiers");
  await expect(modifierPanel.getByRole("heading",{name:"Bread",exact:true})).toHaveCSS("font-size","20px");
  expect((await modifierPanel.boundingBox()).width).toBeGreaterThan(900);
  await description.fill("Freshly reviewed burger description");
  await page.screenshot({ path: "../../WORK_LOGS/SSMT_EXPERIENCE_2026_11_04/EXPERIENCE_DESKTOP.png", fullPage: true });
  await page.getByRole("button", { name: "Copy all selected menu" }).click();
  const copied = await page.evaluate(() => window.reviewCopy);
  expect(copied).not.toContain("Source Menu");
  expect(copied).toContain("Freshly reviewed burger description");
  expect(copied).not.toContain("Vegetarian");
  expect(copied).not.toContain("540");
  expect(copied).not.toContain("Bun");
  expect(copied).toBe("Smash Burger\nFreshly reviewed burger description");
  expect(copied).not.toContain("Target Menu");
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  expect(fixture.getWorkspace().menus[0].items[0]).toEqual({ ...item, description: "Freshly reviewed burger description" });
  fixture.switchRole("Chef");
  await page.reload();
  await page.getByRole("button", { name: /open ssmt/i }).click();
  await page.getByLabel("Email", { exact: true }).fill("chef@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a private test password");
  await page.getByRole("button", { name: "Sign in to SSMT", exact: true }).click();
  await page.getByRole("button", { name: /Menu Selector \/ New Menu/ }).click();
  await page.getByRole("button", { name: /Source Menu/ }).first().click();
  await expect(page.locator('textarea').filter({ hasText: "Freshly reviewed burger description" }).first()).toHaveValue("Freshly reviewed burger description");
});


test("Experience handoff saves IT stage and phone copy fallback preserves missing metadata", async ({ page }) => {
  const fixture = await isolated(page, { role: "Experience", reviewSource: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Experience menu").selectOption("source");
  await page.getByRole("button", { name: "Send to IT programming", exact: true }).click();
  const opened = await page.evaluate(()=>window.ticketOpens);
  expect(opened).toHaveLength(1);
  const ticketUrl = new URL(opened[0].url);
  expect(ticketUrl.pathname).toBe("/b/form/efc2cf544e664e50863f21c7b156335a");
  expect(ticketUrl.searchParams.get("Centric Menu Name")).toBe("Core Source Menu - Enterprise");
  expect(ticketUrl.searchParams.get("Please explain further.")).toContain("Source Menu");
  expect(ticketUrl.searchParams.has("Your Email")).toBe(false);
  expect(ticketUrl.searchParams.has("Onsite Contact Name")).toBe(false);
  await expect(page.getByRole("link",{name:"Open IT ticket form",exact:true})).toHaveAttribute("href",opened[0].url);
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBeGreaterThanOrEqual(1);
  expect(fixture.getWorkspace().menus[0].phase).toBe("IT programming");
  expect(fixture.getWorkspace().menus[0].items[0].lockedForCentric).toBe(true);
  await page.getByLabel("Spellcheck descriptions").uncheck();
  await expect(page.getByLabel("Description for Smash Burger", { exact: true })).toHaveAttribute("spellcheck", "false");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("Denied"); } } }));
  await page.getByRole("button", { name: "Copy all selected menu" }).click();
  await expect(page.getByLabel("Selected menu text", { exact: true })).toHaveValue("Smash Burger\nBeef burger");
  await page.screenshot({ path: "../../WORK_LOGS/SSMT_EXPERIENCE_2026_11_04/EXPERIENCE_PHONE.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("Experience menu").selectOption("target");
  await expect(page.getByLabel("Selected menu text", { exact: true })).toHaveCount(0);
});


test("Category options save and modifier header shows exact item MRN", async ({ page }) => {
  const fixture = await isolated(page);
  await openTarget(page);
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  const category = page.getByLabel("Category for NEW ITEM", { exact: true });
  await expect(category).toHaveJSProperty("tagName", "SELECT");
  await expect(category.locator("option")).toHaveText(["", "Food", "Beverage", "Retail"]);
  for (const value of ["Food", "Beverage", "Retail"]) {
    await category.selectOption(value);
    await expect(category).toHaveValue(value);
  }
  await page.getByLabel(/MRN for/).first().fill("00083821.10");
  await page.getByRole("button", { name: /View modifiers Mods/ }).first().click();
  await expect(page.getByTestId("modifier-item-heading")).toHaveText("NEW ITEM MRN: 00083821.10");
  await page.getByRole("button", { name: "Save modifiers", exact: true }).click();
  await expect.poll(() => fixture.getWorkspace().menus[1].items[0]?.category).toBe("Retail");
});

test("Experience flags save and appear in the builder menu", async ({ page }) => {
  const fixture = await isolated(page, { role: "Experience" });
  await page.getByLabel("Experience menu").selectOption("source");
  await page.getByRole("button", { name: "Flag for change", exact: true }).first().click();
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Builder please check this description");
  await page.getByRole("button", { name: "Save flag", exact: true }).click();
  await expect(page.getByRole("button", { name: /Edit or clear flag for Smash Burger/ })).toBeVisible();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.saves.length).toBeGreaterThanOrEqual(1);
  expect(fixture.getWorkspace().menus[0].flags[0].note).toBe("Builder please check this description");
  await page.getByRole("button", { name: /Edit or clear flag for Smash Burger/ }).click();
  await page.getByRole("button", { name: "Edit flag", exact: true }).click();
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Updated correction");
  await page.getByRole("button", { name: "Update flag", exact: true }).click();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.getWorkspace().menus[0].flags[0].note).toBe("Updated correction");
  await page.getByRole("button", { name: /Edit or clear flag for Smash Burger/ }).click();
  await page.getByRole("button", { name: "Clear flag", exact: true }).click();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.getWorkspace().menus[0].flags.length).toBe(0);
  await page.getByRole("button", { name: "Flag for change", exact: true }).first().click();
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Builder please check this description");
  await page.getByRole("button", { name: "Save flag", exact: true }).click();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => fixture.getWorkspace().menus[0].flags.length).toBe(1);

  fixture.switchRole("Chef");
  await page.reload();
  await page.getByRole("button", { name: /open ssmt/i }).click();
  await page.getByLabel("Email", { exact: true }).fill("chef@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a private test password");
  await page.getByRole("button", { name: "Sign in to SSMT", exact: true }).click();
  await page.getByRole("button", { name: /Menu Selector \/ New Menu/ }).click();
  await page.getByRole("button", { name: /Source Menu/ }).first().click();
  await page.getByRole("button", { name: /Edit or clear flag for Smash Burger/ }).click();
  await page.getByRole("button", { name: "Edit flag", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Note", exact: true })).toHaveValue("Builder please check this description");
});


test("Create Record labels distinguish FIXY designation from menu name", async ({ page }) => {
  await isolated(page);
  await page.getByRole("button", { name: "Menu Selector / New Menu", exact: true }).click();
  await expect(page.getByLabel("New menu FIXY designation")).toHaveAttribute("placeholder", "e.g. MFP Test");
  await expect(page.getByLabel("New menu name", { exact: true })).toHaveAttribute("placeholder", "Menu Name");
  await expect(page.getByText("FIXY Designation", { exact: true })).toBeVisible();
});

test("Tyler can inspect Experience review and return with shared edits and exact MRN intact", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const fixture = await isolated(page, { tyler: true });
  await page.getByRole("button", { name: "Menu Selector / New Menu", exact: true }).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  const description = page.getByRole("textbox", { name: "Description", exact: true });
  await description.fill("Updated description for IT");
  const before = fixture.saves.length;
  await page.getByRole("button", { name: "View as Experience", exact: true }).click();
  await expect(page.getByTestId("ssmt-experience-preview")).toBeVisible();
  await expect(page.getByRole("button",{name:"Menu Builder",exact:true})).toHaveCSS("border-top-width","1px");
  await expect(page.getByRole("heading", { name: "SSMT - Experience review", exact: true })).toBeVisible();
  await expect(page.getByText("Vegetarian", { exact: true })).toBeVisible();
  const reviewDescription = page.getByLabel("Description for Smash Burger", { exact: true });
  await expect(reviewDescription).toHaveValue("updated description for it");
  await expect(page.getByText("MRN: 00083821.10", { exact: true })).toBeVisible();
  await page.getByText("View modifiers (1)", { exact: true }).click();
  await expect(page.getByText("Bun", { exact: true })).toBeVisible();
  await reviewDescription.fill("Reviewed from Tyler preview");
  const environment = process.env.PLAYWRIGHT_BASE_URL?.includes("vercel.app") ? "PRODUCTION" : "LOCAL";
  await page.screenshot({ path: `../../WORK_LOGS/SSMT_EXPERIENCE_PREVIEW_${environment}_1440.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Menu Builder", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `../../WORK_LOGS/SSMT_EXPERIENCE_PREVIEW_${environment}_390.png` });
  await page.evaluate(()=>document.documentElement.classList.add("dark"));
  await expect(page.getByRole("region",{name:"Bread modifier group",exact:true}).locator("header")).toHaveCSS("background-color","rgb(46, 26, 71)");
  await page.screenshot({path:`../../WORK_LOGS/SSMT_MODIFIERS_${environment}_DARK_390.png`,fullPage:true});
  await page.evaluate(()=>document.documentElement.classList.remove("dark"));
  await page.getByRole("button", { name: "Menu Builder", exact: true }).click();
  await expect(page.getByTestId("ssmt-experience-preview")).toHaveCount(0);
  await expect(description).toHaveValue("Reviewed from Tyler preview");
  await expect.poll(()=>fixture.getWorkspace().menus[0].items[0].description).toBe("Reviewed from Tyler preview");
  expect(fixture.getWorkspace().menus[0].phase).toBe("IT complete");
});

test("other administrators have no Tyler Experience preview", async ({ page }) => {
  await isolated(page);
  await openTarget(page);
  await expect(page.getByRole("button", { name: "View as Experience", exact: true })).toHaveCount(0);
});

test("IT editor displays the saved dietary name", async ({ page }) => {
  await isolated(page, { role: "IT", dietaryFixtures: true });
  await page.getByRole("button", { name: "Menu Selector / New Menu", exact: true }).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await expect(page.getByLabel("Dietary tag for Smash Burger: Vegetarian")).toHaveText("Vegetarian");
  await expect(page.getByLabel("Dietary tag for Vegan Dish: Vegan")).toHaveText("Vegan");
  await expect(page.locator('[data-testid="ssmt-row-item-unset"] [aria-label^="Dietary tag"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View as Experience", exact: true })).toHaveCount(0);
});


test("save status stays beside the button at matching height and shows confirmed save time", async ({ page }) => {
  const fixture = await isolated(page);
  const status = page.getByTestId("ssmt-workspace-sync");
  const save = page.getByRole("button", { name: "Save SSMT workspace", exact: true });
  await save.click();
  await expect.poll(() => fixture.saves.length).toBe(1);
  await expect(status).toContainText(/Last saved/);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const statusBox = await status.boundingBox();
    const saveBox = await save.boundingBox();
    expect(statusBox.height).toBe(saveBox.height);
    expect(statusBox.y).toBe(saveBox.y);
    expect(statusBox.x + statusBox.width).toBeLessThan(saveBox.x);
    expect(saveBox.x + saveBox.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `../../WORK_LOGS/SSMT_SAVE_STATUS_${process.env.PLAYWRIGHT_BASE_URL?.includes("vercel.app") ? "PRODUCTION" : "LOCAL"}_${width}.png` });
  }
  await page.reload();
  await page.getByRole("button", { name: /open ssmt/i }).click();
  await page.getByLabel("Email", { exact: true }).fill("chef@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a private test password");
  await page.getByRole("button", { name: "Sign in to SSMT", exact: true }).click();
  await expect(status).toContainText(/Last saved/);
});


test("passive exact MRN guide imports explicitly and Experience labels reused items only", async ({ page }) => {
  const fixture = await isolated(page, { tyler: true, mrnDraft: true });
  await openTarget(page);
  await page.getByLabel("Menu FIXY designation", { exact: true }).fill("MFP DAY");
  const mrn = page.getByRole("textbox", {name:/MRN for/}).last();
  await mrn.fill("00083821.10");
  await expect(page.getByText("Existing item found", {exact:true})).toBeVisible();
  expect(fixture.getWorkspace().menus[1].items[0].description).toBe("Draft description");
  await page.getByRole("button", {name:"Import Smash Burger from Source Menu",exact:true}).click();
  let panel = page.getByRole("dialog", {name:"Add from Menu",exact:true});
  await panel.getByRole("button", {name:"Close",exact:true}).click();
  await expect(mrn).toHaveValue("00083821.10");
  await page.getByRole("button", {name:"Import Smash Burger from Source Menu",exact:true}).click();
  panel = page.getByRole("dialog", {name:"Add from Menu",exact:true});
  await panel.getByRole("button", {name:"Preview copies",exact:true}).click();
  await expect(panel).toContainText("Replaces the selected item only after Apply copies");
  await panel.getByRole("button", {name:"Apply copies",exact:true}).click();
  await page.getByRole("button", {name:"Add item",exact:true}).click();
  await page.getByRole("button", {name:"Save SSMT workspace",exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(1);
  const saved = fixture.getWorkspace();
  expect(saved.menus[1].items).toHaveLength(2);
  expect(saved.menus[1].items[0].importSource).toMatchObject({menuId:"source",itemId:"source-item"});
  expect(saved.menus[0].items[0]).toMatchObject(item);
  expect(saved.menus[1].items[0].id).toBe("draft-match");
  expect(saved.menus[1].flags[0].itemId).toBe("draft-match");
  await page.reload();
  await page.getByRole("button", {name:/open ssmt/i}).click();
  await page.getByLabel("Email", {exact:true}).fill("chef@example.test");
  await page.getByLabel("Password", {exact:true}).fill("a private test password");
  await page.getByRole("button", {name:"Sign in to SSMT",exact:true}).click();
  await openTarget(page);
  await page.getByRole("button", {name:"View as Experience",exact:true}).click();
  await expect(page.getByText("No Review Needed", {exact:true})).toHaveCount(1);
  await page.getByRole("button", {name:"Menu Builder",exact:true}).click();
  fixture.switchRole("Experience");
  await page.reload();
  await page.getByRole("button", {name:/open ssmt/i}).click();
  await page.getByLabel("Email", {exact:true}).fill("chef@example.test");
  await page.getByLabel("Password", {exact:true}).fill("a private test password");
  await page.getByRole("button", {name:"Sign in to SSMT",exact:true}).click();
  await page.locator('[data-menu-name="Target Menu"]').click();
  await expect(page.getByText("No Review Needed", {exact:true})).toHaveCount(1);
  await page.getByLabel("Description for Smash Burger", {exact:true}).fill("Changed description needs review");
  await expect(page.getByText("No Review Needed", {exact:true})).toHaveCount(1);
  await page.getByRole("button",{name:"Save SSMT workspace",exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(2);
});


test("auto hibernated promotion offers Restore and preserves its historical dates", async ({page}) => {
  const fixture = await isolated(page, {expiredPromotion:true});
  await page.getByRole("button", {name:"Menu Selector / New Menu",exact:true}).click();
  await page.getByRole("button",{name:"Hibernated menus",exact:true}).click();
  const card = page.locator('[data-menu-name="Source Menu"]').locator('..');
  await expect(card.getByRole("button", {name:"Restore",exact:true})).toBeVisible();
  await card.getByRole("button", {name:"Restore",exact:true}).click();
  await page.getByRole("button",{name:"Close Hibernated menus",exact:true}).click();
  await expect(page.locator('[data-menu-name="Source Menu"]')).toBeVisible();
  await page.getByRole("button", {name:"Save SSMT workspace",exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(1);
  expect(fixture.getWorkspace().menus[0].activeEnd).toBe("2020-01-01");
  await page.reload();
  await page.getByRole("button", {name:/open ssmt/i}).click();
  await page.getByLabel("Email", {exact:true}).fill("chef@example.test");
  await page.getByLabel("Password", {exact:true}).fill("a private test password");
  await page.getByRole("button", {name:"Sign in to SSMT",exact:true}).click();
  await page.getByRole("button", {name:"Menu Selector / New Menu",exact:true}).click();
  await expect(page.locator('[data-menu-name="Source Menu"]')).toBeVisible();
});


test("Experience menu dropdown groups pending reviews first and alphabetizes each group", async ({page}) => {
  const fixture = await isolated(page,{role:"Experience",selectorGroups:true});
  const before = structuredClone(fixture.getWorkspace());
  const selector = page.getByLabel("Experience menu",{exact:true});
  expect(await selector.locator("optgroup").evaluateAll(groups => groups.map(group => group.label))).toEqual(["Experience Review:", "Menus:"]);
  await expect(selector.locator("option")).toHaveText(["apple review", "Zebra review", "alpha menu", "Source Menu", "Target Menu"]);
  await selector.selectOption("z-review");
  await expect(selector).toHaveValue("z-review");
  await expect(page.getByText("Current stage: Experience review",{exact:true})).toBeVisible();
  expect(fixture.getWorkspace()).toEqual(before);
  expect(fixture.saves).toHaveLength(0);
});

test("Experience starts on the shared selector and opens only its review view", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const fixture = await isolated(page, {role:"Experience",experienceLanding:true});
  await expect(page.getByRole("heading",{name:"Menu Selector",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Create menu",exact:true})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Hibernate",exact:true})).toHaveCount(0);
  await page.locator('[data-menu-name="Source Menu"]').click();
  await expect(page.getByRole("heading",{name:"SSMT - Experience review",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Add item",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Back to Menu Selector",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Menu Selector",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Pricing Structure",exact:true}).click();
  await expect(page.getByText("Pricing Structure - view only",{exact:true})).toBeVisible();
  for (const control of await page.locator("fieldset input, fieldset select, fieldset button").all()) await expect(control).toBeDisabled();
  await page.getByRole("button",{name:"Back to SSMT",exact:true}).click();
  await page.getByRole("button",{name:"Menu Selector / New Menu",exact:true}).click();
  await expect(page.getByRole("button",{name:"Create menu",exact:true})).toHaveCount(0);
  expect(fixture.saves).toHaveLength(0);
  const environment = process.env.PLAYWRIGHT_BASE_URL?.includes("vercel.app") ? "PRODUCTION" : "LOCAL";
  await page.screenshot({path:`../../WORK_LOGS/SSMT_EXPERIENCE_SELECTOR_${environment}_390.png`});
});


test("Experience aligned rows retain submenu and divider structure on desktop and phone", async ({page}) => {
  const fixture = await isolated(page,{role:"Experience",reviewSections:true});
  const before = structuredClone(fixture.getWorkspace());
  const lunch = page.getByRole("region",{name:"Lunch",exact:true});
  await expect(lunch.getByRole("heading",{level:2})).toHaveCSS("font-size","20px");
  const divider = lunch.getByRole("heading",{name:"Mains",exact:true});
  await expect(divider).toHaveCSS("font-size","18px");
  await expect(divider.locator("..")).toHaveCSS("border-left-width","6px");
  await expect(lunch.getByLabel("Description for Soup",{exact:true})).toHaveCSS("font-size","16px");
  await expect(page.getByText("Dietary information not available",{exact:true})).toHaveCount(0);
  await expect(lunch).toBeVisible();
  await expect(lunch.getByRole("heading",{name:"Mains",exact:true})).toBeVisible();
  await expect(lunch.getByRole("heading",{name:"Coming soon",exact:true})).toBeVisible();
  await expect(lunch.getByLabel("Description for Soup",{exact:true})).toBeVisible();
  await expect(page.getByRole("region",{name:"Dinner",exact:true})).toBeVisible();
  const rows=page.getByTestId("ssmt-experience-item-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("00083821.10");
  await expect(rows.last()).toContainText("00001.00");
  const boxes = await rows.evaluateAll(nodes => nodes.map(n=>Array.from(n.cells).map(c=>({x:c.getBoundingClientRect().x,width:c.getBoundingClientRect().width}))));
  for(let i=0;i<5;i++){expect(Math.abs(boxes[0][i].x-boxes[1][i].x)).toBeLessThan(2);expect(Math.abs(boxes[0][i].width-boxes[1][i].width)).toBeLessThan(2);}
  await page.screenshot({path:"../../WORK_LOGS/EXPERIENCE_ROWS_DESKTOP.png",fullPage:true});
  await page.getByLabel("Description for Soup",{exact:true}).fill("Reviewed soup");
  await page.getByRole("button",{name:"Save SSMT workspace",exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(1);
  const expected=before.menus[0].items.map(row=>row.id==="soup"?{...row,description:"Reviewed soup"}:row);
  expect(fixture.getWorkspace().menus[0].items).toEqual(expected);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const scroller=page.getByTestId("ssmt-experience-table-scroll");
  await lunch.getByRole("button",{name:"Flag for change",exact:true}).scrollIntoViewIfNeeded();
  await scroller.evaluate(node=>node.scrollLeft=node.scrollWidth);
  await expect(lunch.getByRole("button",{name:"Flag for change",exact:true})).toBeInViewport();
  await scroller.evaluate(node=>node.scrollLeft=0);
  await page.screenshot({path:"../../WORK_LOGS/EXPERIENCE_ROWS_PHONE.png",fullPage:true});
  await page.evaluate(()=>document.documentElement.classList.add("dark"));
  await expect(divider.locator("../..")).toHaveCSS("background-color","rgb(11, 39, 66)");
  await page.screenshot({path:"../../WORK_LOGS/EXPERIENCE_ROWS_PHONE_DARK.png",fullPage:true});
});

test("Experience dietary labels show only Vegan, Vegetarian or blank", async ({page}) => {
  const fixture = await isolated(page,{role:"Experience",dietaryFixtures:true});
  const before = structuredClone(fixture.getWorkspace());
  const rows = page.getByTestId("ssmt-experience-item-row");
  await expect(rows.nth(0).locator("td").nth(2)).toContainText("Vegetarian");
  await expect(rows.nth(1).locator("td").nth(2)).toContainText("Vegan");
  await expect(rows.nth(2).locator("td").nth(2)).toHaveText("540 calories");
  await expect(page.getByText("Dietary information not available",{exact:true})).toHaveCount(0);
  expect(fixture.getWorkspace()).toEqual(before);
  expect(fixture.saves).toHaveLength(0);
});


test("Experience ticket opens only on an allowed move into Experience review with menu defaults and requester blank", async ({page}) => {
  await page.clock.setFixedTime(new Date(await page.evaluate(()=>new Date(2026,11,11,23,45).getTime())));
  await page.addInitScript(()=>{window.ticketOpens=[];window.open=(url,target,features)=>{window.ticketOpens.push({url,target,features});return null;};});
  const fixture = await isolated(page,{tyler:true,lockedSource:true,culinaryDraftSource:true});
  await page.getByRole("button",{name:"Menu Selector / New Menu",exact:true}).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole("button",{name:"View as Experience",exact:true}).click();
  expect(await page.evaluate(()=>window.ticketOpens)).toEqual([]);
  await page.getByRole("button",{name:"Move to Experience review",exact:true}).click();
  const opened=await page.evaluate(()=>window.ticketOpens);
  expect(opened).toHaveLength(1);
  const url=new URL(opened[0].url);
  expect(url.origin+url.pathname).toBe("https://app.smartsheet.com/b/form/bb4da0b6130d4cfba2832e7dda6919ab");
  expect(url.searchParams.get("Project Name")).toBe("Core Source Menu - Enterprise");
  expect(url.searchParams.has("Requestor Name")).toBe(false);
  expect(url.searchParams.has("Requestor Email")).toBe(false);
  expect(url.searchParams.get("Summary & Objective")).toContain("Source Menu");
  expect(url.searchParams.get("Requested Project Completion Date")).toBe("2026-12-25");
  expect(url.searchParams.has("Project Group")).toBe(false);
  expect(opened[0].features).toContain("noopener");
  await expect(page.getByRole("link",{name:"Open Experience ticket form",exact:true})).toHaveAttribute("href",opened[0].url);
  await page.getByRole("button",{name:"Menu Builder",exact:true}).click();
  await expect(page.getByRole("combobox",{name:"Current SSMT phase",exact:true})).toHaveValue("Experience review");
  await page.getByRole("combobox",{name:"Current SSMT phase",exact:true}).selectOption("Experience review");
  expect(await page.evaluate(()=>window.ticketOpens.length)).toBe(1);
  await page.getByRole("button",{name:"Save SSMT workspace",exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBeGreaterThanOrEqual(1);
  expect(fixture.getWorkspace().menus[0].phase).toBe("Experience review");
  expect(fixture.getWorkspace().menus[0].items[0].mrn).toBe("00083821.10");
});

test("Experience ticket never opens for a locked-out phase transition",async({page})=>{
  await page.addInitScript(()=>{window.ticketOpens=[];window.open=(url)=>{window.ticketOpens.push(url);return null;};});
  await isolated(page,{tyler:true,culinaryDraftSource:true});
  await page.getByRole("button",{name:"Menu Selector / New Menu",exact:true}).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole("button",{name:"View as Experience",exact:true}).click();
  await expect(page.getByRole("button",{name:"Move to Experience review",exact:true})).toBeDisabled();
  expect(await page.evaluate(()=>window.ticketOpens)).toEqual([]);
});

 test("modifier spreadsheet paste appends exact MRNs and preserves other fields", async ({page}) => {
  const fixture = await isolated(page);
  await openTarget(page);
  await page.getByRole('button', {name:'Add item',exact:true}).click();
  await page.getByRole('button', {name:/View modifiers Mods \(0\)/}).click();
  const dialog = page.getByRole('dialog',{name:'Modifier detail',exact:true});
  await dialog.getByRole('button',{name:'Add modifier group',exact:true}).click();
  await dialog.getByLabel('Modifier group type').selectOption('Force');
  await dialog.getByLabel('Modifier group name').fill('Keep this name');
  await dialog.getByLabel('Modifier name').first().fill('Keep this label');
  await dialog.getByLabel('Modifier MRN').first().evaluate(el => {
    const clipboardData = new DataTransfer(); clipboardData.setData('text/plain', Array.from({length:10},(_,i)=>`000${i}.10`).join('\n')+'\n');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
  });
  await expect(dialog.getByLabel('Modifier MRN')).toHaveCount(10);
  await expect(dialog.getByLabel('Modifier MRN').last()).toHaveValue('0009.10');
  await expect(dialog.getByLabel('Modifier name').first()).toHaveValue('keep this label');
  await expect(dialog.getByLabel('Modifier group name')).toHaveValue('Keep this name');
  await dialog.getByLabel('Modifier MRN').first().evaluate(el => {
    const clipboardData = new DataTransfer(); clipboardData.setData('text/plain', 'bad\tcolumns\nnot allowed');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
  });
  await expect(dialog.getByLabel('Modifier MRN').first()).toHaveValue('0000.10');
  await dialog.getByRole('button',{name:'Lock modifier group Keep this name',exact:true}).click();
  await dialog.getByLabel('Modifier MRN').first().evaluate(el => {
    const clipboardData = new DataTransfer(); clipboardData.setData('text/plain', 'overwrite\nwrong');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
  });
  await expect(dialog.getByLabel('Modifier MRN').first()).toHaveValue('0000.10');
  await dialog.getByRole('button',{name:'Save modifiers',exact:true}).click();
  await expect.poll(()=>fixture.getWorkspace().modifierGroups.at(-1)?.choices.length).toBe(10);
  expect(fixture.getWorkspace().modifierGroups.at(-1).choices[0].mrn).toBe('0000.10');
 });


test("repair MRN search finds exact text without changing source records", async ({page}) => {
  const fixture = await isolated(page);
  const before = structuredClone(fixture.getWorkspace());
  await openTarget(page);
  await page.getByRole('button', {name:'Add from Menu',exact:true}).click();
  const panel = page.getByRole('dialog', {name:'Add from Menu',exact:true});
  await panel.getByLabel('Source menu').selectOption('source');
  await panel.getByLabel('Search items').fill('00083821.10');
  await expect(panel.getByLabel('Import Smash Burger', {exact:true})).toBeVisible();
  await panel.getByLabel('Search items').fill('00083821.11');
  await expect(panel.getByLabel('Import Smash Burger', {exact:true})).toHaveCount(0);
  await panel.getByRole('button', {name:'Close',exact:true}).click();
  expect(fixture.getWorkspace()).toEqual(before);
  expect(fixture.saves).toHaveLength(0);
});

test("repair FIXY launcher skips submenu dividers and applies only to item", async ({page}) => {
  const fixture = await isolated(page, {sourceWithoutFixy:true,leadingDivider:true});
  const before = structuredClone(fixture.getWorkspace());
  await page.getByRole('button', {name:'Menu Selector / New Menu',exact:true}).click();
  await page.locator('[data-menu-name="Source Menu"]').click();
  await page.getByRole('button', {name:'Generate FIXY',exact:true}).click();
  const panel = page.getByRole('dialog', {name:'Generate FIXY',exact:true});
  await expect(panel.getByLabel('FIXY item')).toHaveValue('source-item');
  await panel.getByLabel('Food type', {exact:true}).selectOption('FBB');
  await panel.getByLabel('Serving role', {exact:true}).selectOption('ENT');
  await panel.getByLabel('Protein', {exact:true}).selectOption('BEF');
  await panel.getByRole('button', {name:'Preview FIXY'}).click();
  await expect(panel).toContainText('R FBB | GRILL | SMASH BURGER ENT BEF');
  await panel.getByRole('button', {name:'Apply FIXY'}).click();
  await expect(page.getByLabel('Fixy for Smash Burger',{exact:true})).toHaveValue('R FBB | GRILL | SMASH BURGER ENT BEF');
  await page.getByRole('button', {name:'Save SSMT workspace',exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(1);
  const after=fixture.getWorkspace();
  expect(after.menus[0].items[0]).toEqual(before.menus[0].items[0]);
  expect(after.menus[0].items[1]).toEqual({...before.menus[0].items[1],fohColumn:'R FBB | GRILL | SMASH BURGER ENT BEF'});
  expect(after.modifierGroups).toEqual(before.modifierGroups);
});


test("category pricing hides individual grill choices and preserves saved links and plans", async ({page}, testInfo) => {
  const fixture = await isolated(page,{categoryFixtures:true});
  const before = structuredClone(fixture.getWorkspace());
  await openTarget(page);
  const linked = page.getByLabel('SEA price for Legacy linked dish',{exact:true});
  const unlinked = page.getByLabel('SEA price for Unlinked dish',{exact:true});
  await expect(linked).toHaveValue('price-guide-2026-row-46');
  await expect(linked.locator('option:checked')).toContainText('legacy dish price');
  await expect(unlinked.locator('option[value="price-guide-2026-row-46"]')).toHaveCount(0);
  await expect(unlinked.locator('option[value="price-1-base-burger-w-side"]')).toHaveCount(1);
  await expect(unlinked.locator('option[value="price-guide-2026-row-82"]')).toHaveCount(1);
  await page.getByRole('button',{name:/mods \(1\)/i}).first().click();
  const dialog = page.getByRole('dialog',{name:/modifier/i});
  const modifier = dialog.getByLabel(/Modifier price/i).first();
  await expect(modifier).toHaveValue('price-guide-2026-row-40');
  await expect(modifier.locator('option:checked')).toContainText('legacy dish price');
  await expect(modifier.locator('option[value="price-guide-2026-row-46"]')).toHaveCount(0);
  await dialog.getByRole('button',{name:/^Close /}).click();
  await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
  const bracket = page.getByTestId('ssmt-price-bracket');
  await expect(bracket.getByText('$9.20 - Brunch Burger',{exact:true})).toBeVisible();
  await page.getByText('Add pricing rows, export audit & source guidance',{exact:true}).click();
  await expect(page.getByText(/Deli and grill guidance: no included sides/)).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("category-pricing.png"),fullPage:true});
  await expect(bracket.getByText('$9.20 - Brunch Burger',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Planned changes',exact:true}).click();
  await expect(bracket.getByText('$9.20 - Brunch Burger',{exact:true})).toBeVisible();
  await expect(bracket.getByText('$9.20 - Brunch Burger',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBe(1);
  const after = fixture.getWorkspace();
  for (const key of ['priceBook','plannedPriceBook','priceBookArchives','menus','modifierGroups']) expect(after[key]).toEqual(before[key]);
});


test("workflow builder arrows and passive MRN links retain draft",async({page})=>{
  await isolated(page,{workflowFixtures:true});await openTarget(page);
  const labels=page.getByLabel('Item label',{exact:true});
  await labels.nth(0).focus();await page.keyboard.press('ArrowDown');await expect(labels.nth(1)).toBeFocused();
  await page.getByLabel('MRN for NEW FISH',{exact:true}).fill('00083821.10');
  const prompt=page.getByRole('dialog',{name:'Existing MRN found'});
  await expect(prompt).toHaveCount(0);await expect(page.getByRole('button',{name:'Import Smash Burger from Source Menu',exact:true})).toBeVisible();
  await expect(labels.nth(0)).toHaveValue('NEW FISH');
  await page.getByLabel('MRN for NEW FISH',{exact:true}).fill('');
  await expect(labels.nth(0).locator('xpath=ancestor::tr[1]').getByLabel('Description',{exact:true}).locator('xpath=..')).toContainText('Needs review');
});
test("workflow FIXY batch stays open and applies fish and baked goods together",async({page})=>{
  await isolated(page,{workflowFixtures:true});await openTarget(page);
  await page.getByRole('button',{name:'Generate FIXY',exact:true}).click();
  const panel=page.getByRole('dialog',{name:'Generate FIXY',exact:true});
  await panel.getByLabel('Food type',{exact:true}).selectOption('FBS');
  await panel.getByLabel('Serving role',{exact:true}).selectOption('ENT');
  await panel.getByLabel('Protein',{exact:true}).selectOption('FSH');
  await panel.getByRole('button',{name:'Preview FIXY'}).click();
  await panel.getByRole('button',{name:'Stage FIXY and next'}).click();
  await expect(panel).toBeVisible();await expect(panel.getByLabel('FIXY item')).toHaveValue('new2');
  await panel.getByLabel('Food type',{exact:true}).selectOption('FSK');
  await panel.getByLabel('Serving role',{exact:true}).selectOption('SNK');
  await panel.getByLabel('Protein',{exact:true}).selectOption('');
  await panel.getByRole('button',{name:'Preview FIXY'}).click();await panel.getByRole('button',{name:'Stage FIXY and next'}).click();
  await panel.getByRole('button',{name:'Apply all FIXYs'}).click();
  await expect(page.getByLabel('Fixy for NEW FISH',{exact:true})).toHaveValue('R FBS | TARGET | NEW FISH ENT FSH');
  await expect(page.getByLabel('Fixy for NEW BAKED',{exact:true})).toHaveValue('R FSK | TARGET | NEW BAKED SNK');
});
test("workflow Experience uppercase name and designation synchronize existing FIXY",async({page})=>{
  const fixture=await isolated(page,{role:'Experience'});
  await page.getByLabel('Item name for source-item',{exact:true}).fill('fish burger');
  await page.getByLabel('Experience FIXY designation',{exact:true}).fill('New Grill');
  await expect(page.getByLabel('Item name for source-item',{exact:true})).toHaveValue('FISH BURGER');
  await page.screenshot({path:'C:/Users/leiss/.buzz/WORK_LOGS/SSMT_BUILDER_WORKFLOW_2026_11_24/EXPERIENCE_DESKTOP.png'});
  await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).first().click();
  await expect.poll(()=>fixture.saves.length).toBeGreaterThan(0);
  const saved=fixture.getWorkspace().menus[0].items[0];expect(saved.fohColumn).toBe('R FBB | NEW GRILL | FISH BURGER ENT BF');expect(saved.mrn).toBe('00083821.10');
});
test("workflow sides import creates one blank Force group and preserves source items",async({page})=>{
  const fixture=await isolated(page,{workflowFixtures:true});await openTarget(page);
  await page.getByRole('button',{name:/View modifiers Mods \(0\)/}).first().click();
  await page.getByRole('button',{name:'Import Sides as Modifier Group',exact:true}).click();
  const panel=page.getByRole('dialog',{name:'Import Sides as Modifier Group',exact:true});
  await expect(panel).toContainText('chips (vn)');await expect(panel).toContainText('fries (v)');
  await page.setViewportSize({width:390,height:844});
  await panel.screenshot({path:'C:/Users/leiss/.buzz/WORK_LOGS/SSMT_BUILDER_WORKFLOW_2026_11_24/SIDES_PHONE.png'});
  await panel.getByRole('button',{name:'Import sides',exact:true}).click();
  const detail=page.getByRole('dialog',{name:'Modifier detail',exact:true});
  await expect(detail.getByLabel('Modifier group name',{exact:true})).toHaveValue('');
  await expect(detail.getByLabel('Minimum selections')).toHaveValue('');
  await expect(detail.getByLabel('Maximum selections')).toHaveValue('');
  await expect(detail.getByLabel('Modifier MRN',{exact:true}).first()).toHaveValue('000111.10');
  await detail.getByRole('button',{name:'Save modifiers',exact:true}).click();
  await expect.poll(()=>fixture.saves.length).toBeGreaterThan(0);
  expect(fixture.getWorkspace().menus[1].items.find(i=>i.id==='side1').mrn).toBe('000111.10');
});


test("workflow focus keeps caret and scroll while checking and expired access retains draft",async({page})=>{
  await isolated(page,{workflowFixtures:true});await openTarget(page);
  let expired=false,checks=0;
  await page.route('**/api/ssmt**',async route=>{
    const action=new URL(route.request().url()).searchParams.get('action');
    if(action!=='session')return route.fallback();
    checks++;await new Promise(resolve=>setTimeout(resolve,200));
    return route.fulfill({status:expired?401:200,json:expired?{ok:false,message:'Expired'}:{ok:true,member:{id:'test-user',name:'Test Chef',email:'chef@example.test',role:'Chef',isAdmin:true}}});
  });
  const input=page.getByLabel('Item label',{exact:true}).first();await input.fill('KEPT DRAFT');
  await input.evaluate(element=>{element.focus();element.setSelectionRange(3,3);element.closest('[data-testid="ssmt-builder-body"]').parentElement.parentElement.scrollLeft=200;});
  const before=await input.evaluate(element=>({caret:element.selectionStart,scroll:element.closest('[data-testid="ssmt-builder-body"]').parentElement.parentElement.scrollLeft}));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading',{name:'Protecting your open menu'})).toHaveCount(0);
  await expect(input).toBeFocused();await expect.poll(()=>checks).toBe(1);
  await expect.poll(()=>input.evaluate(e=>e.selectionStart)).toBe(before.caret);
  await expect.poll(()=>input.evaluate(e=>e.closest('[data-testid="ssmt-builder-body"]').parentElement.parentElement.scrollLeft)).toBe(before.scroll);
  expired=true;await expect.poll(async()=>{await page.evaluate(()=>window.dispatchEvent(new Event('focus')));return page.getByRole('heading',{name:"You've been logged out"}).count();}).toBe(1);
  await page.getByLabel('Session password').fill('private password');await page.getByRole('button',{name:'Sign in and resume draft'}).click();
  await expect(input).toHaveValue('KEPT DRAFT');
});

test("workflow side import respects unassigned station and selected week without requiring FIXY",async({page})=>{
  await isolated(page,{stationSideFixtures:true});await openTarget(page);
  await page.getByLabel('Opening station',{exact:true}).selectOption('unassigned');
  await page.getByLabel('Rotation week',{exact:true}).selectOption('1');
  await page.getByRole('button',{name:/View modifiers Mods \(0\)/}).first().click();
  await page.getByRole('button',{name:'Import Sides as Modifier Group',exact:true}).click();
  const panel=page.getByRole('dialog',{name:'Import Sides as Modifier Group',exact:true});
  await expect(panel).toContainText('unassigned side (v)');
  await expect(panel).not.toContainText('grill side');await expect(panel).not.toContainText('week two side');
  await panel.getByRole('button',{name:'Import sides',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Modifier detail'}).getByLabel('Modifier MRN',{exact:true})).toHaveValue('0001.10');
});


test("FIXY proteins sort by name and builder review label appears once", async ({page}, testInfo) => {
  await isolated(page,{workflowFixtures:true}); await openTarget(page);
  const row = page.getByLabel('Item label',{exact:true}).first().locator('xpath=ancestor::tr[1]');
  await expect(row.getByText(/^(?:\* )?Needs review$/)).toHaveCount(1);
  await page.getByRole('button',{name:'Generate FIXY',exact:true}).click();
  const panel=page.getByRole('dialog',{name:'Generate FIXY',exact:true});
  const options=await panel.getByLabel('Protein',{exact:true}).locator('option').evaluateAll(options => options.filter(o=>o.value!=='unknown').map(o=>({value:o.value,label:o.textContent.trim()})));
  const names=options.map(o=>o.label.replace(new RegExp('^'+o.value+'\\s*'),''));
  expect(names).toEqual([...names].sort((a,b)=>a.localeCompare(b,'en-US')));
  expect(options.find(o=>o.value==='FSH').label).toContain('Fish');
  await page.screenshot({path:testInfo.outputPath('fixy-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect(panel.getByLabel('Protein',{exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('fixy-phone.png'),fullPage:true});
});


test("Experience simplified titles and permanent report button", async ({page},testInfo) => {
  const fixture=await isolated(page,{role:'Experience'});
  const before=structuredClone(fixture.getWorkspace());
  const row=page.getByTestId('ssmt-experience-item-row').first();
  await expect(row.getByText('Edit FIXY',{exact:true})).toHaveCount(0);
  await expect(row.getByRole('heading',{name:'Smash Burger',exact:true})).toHaveCount(0);
  await expect(row.getByLabel('Item name for source-item',{exact:true})).toHaveValue('Smash Burger');
  const report=page.getByRole('link',{name:'Report flags (0)',exact:true});
  await expect(report).toBeVisible();await expect(report).toHaveAttribute("aria-disabled", "true");
  await page.getByRole('button',{name:'Flag for change',exact:true}).first().click();
  await page.getByRole('textbox',{name:'Note',exact:true}).fill('Check description');
  await page.getByRole('button',{name:'Save flag',exact:true}).click();
  await expect(page.getByRole('link',{name:'Report flags (1)',exact:true})).toBeEnabled();
  await expect(page.getByRole('link',{name:/Report flags/})).toHaveCount(1);
  await expect.poll(()=>fixture.getWorkspace().menus[0].flags?.length).toBe(1);
  expect(fixture.getWorkspace().menus[0].items).toEqual(before.menus[0].items);
  await page.screenshot({path:testInfo.outputPath('experience-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('link',{name:'Report flags (1)',exact:true})).toBeInViewport();
  await page.screenshot({path:testInfo.outputPath('experience-phone.png'),fullPage:true});
});

test("MRN matches clear description review status live and import stays beneath MRN",async({page})=>{
 await isolated(page,{workflowFixtures:true,tyler:true});await openTarget(page);
 const mrn=page.getByLabel('MRN for NEW FISH',{exact:true});
 const row=mrn.locator('xpath=ancestor::tr[1]');
 const description=row.getByLabel('Description',{exact:true}).locator('xpath=..');
 await expect(description).toContainText('Needs review');
 await expect(row.getByLabel('Item label',{exact:true}).locator('xpath=..')).not.toContainText('Needs review');
 await mrn.fill('00083821.10');
 await expect(mrn.locator('xpath=..').getByRole('button',{name:'Import Smash Burger from Source Menu',exact:true})).toBeVisible();
 await expect(description).not.toContainText('Needs review');
 await expect(page.getByRole('dialog',{name:'Existing MRN found'})).toHaveCount(0);
 await mrn.fill('000111.10');
 await expect(description).not.toContainText('Needs review');
 await expect(mrn.locator('xpath=..').getByRole('button',{name:'Import CHIPS from Target Menu',exact:true})).toBeVisible();
 await mrn.fill('000111.1');await expect(description).toContainText('Needs review');
 await page.getByRole('button',{name:'View as Experience',exact:true}).click();
 const experience=page.getByTestId('ssmt-experience-item-row').first();
 await expect(experience.locator('td').nth(0)).not.toContainText('Needs review');
 await expect(experience.locator('td').nth(1)).toContainText('Needs review');
});

test("exact MRN link previews an unfinished source and preserves explicit apply",async({page},testInfo)=>{
 const fixture=await isolated(page,{mrnDraft:true,culinaryDraftSource:true,tyler:true});await openTarget(page);
 await page.getByLabel('Menu FIXY designation',{exact:true}).fill('TARGET');
 const mrn=page.getByRole('textbox',{name:/MRN for/}).last();await mrn.fill('00083821.10');
 await mrn.locator('xpath=..').getByRole('button',{name:'Import Smash Burger from Source Menu',exact:true}).click();
 const panel=page.getByRole('dialog',{name:'Add from Menu',exact:true});
 await panel.getByRole('button',{name:'Preview copies',exact:true}).click();
 expect(fixture.getWorkspace().menus[1].items[0].description).toBe('Draft description');
 await panel.getByRole('button',{name:'Apply copies',exact:true}).click();
 await expect(page.getByLabel('Description',{exact:true}).first()).toHaveValue('Beef burger');
 await page.getByRole('button',{name:'View as Experience',exact:true}).click();
 await expect(page.getByTestId('ssmt-experience-item-row').first().locator('td').nth(1)).toContainText('No Review Needed');
 await page.screenshot({path:testInfo.outputPath('mrn-review-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:testInfo.outputPath('mrn-review-phone.png'),fullPage:true});
});

test('revamp excludes expired modifier sources without deleting source menus',async({page})=>{
 const fixture=await isolated(page,{expiredPromotion:true});const before=structuredClone(fixture.getWorkspace());
 await openTarget(page);await page.getByRole('button',{name:'Add item',exact:true}).click();await page.getByRole('button',{name:/View modifiers Mods \(0\)/}).click();
 await page.getByRole('button',{name:'Load Modifier Groups',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Load Modifier Groups',exact:true});
 await expect(dialog.locator('option').filter({hasText:'Source Menu'})).toHaveCount(0);
 await expect(dialog).not.toContainText('Source Menu / Smash Burger');
 expect(fixture.getWorkspace().menus[0]).toEqual(before.menus[0]);
});
test('revamp Removal initializes free choices and automatic limits while explicit values survive',async({page})=>{
 await isolated(page);await openTarget(page);await page.getByRole('button',{name:'Add item',exact:true}).click();await page.getByRole('button',{name:/View modifiers Mods \(0\)/}).click();
 const dialog=page.getByRole('dialog',{name:'Modifier detail',exact:true});await dialog.getByRole('button',{name:'Add modifier group',exact:true}).click();
 await dialog.getByLabel('Modifier group type').selectOption('Remove');
 await expect(dialog.getByLabel('Modifier MRN',{exact:true})).toHaveValue('N/A');
 await dialog.getByLabel('Modifier MRN',{exact:true}).fill('000123.00');
 await expect(dialog.getByLabel('Modifier price',{exact:true})).toHaveValue('ssmt-modifier-zero');await expect(dialog.getByLabel('Maximum selections')).toHaveValue('1');
 await dialog.getByRole('button',{name:'Add modifier item line',exact:true}).click();await expect(dialog.getByLabel('Maximum selections')).toHaveValue('2');
 await dialog.getByLabel('Modifier group type').selectOption('Addition');await expect(dialog.getByLabel('Maximum selections')).toHaveValue('4');
 await expect(dialog.getByLabel('Modifier MRN',{exact:true}).first()).toHaveValue('000123.00');
 await dialog.getByLabel('Maximum selections').fill('7');await dialog.getByLabel('Minimum selections').fill('1');await dialog.getByLabel('Modifier price',{exact:true}).first().selectOption('');
 await dialog.getByLabel('Modifier group type').selectOption('Remove');await expect(dialog.getByLabel('Maximum selections')).toHaveValue('7');await expect(dialog.getByLabel('Modifier price',{exact:true}).first()).toHaveValue('');await expect(dialog.getByText('Forced · choose at least 1',{exact:true})).toBeVisible();
});
test('revamp presence shows location on hover and recovery remains available after saving',async({page})=>{
 await isolated(page,{presence:true});await page.getByText('Alex Example',{exact:true}).first().hover();
 const presence=page.getByRole('complementary',{name:'People in SSMT'});await expect(presence).toContainText('Description');await expect(presence).toContainText('Source Menu');
 await page.getByRole('button',{name:'Drafts & recovery',exact:true}).click();await expect(page.getByRole('dialog',{name:'Drafts and recovery'})).toBeVisible();await expect(page.getByRole('button',{name:'Download private draft and history'})).toBeVisible();
 await page.getByRole('dialog',{name:'Drafts and recovery'}).getByRole('button',{name:'Close',exact:true}).click();
 await expect(page.getByRole('button',{name:'Exit SSMT',exact:true}).first()).toBeVisible();
});

for (const width of [1440, 390]) test(`compact selector has one navigation control and short rows at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const fixture=await isolated(page,{tyler:true,selectorGroups:true});
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();
 await expect(page.getByRole('button',{name:'Exit SSMT',exact:true})).toHaveCount(1);
 await expect(page.getByRole('button',{name:/^Menu assignments$/i})).toHaveCount(1);
 await expect(page.getByRole('button',{name:'Sign out',exact:true})).toHaveCount(0);
 const selector=page.getByTestId('ssmt-menu-selector');
 const row=selector.locator('.ssmt-menu-card').filter({has:page.locator('[data-menu-name="Source Menu"]')});
 const box=await row.boundingBox();expect(box.height).toBeLessThanOrEqual(116);
 if(width===1440){const cards=await selector.locator('.ssmt-menu-card').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y})));expect(cards.some((c,i)=>cards.some((d,j)=>i!==j&&Math.abs(c.y-d.y)<2&&c.x!==d.x))).toBe(true);}
 const action=row.getByRole('button',{name:'Hibernate',exact:true});await expect(action).toBeVisible();
 const actionBox=await action.boundingBox();expect(actionBox.x+actionBox.width).toBeLessThanOrEqual(box.x+box.width);
 await page.screenshot({path:`test-results/ssmt-compact-all-${width}.png`,fullPage:true});
 await selector.getByRole('button',{name:'Core',exact:true}).click();
 await expect(selector.locator('[data-menu-name="Source Menu"]')).toBeVisible();
 await selector.getByRole('button',{name:'Global',exact:true}).click();
 await expect(selector.locator('[data-menu-name="Source Menu"]')).toHaveCount(0);
 await selector.getByRole('button',{name:'All menus',exact:true}).click();
 await selector.getByPlaceholder('Search menus...').fill('Source');
 await expect(selector.locator('[data-menu-name]')).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/ssmt-compact-${width}.png`,fullPage:true});
 expect(fixture.saves).toHaveLength(0);
});
