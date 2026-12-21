import { buildOrderReceipt } from "./commissaryOrderReceipt.js";

export const receiptRowKey = (row) => JSON.stringify([row.station, row.name, row.mrn, row.unit, row.schedule]);

export function receiptQuantityRows(record) {
  const rows = new Map();
  if (!record) return rows;
  for (const row of buildOrderReceipt(record).rows) {
    const key = receiptRowKey(row);
    const previous = rows.get(key);
    rows.set(key, previous ? { ...row, quantity: Math.round((row.quantity + previous.quantity) * 10000) / 10000 } : row);
  }
  return rows;
}

export function changedDraftQuantities(baseline, record) {
  const before = receiptQuantityRows(baseline);
  const after = receiptQuantityRows(record);
  return [...new Set([...before.keys(), ...after.keys()])].flatMap(key => {
    const b = before.get(key), a = after.get(key);
    const savedQuantity = b?.quantity || 0, draftQuantity = a?.quantity || 0;
    return savedQuantity === draftQuantity ? [] : [{ ...(a || b), quantity: draftQuantity }];
  });
}
