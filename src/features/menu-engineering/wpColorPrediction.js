import catalogHints from '../../data/wpColorPlanningHints.json' with {type:'json'};
// A planning prediction from the served food's name, never a reviewed color or
// a claim that an ingredient's color survived preparation.
const rules = [
  ['Green', 'green sauce or vegetable', /\b(pesto|chimichurri|guacamole|avocado|spinach|palak|saag|kale|broccoli|asparagus|edamame|peas?|green beans?|cilantro chutney|tabbouleh)\b/i],
  ['Purple', 'beet or purple vegetable', /\b(beets?|purple cabbage|purple potatoes?)\b/i],
  ['Red', 'red sauce or tomato base', /\b(tomato|marinara|pomodoro|arrabbiata|gochujang|harissa|romesco|salsa roja|red pepper|red curry)\b/i],
  ['Red', 'named red sauce or fruit', /\b(jalfrezi|cranberr(?:y|ies)|raspberr(?:y|ies)|strawberr(?:y|ies)|cherr(?:y|ies)|pomegranate)\b/i],
  ['Red', 'fermented chili or salsa', /\b(kimchi|szechuan|sichuan|fire cracker sauce|habanero salsa|molcajete salsa|orange peel chicken)\b/i],
  ['Orange', 'orange vegetable or sauce', /\b(carrots?|butternut|pumpkin|sweet potatoes?|makhni|tikka masala|butter chicken|aji amarillo)\b/i],
  ['Yellow', 'yellow grain, fruit or spice', /\b(corn|polenta|saffron|turmeric|pineapple|mango|banana|lemon curd|yellow curry|moilee|aloo gobhi|agave|honey)\b/i],
  ['Brown', 'dark sauce or cooked preparation', /\b(bulgogi|jajangmyeon|tonkotsu|teriyaki|barbecue|bbq|mole|soy glaze|mushrooms?|chocolate|coffee)\b/i],
  ['Brown', 'dark sauce, broth or noodles', /\b(ramen|yakisoba|jajangmyeon|stew|gravy|chili|curry|masala|bibimbap|tamarind|rajma|ssamjang|unagi sauce)\b/i],
  ['Brown', 'dark soy or onion sauce', /\b(soy sauce|shoyu|ponzu|black pepper chicken|general tso|marsala|caramelized onion|balsamic glaze|balsamic vinegar glace)\b/i],
  ['White/Cream', 'cream soup or chowder', /\b(chowder|cream of|cream soup)\b/i],
  ['Brown', 'dark bean or miso soup', /\b(black bean soup|miso soup|french onion soup|gumbo)\b/i],
  ['Brown', 'bread exterior', /\b(burritos?|wraps?|sandwich(?:es)?|tacos?|paninis?|tortas?|burgers?|telera|sourdough|grinders?|cubano|blta|blt)\b/i],
  ['White/Cream', 'pale sauce, dairy or tofu', /\b(hummus|tahini|tzatziki|raita|yogurt|yoghurt|toum|alfredo|bechamel|béchamel|korma|kurma|paneer|tofu|coconut cream|creamy sauce|cream cheese|mayo(?:nnaise)?|feta|halloumi|baba ghanoush|beurre blanc|garlic sauce|blue cheese|cotija|brie|mozzarella|ricotta|compound butter)\b/i],
  ['Brown', 'named cooked meat', /\b(beef|lamb|pork|bacon|sausage)\b/i],
  ['Green', 'named leafy or cucumber dish', /\b(cucumber|zucchini|lettuce|arugula|rocket|mixed greens|garden salad)\b/i],
  ['Green', 'named green garnish or slaw', /\b(cilantro slaw|daikon slaw|pickles?|jalapeños?|jalapenos?|broccolini|collard greens?|cher[m]?oula)\b/i],
  ['Purple', 'dark olive', /\bkalamata olives?\b/i],
  ['Yellow', 'named egg or lentil dish', /\b(eggs?|omelettes?|dal|lentils?|chana|chickpeas?)\b/i],
  ['Purple', 'named purple fruit', /\b(blueberr(?:y|ies)|blackberr(?:y|ies))\b/i],
  ['Brown', 'named nut or grain topping', /\b(pecans?|granola|nutella|peanut butter|almond butter|chia seeds?|oatmeal|oats|pistachios?)\b/i],
  ['Brown', 'brown dried fruit or potato', /\b(raisins?|potatoes? o.?brien|hash browns?|home fries)\b/i],
  ['Yellow', 'named mustard or cooked potato', /\b(mustard|french fries|loaded fries|potato chips|tater tots|potatoes?|esquites)\b/i],
  ['Orange', 'named cooked seafood', /\b(shrimp|prawns?|salmon)\b/i],
  ['White/Cream', 'named white fish', /\b(mahi mahi|cod|halibut|whitefish|tilapia|scallops?)\b/i],
  ['Yellow', 'named egg preparation', /\b(quiche|frittata)\b/i],
  ['Green', 'named chopped salad', /\b(kachumbar|coleslaw)\b/i],
  ['Brown', 'named cooked dish', /\b(chettinad|huli|kofta|souvlaki|scampi)\b/i],
  ['Brown', 'browned fried or baked food', /\b(chips|flatbreads?|pizzas?|quesadillas?|churros?|falafel|pakora|cornbread|hush puppies|dumplings?|doughnuts?|fried rice|breaded|tenders?|carne asada|al pastor|cochinita pibil)\b/i],
  ['White/Cream', 'plain pale starch', /\b(plain rice|basmati rice|jasmine rice|white rice|mashed potatoes?|cauliflower rice)\b/i],
  ['Brown', 'browned bread or baked good', /\b(bagels?|breads?|naan|rolls?|croissants?|cookies?|cakes?|pancakes?|waffles?|pastr(?:y|ies)|toast|samosas?|kebabs?)\b/i],
  ['Brown', 'seared or roasted food', /\b(grilled|roasted|seared|braised|fried|crispy|toasted|baked)\b/i],
  ['Brown', 'named cooked poultry', /\b(chicken|turkey)\b/i],
  ['Green', 'named salad', /\bsalad\b/i],
  ['Brown', 'sauced noodles', /\bnoodles?\b/i],
  ['White/Cream', 'plain rice or pasta', /\b(rice|pasta|gnocchi|quinoa|couscous)\b/i],
  ['Brown', 'brewed black tea', /\bblack tea\b/i],
];

// Bounded estimates for catalog names whose conventional appearance is not
// captured by a generic token. These remain Proposed wheel hints, not evidence.
const identityKey=(menu,mrn,portion)=>JSON.stringify([String(menu||'').trim().toLowerCase(),String(mrn??''),String(portion||'').trim().toLowerCase()]);
const catalogByIdentity=new Map(catalogHints.records.map(r=>[identityKey(r.menu,r.mrn,r.portion),r]));

export function predictPlanningColor(food = {}) {
  const name = String(food.name || food.item || '').trim();
  if (!name) return null;
  const hint=(food.menus||[]).map(menu=>catalogByIdentity.get(identityKey(menu,food.mrn,food.portion))).find(r=>r?.item===name);
  if(hint)return {tag:hint.color,rule:'exact catalog row planning accent',phrase:name};
  if (/\b(mixed vegetables|grilled vegetables|mezze platter|jewelled rice|rainbow|assorted)\b/i.test(name)) return null;
  for (const [tag, rule, pattern] of rules) {
    const match = name.match(pattern);
    if (match) return {tag, rule, phrase: match[0]};
  }
  return null;
}
