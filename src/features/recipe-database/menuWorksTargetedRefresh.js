import { menuWorksReplacementIdentity } from "./menuWorksAuthoritativeReplacement.js";

function uniqueIdentityMap(rows = [], label = "rows") {
  const result = new Map();
  for (const row of rows) {
    const identity = menuWorksReplacementIdentity(row);
    if (result.has(identity)) throw new Error(`${label} contains a duplicate menu/station/MRN/portion identity: ${identity}`);
    result.set(identity, row);
  }
  return result;
}

function refreshedProfile(profile, row, source) {
  if (!profile) return null;
  return {
    ...profile,
    identity: {
      ...(profile.identity || {}),
      itemKey: row.item_key,
      mrn: String(row.mrn || "").trim(),
      rawMrn: String(row.mrn || "").trim(),
      portion: row.portion || "",
      menu: row.menu || "",
    },
    provenance: {
      ...(profile.provenance || {}),
      sourceFile: source.fileName,
      sourceSha256: source.sha256,
      sourceVersion: source.version,
      basis: "Targeted MenuWorks Fresh Five metadata refresh; existing culinary classifications preserved.",
    },
    persistenceStatus: "Stored with the shared Supabase recipe-item payload",
  };
}

export function buildTargetedMenuWorksRefresh(incomingRows = [], currentRows = [], source = {}, options = {}) {
  const allowedStations = new Set(options.allowedStations || []);
  const incomingByIdentity = uniqueIdentityMap(incomingRows, "Incoming refresh");
  const currentByIdentity = uniqueIdentityMap(currentRows, "Current menu scope");
  const unmatchedIncoming = [];

  for (const [identity, incoming] of incomingByIdentity) {
    if (allowedStations.size && !allowedStations.has(incoming.station)) {
      throw new Error(`Incoming refresh contains an out-of-scope station: ${incoming.station || "(blank)"}.`);
    }
    if (!currentByIdentity.has(identity)) unmatchedIncoming.push(incoming);
  }
  if (unmatchedIncoming.length) {
    const identities = unmatchedIncoming.map((row) => `${row.station} ${row.mrn} ${row.portion}`).join(", ");
    throw new Error(`Targeted refresh cannot add new identities without explicit approval: ${identities}`);
  }

  const updated = [];
  const rows = currentRows.map((current) => {
    const incoming = incomingByIdentity.get(menuWorksReplacementIdentity(current));
    if (!incoming) return current;
    const importedDescription = String(incoming.enticingDescription || "").trim();
    const next = {
      ...current,
      ...incoming,
      item_key: current.item_key,
      id: current.id ?? current.sourceRowId ?? current.item_key,
      enticingDescription: importedDescription || current.enticingDescription || "",
      menuWorksDescription: importedDescription,
      primaryDescriptionSource: importedDescription ? "menuworks-targeted-refresh" : current.primaryDescriptionSource,
      dataSource: "menuworks-targeted-refresh",
      sourceDataVersion: source.version,
      sourceFileName: source.fileName,
      sourceTruthName: "Authoritative MenuWorks targeted Fresh Five metadata refresh",
      sourceSha256: source.sha256,
    };
    next.culinaryProfile = refreshedProfile(current.culinaryProfile, next, source);
    updated.push(next);
    return next;
  });

  return {
    rows,
    updated,
    untouched: rows.filter((row) => !incomingByIdentity.has(menuWorksReplacementIdentity(row))),
    unmatchedIncoming,
  };
}
