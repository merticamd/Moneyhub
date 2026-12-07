/**
 * RLS-test: gebruiker B mag niets zien of wijzigen van het huishouden van
 * gebruiker A. Draait tegen een Postgres met de Supabase-basis + onze migraties
 * (zie scripts/test-db.sh).
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.RLS_DATABASE_URL;
if (!url) throw new Error("RLS_DATABASE_URL ontbreekt; start via `npm run test:rls`.");

const db = new pg.Client({ connectionString: url });

type Ctx = { query: <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params?: unknown[]) => Promise<pg.QueryResult<T>> };

/** Voer `fn` uit als ingelogde gebruiker (rol authenticated) en draai alles terug. */
async function as<T>(userId: string | null, fn: (c: Ctx) => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    if (userId) {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
    } else {
      await db.query("set local role anon");
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    }
    return await fn({ query: (sql, params) => db.query(sql, params) });
  } finally {
    await db.query("rollback");
  }
}

/** Verwacht dat de query faalt (RLS-overtreding of geen rechten). */
async function expectDenied(userId: string | null, sql: string, params?: unknown[]) {
  await expect(as(userId, (c) => c.query(sql, params))).rejects.toThrow(
    /row-level security|permission denied/,
  );
}

async function rowCount(userId: string | null, sql: string, params?: unknown[]) {
  return as(userId, async (c) => (await c.query(sql, params)).rowCount ?? 0);
}

const userA = randomUUID();
const userB = randomUUID();
let householdA: string;
let householdB: string;
const ids: Record<string, string> = {};

const householdTables = ["recurring_bills", "bills", "recurring_income", "income", "month_settings", "document_folders", "documents"] as const;

beforeAll(async () => {
  await db.connect();
  // Registratie nabootsen: de trigger maakt profiel + huishouden + lidmaatschap
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3), ($4, $5, $6)",
    [userA, `a-${userA}@test.local`, { display_name: "Anna" }, userB, `b-${userB}@test.local`, {}],
  );
  householdA = (
    await db.query("select household_id from household_members where user_id = $1", [userA])
  ).rows[0].household_id;
  householdB = (
    await db.query("select household_id from household_members where user_id = $1", [userB])
  ).rows[0].household_id;

  // Gegevens van A, aangemaakt als A (bewijst meteen dat A mag schrijven)
  await db.query("begin");
  await db.query("set local role authenticated");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userA })]);
  const q = async (sql: string, params: unknown[]) => (await db.query(sql, params)).rows[0].id as string;
  ids.recurring_bills = await q(
    `insert into recurring_bills (household_id, name, amount, day_of_month, category, start_period)
     values ($1, 'Huur', 850, 1, 'Wonen', '2026-12') returning id`,
    [householdA],
  );
  ids.bills = await q(
    `insert into bills (household_id, name, amount, due_date, category, recurring_id)
     values ($1, 'Huur december', 850, '2026-12-01', 'Wonen', $2) returning id`,
    [householdA, ids.recurring_bills],
  );
  ids.recurring_income = await q(
    `insert into recurring_income (household_id, description, amount, day_of_month, start_period)
     values ($1, 'Loon', 2500, 25, '2026-12') returning id`,
    [householdA],
  );
  ids.income = await q(
    `insert into income (household_id, description, amount, received_on, recurring_id)
     values ($1, 'Loon december', 2500, '2026-12-25', $2) returning id`,
    [householdA, ids.recurring_income],
  );
  ids.month_settings = await q(
    `insert into month_settings (household_id, period, start_balance) values ($1, '2026-12', 1200) returning id`,
    [householdA],
  );
  ids.calendar_feeds = await q(
    `insert into calendar_feeds (household_id) values ($1) returning id`,
    [householdA],
  );
  ids.push_subscriptions = await q(
    `insert into push_subscriptions (platform, endpoint, keys) values ('web', 'https://push.example/a', '{"p256dh":"x","auth":"y"}') returning id`,
    [],
  );
  ids.folder_root = (
    await db.query("select id from document_folders where household_id = $1 and name = 'Auto'", [householdA])
  ).rows[0].id;
  ids.document_folders = await q(
    `insert into document_folders (household_id, parent_id, name) values ($1, $2, 'Onderhoud') returning id`,
    [householdA, ids.folder_root],
  );
  ids.documents = await q(
    `insert into documents (household_id, title, folder_id, file_path) values ($1, 'Onderhoud 60.000 km', $2, $3) returning id`,
    [householdA, ids.document_folders, `${householdA}/${randomUUID()}.pdf`],
  );
  ids.invoice_doc = await q(
    `insert into documents (household_id, title, kind, bill_id, file_path) values ($1, 'Factuur huur', 'invoice', $2, $3) returning id`,
    [householdA, ids.bills, `${householdA}/${randomUUID()}.pdf`],
  );
  await db.query(
    `insert into storage.objects (bucket_id, name) values ('documents', $1)`,
    [`${householdA}/${randomUUID()}.pdf`],
  );
  await db.query("commit");

  // Een melding in de log (alleen de server schrijft hier)
  await db.query("insert into reminder_log (bill_id, kind, sent_on) values ($1, 'before', '2026-11-28')", [ids.bills]);
});

