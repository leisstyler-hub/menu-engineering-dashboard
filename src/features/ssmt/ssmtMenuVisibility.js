// Hibernation affects discovery only; it never removes saved menus or links.
export function menuIsAutoHibernated(menu, today = new Date()) {
  if (menu.type !== "Promotion" || !menu.activeEnd || menu.restoredActiveEnd === menu.activeEnd) return false;
  const end = new Date(`${menu.activeEnd}T23:59:59`);
  return Number.isFinite(end.getTime()) && end < today;
}

export function modifierSourceMenus(menus, today = new Date()) {
  return menus.filter(menu => !menu.hidden && menu.phase !== 'Hibernated' && !menuIsAutoHibernated(menu, today));
}
