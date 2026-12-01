// W&P does not render raw workbook cells, nutrition panels or document attachments.
// Preserve every other normalized source field for calculations and exports.
export function compactWpRow(row) {
 const {menuWorksRaw,nutrition,nutritionDailyValues,mealPatternContributions,documents,...planning}=row;
 return planning;
}