afterAll(async () => {
  await db.end();
});

describe("registratie", () => {
  it("maakt profiel, persoonlijk huishouden (owner) en reminder-instellingen aan", async () => {
    const res = await as(userA, (c) =>
      c.query(
        `select p.display_name, h.name, m.role, r.days_before
         from profiles p
         join household_members m on m.user_id = p.id
         join households h on h.id = m.household_id
         join reminder_settings r on r.user_id = p.id
         where p.id = $1`,
        [userA],
      ),
    );
    expect(res.rows).toEqual([{ display_name: "Anna", name: "Mijn huishouden", role: "owner", days_before: 3 }]);
    expect(householdA).not.toBe(householdB);
  });

  it("vult de periode automatisch in uit de vervaldatum", async () => {
    const res = await as(userA, (c) => c.query("select period from bills where id = $1", [ids.bills]));
    expect(res.rows[0].period).toBe("2026-12");
  });
});

describe("gebruiker A ziet zijn eigen gegevens", () => {
  it.each([...householdTables, "calendar_feeds", "push_subscriptions"])("%s", async (table) => {
    expect(await rowCount(userA, `select 1 from ${table} where id = $1`, [ids[table]])).toBe(1);
  });

  it("documenten in de eigen map", async () => {
    expect(await rowCount(userA, "select 1 from storage.objects where bucket_id = 'documents'")).toBe(1);
  });
});

describe("gebruiker B ziet niets van huishouden A", () => {
  it.each([...householdTables, "calendar_feeds", "push_subscriptions"])("%s: niet leesbaar", async (table) => {
    expect(await rowCount(userB, `select 1 from ${table} where id = $1`, [ids[table]])).toBe(0);
    if (table !== "document_folders") expect(await rowCount(userB, `select 1 from ${table}`)).toBe(0);
  });

  it("huishouden, leden, uitnodigingen en profiel van A zijn onzichtbaar", async () => {
    expect(await rowCount(userB, "select 1 from households where id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "select 1 from household_members where household_id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "select 1 from household_invites")).toBe(0);
    expect(await rowCount(userB, "select 1 from profiles where id = $1", [userA])).toBe(0);
    expect(await rowCount(userB, "select 1 from reminder_settings where user_id = $1", [userA])).toBe(0);
  });

  it("ziet wel het eigen huishouden en profiel", async () => {
    expect(await rowCount(userB, "select 1 from households")).toBe(1);
    expect(await rowCount(userB, "select 1 from profiles")).toBe(1);
  });

  it("reminder_log is voor niemand leesbaar via de API", async () => {
    expect(await rowCount(userA, "select 1 from reminder_log")).toBe(0);
    expect(await rowCount(userB, "select 1 from reminder_log")).toBe(0);
  });

  it("documenten van A zijn niet leesbaar", async () => {
    expect(await rowCount(userB, "select 1 from storage.objects")).toBe(0);
  });
});

