// Alex confirmed the Lotus roll removal, Buzz 6a162b6dda72c921f198cd3e8459dc12e50977bb94d98166365544b2d8b59a5c.
// Read-time ordering/output policy; source recipes and stored order records remain intact.
export function isExcludedGlobalOrderItem(item = {}) {
  return item.id === "global|amz-lotus|78386.13|1-each"
    || (item.menu === "AMZ: Lotus" && String(item.mrn || "") === "78386.13");
}