describe("gebruiker B kan niets wijzigen bij huishouden A", () => {
  it.each(householdTables)("%s: update en delete raken 0 rijen", async (table) => {
    const col =
      table === "month_settings"
        ? "start_balance = 0"
        : table === "document_folders"
          ? "name = 'x'"
          : table === "documents"
            ? "title = 'x'"
            : "amount = 0";
    expect(await rowCount(userB, `update ${table} set ${col} where id = $1`, [ids[table]])).toBe(0);
    expect(await rowCount(userB, `delete from ${table} where id = $1`, [ids[table]])).toBe(0);
  });

  it("calendar_feeds, push_subscriptions en reminder_settings van A: 0 rijen", async () => {
    expect(await rowCount(userB, "update calendar_feeds set revoked_at = now() where id = $1", [ids.calendar_feeds])).toBe(0);
    expect(await rowCount(userB, "delete from push_subscriptions where id = $1", [ids.push_subscriptions])).toBe(0);
    expect(await rowCount(userB, "update reminder_settings set days_before = 10 where user_id = $1", [userA])).toBe(0);
  });

  it("huishouden en profiel van A: 0 rijen", async () => {
    expect(await rowCount(userB, "update households set name = 'gehackt' where id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "delete from households where id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "update profiles set display_name = 'x' where id = $1", [userA])).toBe(0);
    expect(await rowCount(userB, "delete from household_members where household_id = $1", [householdA])).toBe(0);
  });

  it("mag geen gegevens toevoegen in huishouden A", async () => {
    await expectDenied(
      userB,
      "insert into bills (household_id, name, amount, due_date) values ($1, 'x', 1, '2026-12-01')",
      [householdA],
    );
    await expectDenied(
      userB,
      "insert into income (household_id, description, amount, received_on) values ($1, 'x', 1, '2026-12-01')",
      [householdA],
    );
    await expectDenied(
      userB,
      "insert into recurring_bills (household_id, name, amount, day_of_month, start_period) values ($1, 'x', 1, 1, '2026-12')",
      [householdA],
    );
    await expectDenied(userB, "insert into month_settings (household_id, period) values ($1, '2027-01')", [householdA]);
    await expectDenied(userB, "insert into calendar_feeds (household_id) values ($1)", [householdA]);
    await expectDenied(
      userB,
      "insert into household_invites (household_id, email) values ($1, 'b@test.local')",
      [householdA],
    );
  });

  it("mag zichzelf niet toevoegen aan huishouden A", async () => {
    await expectDenied(
      userB,
      "insert into household_members (household_id, user_id, role) values ($1, $2, 'owner')",
      [householdA, userB],
    );
  });

  it("mag eigen lidmaatschap of gegevens niet naar huishouden A verplaatsen", async () => {
    await expectDenied(userB, "update household_members set household_id = $1 where user_id = $2", [householdA, userB]);
    await expect(
      as(userB, async (c) => {
        const { rows } = await c.query(
          "insert into bills (household_id, name, amount, due_date) values ($1, 'mijn', 1, '2026-12-01') returning id",
          [householdB],
        );
        return c.query("update bills set household_id = $1 where id = $2", [householdA, rows[0].id]);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("kan geen factuur koppelen aan een sjabloon van huishouden A", async () => {
    await expect(
      as(userB, (c) =>
        c.query(
          "insert into bills (household_id, name, amount, due_date, recurring_id) values ($1, 'x', 1, '2027-03-01', $2)",
          [householdB, ids.recurring_bills],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("mag geen document uploaden in de map van huishouden A", async () => {
    await expectDenied(userB, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [
      `${householdA}/${randomUUID()}.pdf`,
    ]);
    await expectDenied(userB, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [
      `niet-een-uuid/${randomUUID()}.pdf`,
    ]);
  });

  it("mag geen push-abonnement op naam van A aanmaken", async () => {
    await expectDenied(
      userB,
      "insert into push_subscriptions (user_id, platform, endpoint, keys) values ($1, 'web', 'https://push.example/b', '{}')",
      [userA],
    );
  });
});

describe("archief: mappen en documenten", () => {
  it("registratie maakt de standaardmappen aan, met Loonfiches als systeemmap", async () => {
    const res = await as(userB, (c) =>
      c.query("select name, is_system from document_folders where parent_id is null order by sort_order"),
    );
    expect(res.rows).toEqual([
      { name: "Loonfiches", is_system: true },
      { name: "Verzekeringen", is_system: false },
      { name: "Auto", is_system: false },
      { name: "Wonen", is_system: false },
      { name: "Garanties", is_system: false },
      { name: "Belastingen", is_system: false },
    ]);
  });

  it("B ziet de mappen en documenten van A niet", async () => {
    expect(await rowCount(userB, "select 1 from document_folders where household_id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "select 1 from documents")).toBe(0);
  });

  it("B kan geen map of document aanmaken in huishouden A", async () => {
    await expectDenied(userB, "insert into document_folders (household_id, name) values ($1, 'x')", [householdA]);
    await expectDenied(userB, "insert into documents (household_id, title, file_path) values ($1, 'x', $2)", [
      householdA,
      `${householdA}/x.pdf`,
    ]);
  });

  it("B kan geen submap maken onder een map van A, en geen document erin leggen", async () => {
    await expect(
      as(userB, (c) =>
        c.query("insert into document_folders (household_id, parent_id, name) values ($1, $2, 'x')", [
          householdB,
          ids.folder_root,
        ]),
      ),
    ).rejects.toThrow(/foreign key/);
    await expect(
      as(userB, (c) =>
        c.query("insert into documents (household_id, title, folder_id, file_path) values ($1, 'x', $2, $3)", [
          householdB,
          ids.document_folders,
          `${householdB}/x.pdf`,
        ]),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("document-pad moet in de map van het eigen huishouden liggen", async () => {
    await expect(
      as(userB, (c) =>
        c.query("insert into documents (household_id, title, file_path) values ($1, 'x', $2)", [
          householdB,
          `${householdA}/gestolen.pdf`,
        ]),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("de systeemmap Loonfiches kan niet verwijderd of omgevormd worden", async () => {
    expect(await rowCount(userA, "delete from document_folders where household_id = $1 and is_system", [householdA])).toBe(0);
    await expect(
      as(userA, (c) => c.query("update document_folders set is_system = false where household_id = $1 and is_system", [householdA])),
    ).rejects.toThrow(/gewijzigd/);
  });

  it("een gewone map kan geen systeemmap worden aangemaakt", async () => {
    await expectDenied(userA, "insert into document_folders (household_id, name, is_system) values ($1, 'Nep', true)", [householdA]);
  });

  it("een map kan niet in een eigen submap geplaatst worden", async () => {
    await expect(
      as(userA, (c) => c.query("update document_folders set parent_id = $1 where id = $2", [ids.document_folders, ids.folder_root])),
    ).rejects.toThrow(/eigen submap/);
  });

  it("een map met documenten kan niet verwijderd worden", async () => {
    await expect(
      as(userA, (c) => c.query("delete from document_folders where id = $1", [ids.folder_root])),
    ).rejects.toThrow(/foreign key/);
  });

  it("dubbele mapnaam op dezelfde plek wordt geweigerd", async () => {
    await expect(
      as(userA, (c) => c.query("insert into document_folders (household_id, name) values ($1, ' auto ')", [householdA])),
    ).rejects.toThrow(/duplicate key/);
  });

  it("factuurdocumenten zitten niet in een map", async () => {
    await expect(
      as(userA, (c) =>
        c.query("insert into documents (household_id, title, kind, folder_id, file_path) values ($1, 'x', 'invoice', $2, $3)", [
          householdA,
          ids.document_folders,
          `${householdA}/x.pdf`,
        ]),
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("anonieme bezoeker", () => {
  it.each(["profiles", "households", "household_members", ...householdTables, "calendar_feeds", "push_subscriptions"])(
    "%s: geen toegang",
    async (table) => {
      await expectDenied(null, `select 1 from ${table}`);
    },
  );
});

describe("rollen binnen een huishouden", () => {
  async function withBAs(role: "viewer" | "member", fn: () => Promise<void>) {
    await db.query("insert into household_members (household_id, user_id, role) values ($1, $2, $3)", [
      householdA,
      userB,
      role,
    ]);
    try {
      await fn();
    } finally {
      await db.query("delete from household_members where household_id = $1 and user_id = $2", [householdA, userB]);
    }
  }

  it("viewer mag lezen maar niet schrijven", async () => {
    await withBAs("viewer", async () => {
      expect(await rowCount(userB, "select 1 from bills where household_id = $1", [householdA])).toBe(1);
      expect(await rowCount(userB, "select 1 from profiles where id = $1", [userA])).toBe(1);
      expect(await rowCount(userB, "update bills set amount = 0 where id = $1", [ids.bills])).toBe(0);
      expect(await rowCount(userB, "delete from bills where id = $1", [ids.bills])).toBe(0);
      await expectDenied(
        userB,
        "insert into bills (household_id, name, amount, due_date) values ($1, 'x', 1, '2026-12-01')",
        [householdA],
      );
      await expectDenied(userB, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [
        `${householdA}/${randomUUID()}.pdf`,
      ]);
    });
  });

  it("member mag lezen en schrijven, maar geen leden beheren", async () => {
    await withBAs("member", async () => {
      expect(await rowCount(userB, "update bills set amount = 1 where id = $1", [ids.bills])).toBe(1);
      expect(
        await rowCount(
          userB,
          "insert into bills (household_id, name, amount, due_date) values ($1, 'x', 1, '2026-12-01')",
          [householdA],
        ),
      ).toBe(1);
      expect(await rowCount(userB, "update household_members set role = 'owner' where household_id = $1 and user_id = $2", [householdA, userB])).toBe(0);
      expect(await rowCount(userB, "update households set name = 'x' where id = $1", [householdA])).toBe(0);
    });
  });

  it("na verwijderen uit het huishouden is alles weer onzichtbaar", async () => {
    expect(await rowCount(userB, "select 1 from bills")).toBe(0);
  });
});

describe("agenda-abonnement (ical_feed)", () => {
  const tokenOf = async () =>
    (await db.query("select token from calendar_feeds where id = $1", [ids.calendar_feeds])).rows[0].token as string;

  it("anoniem met geldig token: enkel open facturen van dat huishouden", async () => {
    const token = await tokenOf();
    const rows = await as(null, async (c) => (await c.query("select * from ical_feed($1)", [token])).rows);
    expect(rows.map((r) => r.name)).toEqual(["Huur december"]);
  });

  it("betaalde facturen staan er niet in", async () => {
    const token = await tokenOf();
    const rows = await as(userA, async (c) => {
      await c.query("update bills set status = 'paid', paid_at = now() where id = $1", [ids.bills]);
      return (await c.query("select * from ical_feed($1)", [token])).rows;
    });
    expect(rows).toHaveLength(0);
  });

  it("ongeldig, kort of ingetrokken token geeft niets", async () => {
    const token = await tokenOf();
    expect(await rowCount(null, "select * from ical_feed($1)", ["0".repeat(64)])).toBe(0);
    expect(await rowCount(null, "select * from ical_feed($1)", [""])).toBe(0);
    const revoked = await as(userA, async (c) => {
      await c.query("update calendar_feeds set revoked_at = now() where id = $1", [ids.calendar_feeds]);
      return (await c.query("select * from ical_feed($1)", [token])).rowCount;
    });
    expect(revoked).toBe(0);
  });

  it("B ziet het token van A niet en kan geen feed voor A maken", async () => {
    expect(await rowCount(userB, "select token from calendar_feeds where id = $1", [ids.calendar_feeds])).toBe(0);
    await expectDenied(userB, "insert into calendar_feeds (household_id) values ($1)", [householdA]);
  });

  it("B's eigen feed toont niets van A", async () => {
    const rows = await as(userB, async (c) => {
      const t = (await c.query("insert into calendar_feeds (household_id) values ($1) returning token", [householdB])).rows[0].token;
      return (await c.query("select * from ical_feed($1)", [t])).rows;
    });
    expect(rows).toHaveLength(0);
  });
});

describe("Visa-markering", () => {
  it("A kan een factuur als Visa markeren, B niet", async () => {
    const own = await rowCount(userA, "update bills set via_visa = true where id = $1", [ids.bills]);
    expect(own).toBe(1);
    expect(await rowCount(userB, "update bills set via_visa = true where id = $1", [ids.bills])).toBe(0);
  });
});

describe("categorieën", () => {
  const catId = async (hid: string, name: string) =>
    (await db.query("select id from bill_categories where household_id = $1 and name = $2", [hid, name])).rows[0]?.id as
      | string
      | undefined;

  it("registratie maakt de standaardcategorieën aan", async () => {
    const names = await as(userA, async (c) =>
      (await c.query<{ name: string }>("select name from bill_categories where household_id = $1", [householdA])).rows.map(
        (r) => r.name,
      ),
    );
    expect(names).toContain("Abonnementen");
    expect(names).toContain("Overig");
  });

  it("B ziet en wijzigt de categorieën van A niet", async () => {
    expect(await rowCount(userB, "select 1 from bill_categories where household_id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "update bill_categories set name = 'X' where household_id = $1", [householdA])).toBe(0);
    expect(await rowCount(userB, "delete from bill_categories where household_id = $1", [householdA])).toBe(0);
    await expectDenied(userB, "insert into bill_categories (household_id, name) values ($1, 'Hack')", [householdA]);
  });

  it("B kan de RPC's niet gebruiken op een categorie van A", async () => {
    const id = await catId(householdA, "Wonen");
    await expect(as(userB, (c) => c.query("select rename_bill_category($1, 'X')", [id]))).rejects.toThrow(/Onbekende/);
    await expect(as(userB, (c) => c.query("select delete_bill_category($1)", [id]))).rejects.toThrow(/Onbekende/);
  });

  it("hernoemen past facturen en vaste kosten mee aan", async () => {
    const id = await catId(householdA, "Wonen");
    await as(userA, async (c) => {
      await c.query("select rename_bill_category($1, 'Huis')", [id]);
      const bill = await c.query("select category from bills where id = $1", [ids.bills]);
      const tpl = await c.query("select category from recurring_bills where id = $1", [ids.recurring_bills]);
      expect(bill.rows[0].category).toBe("Huis");
      expect(tpl.rows[0].category).toBe("Huis");
    });
  });

  it("verwijderen zet facturen op Overig", async () => {
    const id = await catId(householdA, "Wonen");
    await as(userA, async (c) => {
      await c.query("select delete_bill_category($1)", [id]);
      const bill = await c.query("select category from bills where id = $1", [ids.bills]);
      expect(bill.rows[0].category).toBe("Overig");
      expect((await c.query("select 1 from bill_categories where id = $1", [id])).rowCount).toBe(0);
    });
  });

  it("Overig kan niet verwijderd of hernoemd worden", async () => {
    const id = await catId(householdA, "Overig");
    await expect(as(userA, (c) => c.query("select delete_bill_category($1)", [id]))).rejects.toThrow(/Overig/);
    await expect(as(userA, (c) => c.query("select rename_bill_category($1, 'X')", [id]))).rejects.toThrow(/Overig/);
    expect(await rowCount(userA, "delete from bill_categories where id = $1", [id])).toBe(0);
  });

  it("dubbele naam (hoofdletters negeren) wordt geweigerd", async () => {
    await expect(
      as(userA, (c) => c.query("insert into bill_categories (household_id, name) values ($1, 'abonnementen')", [householdA])),
    ).rejects.toThrow(/duplicate|unique/);
  });

  it("een eigen categorie kan op een factuur", async () => {
    await as(userA, async (c) => {
      await c.query("insert into bill_categories (household_id, name) values ($1, 'Kinderen')", [householdA]);
      const r = await c.query("update bills set category = 'Kinderen' where id = $1", [ids.bills]);
      expect(r.rowCount).toBe(1);
    });
  });
});
