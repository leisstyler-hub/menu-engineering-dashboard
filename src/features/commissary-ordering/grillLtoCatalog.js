// Generated from public/resources/Ingredient_Costing_12.14.xlsx.
// Run node scripts/build-commissary-grill-lto-catalog.mjs after the source workbook changes.

export const GRILL_LTO_PROGRAM = Object.freeze({
  "version": 2,
  "menu": "AMZ: Grill Core",
  "station": "Spotlights",
  "anchorWeekStart": "2026-11-16",
  "cycleLengthWeeks": 6,
  "effectiveDate": "2026-11-16",
  "coreDefaultStartWeek": "2026-11-16",
  "coreStartWeekByCafe": {
    "Atlas": "2026-11-09"
  },
  "eligibleCafes": [
    "Cricket",
    "Nessie",
    "Dawson",
    "Atlas",
    "Bingo",
    "Grace",
    "Blueshift",
    "Sonic",
    "Astra",
    "Day 1",
    "Nitro",
    "Re:Invent"
  ],
  "quantityIncrement": 1,
  "orderUnit": "sandwich",
  "source": "Supabase recipe_items + Ingredient Costing 12.14",
  "cycleWeeks": [
    {
      "week": 1,
      "setA": [
        {
          "mrn": "77139.72",
          "name": "ATX Burger"
        },
        {
          "mrn": "13773.6",
          "name": "Mushroom Swiss Burger"
        }
      ],
      "setB": [
        {
          "mrn": "77139.68",
          "name": "Diablo Burger"
        },
        {
          "mrn": "64908.6",
          "name": "Southwest Burger"
        }
      ]
    },
    {
      "week": 2,
      "setA": [
        {
          "mrn": "77139.68",
          "name": "Diablo Burger"
        },
        {
          "mrn": "64908.6",
          "name": "Southwest Burger"
        }
      ],
      "setB": [
        {
          "mrn": "107045.1",
          "name": "Brunch Burger"
        },
        {
          "mrn": "91861.2",
          "name": "BBQ Brisket Smashburger"
        }
      ]
    },
    {
      "week": 3,
      "setA": [
        {
          "mrn": "107045.1",
          "name": "Brunch Burger"
        },
        {
          "mrn": "91861.2",
          "name": "BBQ Brisket Smashburger"
        }
      ],
      "setB": [
        {
          "mrn": "63517.3",
          "name": "Teriyaki Bacon Burger"
        },
        {
          "mrn": "63329.3",
          "name": "Carolina BBQ Burger"
        }
      ]
    },
    {
      "week": 4,
      "setA": [
        {
          "mrn": "63517.3",
          "name": "Teriyaki Bacon Burger"
        },
        {
          "mrn": "63329.3",
          "name": "Carolina BBQ Burger"
        }
      ],
      "setB": [
        {
          "mrn": "78211.2",
          "name": "Blackened Steelhead Sandwich"
        },
        {
          "mrn": "165740.2",
          "name": "Spicy Fried Cod Sandwich on Brioche"
        }
      ]
    },
    {
      "week": 5,
      "setA": [
        {
          "mrn": "78211.2",
          "name": "Blackened Steelhead Sandwich"
        },
        {
          "mrn": "165740.2",
          "name": "Spicy Fried Cod Sandwich on Brioche"
        }
      ],
      "setB": [
        {
          "mrn": "77139.70",
          "name": "Chesapeake Chicken Sandwich"
        },
        {
          "mrn": "77139.69",
          "name": "Haystack Burger"
        }
      ]
    },
    {
      "week": 6,
      "setA": [
        {
          "mrn": "77139.70",
          "name": "Chesapeake Chicken Sandwich"
        },
        {
          "mrn": "77139.69",
          "name": "Haystack Burger"
        }
      ],
      "setB": [
        {
          "mrn": "77139.72",
          "name": "ATX Burger"
        },
        {
          "mrn": "13773.6",
          "name": "Mushroom Swiss Burger"
        }
      ]
    }
  ],
  "coreItems": [
    {
      "mrn": "147955.17",
      "name": "Smashburger",
      "category": "sandwich"
    },
    {
      "mrn": "77139.66",
      "name": "Smashburger With Cheese",
      "category": "sandwich"
    },
    {
      "mrn": "83088.1",
      "name": "Santa Fe Black Bean Burger",
      "category": "sandwich"
    },
    {
      "mrn": "107374.35",
      "name": "Nashville Hot Chicken Sandwich",
      "category": "sandwich"
    },
    {
      "mrn": "77139.67",
      "name": "Grilled Chicken Sandwich",
      "category": "sandwich"
    },
    {
      "mrn": "16811",
      "name": "Garden Salad",
      "category": "side"
    },
    {
      "mrn": "5294.29",
      "name": "Grilled Vegetables",
      "category": "side"
    }
  ],
  "itemPrepComponents": {
    "16811": [
      {
        "id": "grill-prep|ingredient|1247|ounce",
        "type": "ingredient",
        "mrn": "1247",
        "name": "Carrots, Fresh",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|53124|ounce",
        "type": "ingredient",
        "mrn": "53124",
        "name": "Cucumbers, English, Fresh, Sliced",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|7557|each",
        "type": "ingredient",
        "mrn": "7557",
        "name": "Tomatoes, Grape, Fresh",
        "quantity": 5,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|34052.3|cup",
        "type": "subrecipe",
        "mrn": "34052.3",
        "name": "EUR: Signature Salad Blend",
        "quantity": 1,
        "unit": "cup"
      }
    ],
    "77139.72": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1675|slice",
        "type": "ingredient",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.25,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|78123.7|ounce",
        "type": "subrecipe",
        "mrn": "78123.7",
        "name": "AMZ: Pickled Habanero Peppers",
        "quantity": 0.5,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|19294.5|tbsp",
        "type": "subrecipe",
        "mrn": "19294.5",
        "name": "EUR: Grilled Jalapeno Peppers",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|62183.1|ounce",
        "type": "subrecipe",
        "mrn": "62183.1",
        "name": "EUR: Grilled Poblano Peppers",
        "quantity": 0.5,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|168231|tbsp",
        "type": "subrecipe",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "13773.6": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1688|slice",
        "type": "ingredient",
        "mrn": "1688",
        "name": "Cheese, Swiss, Pre-Sliced, .75 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|14681.3|tbsp",
        "type": "subrecipe",
        "mrn": "14681.3",
        "name": "EUR: Roasted Garlic Aioli (Vegan Mayo)",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|76476.2|tbsp",
        "type": "subrecipe",
        "mrn": "76476.2",
        "name": "EUR: Roasted Mushrooms",
        "quantity": 3,
        "unit": "tbsp"
      }
    ],
    "77139.68": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1675|slice",
        "type": "ingredient",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|11315|ounce",
        "type": "subrecipe",
        "mrn": "11315",
        "name": "EUR: Pico de Gallo",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|77137.1|tbsp",
        "type": "subrecipe",
        "mrn": "77137.1",
        "name": "EURNA: Diablo Sauce",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|81169.1|ounce",
        "type": "subrecipe",
        "mrn": "81169.1",
        "name": "EURNA: Sriracha Mayonnaise, Vegan",
        "quantity": 1,
        "unit": "ounce"
      }
    ],
    "64908.6": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1675|slice",
        "type": "ingredient",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|1755|tbsp",
        "type": "ingredient",
        "mrn": "1755",
        "name": "Cilantro, Fresh",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|22403.7|tbsp",
        "type": "subrecipe",
        "mrn": "22403.7",
        "name": "EUR: Chipotle Mayonnaise",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|77960.2|ounce",
        "type": "subrecipe",
        "mrn": "77960.2",
        "name": "EUR: Pickled Red Onions",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|19294.11|ounce",
        "type": "subrecipe",
        "mrn": "19294.11",
        "name": "EURNA: Roasted Jalapeno Peppers",
        "quantity": 1,
        "unit": "ounce"
      }
    ],
    "107045.1": [
      {
        "id": "grill-prep|ingredient|183006|each",
        "type": "ingredient",
        "mrn": "183006",
        "name": "Bacon, Applewood, Sliced, 14/18 Ct, Hatfield, Raw",
        "quantity": 2,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1605|each",
        "type": "ingredient",
        "mrn": "1605",
        "name": "Cheese, American, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|162575|each",
        "type": "ingredient",
        "mrn": "162575",
        "name": "Egg, Fresh, Large, Cage Free, HFAC, Wilcox",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|144065|floz",
        "type": "subrecipe",
        "mrn": "144065",
        "name": "EUR: Bloody Mary Ketchup",
        "quantity": 1,
        "unit": "floz"
      },
      {
        "id": "grill-prep|subrecipe|77960.1|ounce",
        "type": "subrecipe",
        "mrn": "77960.1",
        "name": "Pickled Onions",
        "quantity": 2,
        "unit": "ounce"
      }
    ],
    "91861.2": [
      {
        "id": "grill-prep|ingredient|36857|ounce",
        "type": "ingredient",
        "mrn": "36857",
        "name": "Beef, Brisket, BBQ, Sliced, Austin Blues, FC",
        "quantity": 2,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1667|slice",
        "type": "ingredient",
        "mrn": "1667",
        "name": "Cheese, Cheddar, Mild, Great Lakes, Pre-Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|78836|tbsp",
        "type": "subrecipe",
        "mrn": "78836",
        "name": "EUR: Bourbon BBQ Sauce",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|17142.4|ounce",
        "type": "subrecipe",
        "mrn": "17142.4",
        "name": "EURNA: Crispy Fried Onions",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|76326|ounce",
        "type": "subrecipe",
        "mrn": "76326",
        "name": "EURNA: Sauteed Mushrooms",
        "quantity": 1,
        "unit": "ounce"
      }
    ],
    "63517.3": [
      {
        "id": "grill-prep|ingredient|183006|each",
        "type": "ingredient",
        "mrn": "183006",
        "name": "Bacon, Applewood, Sliced, 14/18 Ct, Hatfield, Raw",
        "quantity": 2,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|148538|slice",
        "type": "ingredient",
        "mrn": "148538",
        "name": "Cheese, Provolone, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|8262|slice",
        "type": "ingredient",
        "mrn": "8262",
        "name": "Pineapple, Fresh, Sliced",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|22403.7|tbsp",
        "type": "subrecipe",
        "mrn": "22403.7",
        "name": "EUR: Chipotle Mayonnaise",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|83233|tbsp",
        "type": "subrecipe",
        "mrn": "83233",
        "name": "EURNA: Teriyaki Sauce",
        "quantity": 1,
        "unit": "tbsp"
      }
    ],
    "63329.3": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|9165|slice",
        "type": "ingredient",
        "mrn": "9165",
        "name": "Cheese, Cheddar, Mild, Loaf, Great Lakes, Sliced, .5 oz",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|4183|cup",
        "type": "ingredient",
        "mrn": "4183",
        "name": "Onions, French Fried, Dried",
        "quantity": 0.5,
        "unit": "cup"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|76857|tbsp",
        "type": "subrecipe",
        "mrn": "76857",
        "name": "EURNA: Carolina Gold  BBQ Sauce",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "78211.2": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|191368|serving-s-",
        "type": "subrecipe",
        "mrn": "191368",
        "name": "AMZ: Blackened Steelhead Trout, 4.5oz",
        "quantity": 1,
        "unit": "serving(s)"
      },
      {
        "id": "grill-prep|subrecipe|168231|tbsp",
        "type": "subrecipe",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "165740.2": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.5,
        "unit": "tsp"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|136560.2|tbsp",
        "type": "subrecipe",
        "mrn": "136560.2",
        "name": "AMZ: Fresno Chile Hot Sauce",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|32208.2|serving-s-",
        "type": "subrecipe",
        "mrn": "32208.2",
        "name": "AMZ: Fried Cod",
        "quantity": 1,
        "unit": "serving(s)"
      },
      {
        "id": "grill-prep|subrecipe|187430.1|tbsp",
        "type": "subrecipe",
        "mrn": "187430.1",
        "name": "AMZ: Tarragon Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "77139.70": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1712|each",
        "type": "ingredient",
        "mrn": "1712",
        "name": "Chicken, Breast, Boneless, Skinless, 5 oz, Tyson, Raw",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|145477.1|tbsp",
        "type": "subrecipe",
        "mrn": "145477.1",
        "name": "AMZ: Chesapeake Aioli",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|101533.5|cup",
        "type": "subrecipe",
        "mrn": "101533.5",
        "name": "AMZ: Chesapeake Chicken Marinade",
        "quantity": 0.25,
        "unit": "cup"
      },
      {
        "id": "grill-prep|subrecipe|191493|tsp",
        "type": "subrecipe",
        "mrn": "191493",
        "name": "AMZ: Waste Not Salt",
        "quantity": 0.5,
        "unit": "tsp"
      }
    ],
    "77139.69": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|7775|ounce",
        "type": "ingredient",
        "mrn": "7775",
        "name": "Cheese, Havarti, Roth Kase",
        "quantity": 0.75,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|85770|g",
        "type": "ingredient",
        "mrn": "85770",
        "name": "Oil, Canola, Liquid Frying, Frilite",
        "quantity": 15.666667,
        "unit": "g"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|15372|ounce",
        "type": "ingredient",
        "mrn": "15372",
        "name": "Potatoes, Hash Brown, Shredded, McCain, Frozen",
        "quantity": 4,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|82193|tbsp",
        "type": "ingredient",
        "mrn": "82193",
        "name": "Seasoning, Mesquite, BBQ, McCormick",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|77537.1|ounce",
        "type": "subrecipe",
        "mrn": "77537.1",
        "name": "EURNA: Sweet and Smoky Sauce",
        "quantity": 2,
        "unit": "ounce"
      }
    ],
    "147955.17": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|168231|tbsp",
        "type": "subrecipe",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "77139.66": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|1605|slice",
        "type": "ingredient",
        "mrn": "1605",
        "name": "Cheese, American, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|147955.16|each",
        "type": "subrecipe",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|168231|tbsp",
        "type": "subrecipe",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "83088.1": [
      {
        "id": "grill-prep|ingredient|179508|scoop-16",
        "type": "ingredient",
        "mrn": "179508",
        "name": "Avocado, Hand Scooped, Wholly Avocado, Fresh",
        "quantity": 2,
        "unit": "scoop #16"
      },
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|170538|each",
        "type": "ingredient",
        "mrn": "170538",
        "name": "Burger, Meatless, Black Bean, Actual Veggies, 4 oz, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3762|each",
        "type": "ingredient",
        "mrn": "3762",
        "name": "Lettuce, Leaf, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|77960.2|ounce",
        "type": "subrecipe",
        "mrn": "77960.2",
        "name": "EUR: Pickled Red Onions",
        "quantity": 2,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|subrecipe|81315|ounce",
        "type": "subrecipe",
        "mrn": "81315",
        "name": "EURNA: Pickled Jalapenos",
        "quantity": 1,
        "unit": "ounce"
      }
    ],
    "107374.35": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|191189|each",
        "type": "ingredient",
        "mrn": "191189",
        "name": "Chicken, Breast, Fillet, Breaded, Spicy, 4oz, Koch, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|108406|tbsp",
        "type": "ingredient",
        "mrn": "108406",
        "name": "Mayo, Vegan, Hellmann's, Bulk",
        "quantity": 2,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|85770|g",
        "type": "ingredient",
        "mrn": "85770",
        "name": "Oil, Canola, Liquid Frying, Frilite",
        "quantity": 1,
        "unit": "g"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|120180.3|tbsp",
        "type": "subrecipe",
        "mrn": "120180.3",
        "name": "EUR: Nashville Hot Sauce for Chicken",
        "quantity": 1.5,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|subrecipe|18179.1|cup",
        "type": "subrecipe",
        "mrn": "18179.1",
        "name": "EURNA: Vinegar Coleslaw",
        "quantity": 0.5,
        "unit": "cup"
      }
    ],
    "77139.67": [
      {
        "id": "grill-prep|ingredient|31228|each",
        "type": "ingredient",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|3764|each",
        "type": "ingredient",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|166043|slice",
        "type": "ingredient",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|ingredient|225846|each",
        "type": "ingredient",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each"
      },
      {
        "id": "grill-prep|ingredient|56055|slice",
        "type": "ingredient",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice"
      },
      {
        "id": "grill-prep|subrecipe|144591.1|each",
        "type": "subrecipe",
        "mrn": "144591.1",
        "name": "AMZ: Grilled Chicken Breast",
        "quantity": 1,
        "unit": "each"
      },
      {
        "id": "grill-prep|subrecipe|168231|tbsp",
        "type": "subrecipe",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp"
      }
    ],
    "5294.29": [
      {
        "id": "grill-prep|ingredient|4123|ounce",
        "type": "ingredient",
        "mrn": "4123",
        "name": "Mushrooms, Portobello, Fresh",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|169286|tbsp",
        "type": "ingredient",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.166667,
        "unit": "tbsp"
      },
      {
        "id": "grill-prep|ingredient|4253|ounce",
        "type": "ingredient",
        "mrn": "4253",
        "name": "Onions, Red, Fresh, Each Ring, 1/4\"",
        "quantity": 0.666667,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|8065|ounce",
        "type": "ingredient",
        "mrn": "8065",
        "name": "Peppers, Bell, Red, Fresh",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|7411|tsp",
        "type": "ingredient",
        "mrn": "7411",
        "name": "Salt, Kosher",
        "quantity": 0.027778,
        "unit": "tsp"
      },
      {
        "id": "grill-prep|ingredient|7390|tsp",
        "type": "ingredient",
        "mrn": "7390",
        "name": "Spice, Pepper, Black, Ground",
        "quantity": 0.027778,
        "unit": "tsp"
      },
      {
        "id": "grill-prep|ingredient|55272|ounce",
        "type": "ingredient",
        "mrn": "55272",
        "name": "Squash, Yellow, Fresh, Bias Cut, Halved, 1/2\"",
        "quantity": 1,
        "unit": "ounce"
      },
      {
        "id": "grill-prep|ingredient|7462|ounce",
        "type": "ingredient",
        "mrn": "7462",
        "name": "Squash, Zucchini, Fresh, Bias Cut, Halved, 1/2\"",
        "quantity": 1.083333,
        "unit": "ounce"
      }
    ]
  },
  "itemTransferComponents": {
    "16811": [
      {
        "id": "grill-transfer|ingredient|1247",
        "mrn": "1247",
        "name": "Carrots, Fresh",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.1188,
        "costStatus": "Needs review",
        "costReview": "Substitute price source requires operator review.",
        "priceSourceRecipeMrn": "5887",
        "priceSourceRecipeName": "Ingredient: Carrots, Baby, Whole, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 114793,
        "priceSourceConversion": "1 ounce = 0.0625 pound; 0.0625 × $1.900000/pound = $0.1188 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|53124",
        "mrn": "53124",
        "name": "Cucumbers, English, Fresh, Sliced",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|7557",
        "mrn": "7557",
        "name": "Tomatoes, Grape, Fresh",
        "quantity": 5,
        "unit": "each",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|34052.3",
        "mrn": "34052.3",
        "name": "EUR: Signature Salad Blend",
        "quantity": 1,
        "unit": "cup",
        "costPerPortion": 0.38,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.72": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1675",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.15,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "240589",
        "priceSourceRecipeName": "Ingredient: Cheese, Pepper Jack, Pre-Sliced, .75 oz, Great Lakes",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 123731,
        "priceSourceConversion": "1 slice = 1 slice; 1 × $0.150000/slice = $0.1500 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.25,
        "unit": "tbsp",
        "costPerPortion": 0.0125,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "0.25 tbsp = 0.125 floz; 0.125 × $0.100000/floz = $0.0125 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|78123.7",
        "mrn": "78123.7",
        "name": "AMZ: Pickled Habanero Peppers",
        "quantity": 0.5,
        "unit": "ounce",
        "costPerPortion": 0.21,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|19294.5",
        "mrn": "19294.5",
        "name": "EUR: Grilled Jalapeno Peppers",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|62183.1",
        "mrn": "62183.1",
        "name": "EUR: Grilled Poblano Peppers",
        "quantity": 0.5,
        "unit": "ounce",
        "costPerPortion": 0.085,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|168231",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.14,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "13773.6": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1688",
        "mrn": "1688",
        "name": "Cheese, Swiss, Pre-Sliced, .75 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|14681.3",
        "mrn": "14681.3",
        "name": "EUR: Roasted Garlic Aioli (Vegan Mayo)",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.22,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|76476.2",
        "mrn": "76476.2",
        "name": "EUR: Roasted Mushrooms",
        "quantity": 3,
        "unit": "tbsp",
        "costPerPortion": 0.7875,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.68": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1675",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.15,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "240589",
        "priceSourceRecipeName": "Ingredient: Cheese, Pepper Jack, Pre-Sliced, .75 oz, Great Lakes",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 123731,
        "priceSourceConversion": "1 slice = 1 slice; 1 × $0.150000/slice = $0.1500 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|11315",
        "mrn": "11315",
        "name": "EUR: Pico de Gallo",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|77137.1",
        "mrn": "77137.1",
        "name": "EURNA: Diablo Sauce",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.22,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|81169.1",
        "mrn": "81169.1",
        "name": "EURNA: Sriracha Mayonnaise, Vegan",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.18,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "64908.6": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1675",
        "mrn": "1675",
        "name": "Cheese, Pepper Jack, Loaf, Great Lakes, Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.15,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "240589",
        "priceSourceRecipeName": "Ingredient: Cheese, Pepper Jack, Pre-Sliced, .75 oz, Great Lakes",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 123731,
        "priceSourceConversion": "1 slice = 1 slice; 1 × $0.150000/slice = $0.1500 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|1755",
        "mrn": "1755",
        "name": "Cilantro, Fresh",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63600",
        "priceSourceRecipeName": "Ingredient: Cilantro, Chopped, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 128920,
        "priceSourceConversion": "1 tbsp = 1 tbsp; 1 × $0.030000/tbsp = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|22403.7",
        "mrn": "22403.7",
        "name": "EUR: Chipotle Mayonnaise",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.2,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|77960.2",
        "mrn": "77960.2",
        "name": "EUR: Pickled Red Onions",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|19294.11",
        "mrn": "19294.11",
        "name": "EURNA: Roasted Jalapeno Peppers",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.16,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "107045.1": [
      {
        "id": "grill-transfer|ingredient|183006",
        "mrn": "183006",
        "name": "Bacon, Applewood, Sliced, 14/18 Ct, Hatfield, Raw",
        "quantity": 2,
        "unit": "each",
        "costPerPortion": 0.69,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "144624.10",
        "priceSourceRecipeName": "EUR: Maple Bacon Ketchup (plus 1)",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 95242,
        "priceSourceConversion": "2 each = 2 each; 2 × $0.345000/each = $0.6900 per finished portion",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1605",
        "mrn": "1605",
        "name": "Cheese, American, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|162575",
        "mrn": "162575",
        "name": "Egg, Fresh, Large, Cage Free, HFAC, Wilcox",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|144065",
        "mrn": "144065",
        "name": "EUR: Bloody Mary Ketchup",
        "quantity": 1,
        "unit": "floz",
        "costPerPortion": 0.09,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|77960.1",
        "mrn": "77960.1",
        "name": "Pickled Onions",
        "quantity": 2,
        "unit": "ounce",
        "costPerPortion": 0.3,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "91861.2": [
      {
        "id": "grill-transfer|ingredient|36857",
        "mrn": "36857",
        "name": "Beef, Brisket, BBQ, Sliced, Austin Blues, FC",
        "quantity": 2,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1667",
        "mrn": "1667",
        "name": "Cheese, Cheddar, Mild, Great Lakes, Pre-Sliced, .75 oz",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.15,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "247322",
        "priceSourceRecipeName": "Ingredient: Cheese, Cheddar, Great Lakes, Pre-Sliced, .75 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 118375,
        "priceSourceConversion": "1 slice = 1 slice; 1 × $0.150000/slice = $0.1500 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|78836",
        "mrn": "78836",
        "name": "EUR: Bourbon BBQ Sauce",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.33,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|17142.4",
        "mrn": "17142.4",
        "name": "EURNA: Crispy Fried Onions",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.1,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|76326",
        "mrn": "76326",
        "name": "EURNA: Sauteed Mushrooms",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.35,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "63517.3": [
      {
        "id": "grill-transfer|ingredient|183006",
        "mrn": "183006",
        "name": "Bacon, Applewood, Sliced, 14/18 Ct, Hatfield, Raw",
        "quantity": 2,
        "unit": "each",
        "costPerPortion": 0.69,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "144624.10",
        "priceSourceRecipeName": "EUR: Maple Bacon Ketchup (plus 1)",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 95242,
        "priceSourceConversion": "2 each = 2 each; 2 × $0.345000/each = $0.6900 per finished portion",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|148538",
        "mrn": "148538",
        "name": "Cheese, Provolone, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.11,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "228019",
        "priceSourceRecipeName": "Ingredient: Cheese, Provolone, Pre-Sliced, .5 oz, Great Lakes",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 124034,
        "priceSourceConversion": "1 slice = 1 slice; 1 × $0.110000/slice = $0.1100 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|8262",
        "mrn": "8262",
        "name": "Pineapple, Fresh, Sliced",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|22403.7",
        "mrn": "22403.7",
        "name": "EUR: Chipotle Mayonnaise",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.2,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|83233",
        "mrn": "83233",
        "name": "EURNA: Teriyaki Sauce",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "63329.3": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|9165",
        "mrn": "9165",
        "name": "Cheese, Cheddar, Mild, Loaf, Great Lakes, Sliced, .5 oz",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|4183",
        "mrn": "4183",
        "name": "Onions, French Fried, Dried",
        "quantity": 0.5,
        "unit": "cup",
        "costPerPortion": 0.32,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "65280.1",
        "priceSourceRecipeName": "Ingredient: Onions, French Fried, Canned",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 218896,
        "priceSourceConversion": "0.5 cup = 8 tbsp; 8 × $0.040000/tbsp = $0.3200 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|76857",
        "mrn": "76857",
        "name": "EURNA: Carolina Gold  BBQ Sauce",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "78211.2": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0.04,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "1 slice = 1 each; 1 × $0.040000/each = $0.0400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|191368",
        "mrn": "191368",
        "name": "AMZ: Blackened Steelhead Trout, 4.5oz",
        "quantity": 1,
        "unit": "serving(s)",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|168231",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.14,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "165740.2": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.5,
        "unit": "tsp",
        "costPerPortion": 0.0083,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "0.5 tsp = 0.08333333 floz; 0.08333333 × $0.100000/floz = $0.0083 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|136560.2",
        "mrn": "136560.2",
        "name": "AMZ: Fresno Chile Hot Sauce",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.21,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|32208.2",
        "mrn": "32208.2",
        "name": "AMZ: Fried Cod",
        "quantity": 1,
        "unit": "serving(s)",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|187430.1",
        "mrn": "187430.1",
        "name": "AMZ: Tarragon Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.23,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.70": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1712",
        "mrn": "1712",
        "name": "Chicken, Breast, Boneless, Skinless, 5 oz, Tyson, Raw",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.08,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "2 slice = 2 each; 2 × $0.040000/each = $0.0800 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|145477.1",
        "mrn": "145477.1",
        "name": "AMZ: Chesapeake Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.21,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|101533.5",
        "mrn": "101533.5",
        "name": "AMZ: Chesapeake Chicken Marinade",
        "quantity": 0.25,
        "unit": "cup",
        "costPerPortion": 0.2875,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|191493",
        "mrn": "191493",
        "name": "AMZ: Waste Not Salt",
        "quantity": 0.5,
        "unit": "tsp",
        "costPerPortion": 0.01,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.69": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|7775",
        "mrn": "7775",
        "name": "Cheese, Havarti, Roth Kase",
        "quantity": 0.75,
        "unit": "ounce",
        "costPerPortion": 0.2175,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "45467.5",
        "priceSourceRecipeName": "Ingredient: Cheese, Havarti, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 120761,
        "priceSourceConversion": "0.75 ounce = 0.75 ounce; 0.75 × $0.290000/ounce = $0.2175 per finished portion",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|85770",
        "mrn": "85770",
        "name": "Oil, Canola, Liquid Frying, Frilite",
        "quantity": 15.666667,
        "unit": "g",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.08,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "2 slice = 2 each; 2 × $0.040000/each = $0.0800 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|15372",
        "mrn": "15372",
        "name": "Potatoes, Hash Brown, Shredded, McCain, Frozen",
        "quantity": 4,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|82193",
        "mrn": "82193",
        "name": "Seasoning, Mesquite, BBQ, McCormick",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|77537.1",
        "mrn": "77537.1",
        "name": "EURNA: Sweet and Smoky Sauce",
        "quantity": 2,
        "unit": "ounce",
        "costPerPortion": 0.413333,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "147955.17": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.08,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "2 slice = 2 each; 2 × $0.040000/each = $0.0800 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|168231",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.14,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.66": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|1605",
        "mrn": "1605",
        "name": "Cheese, American, Pre-Sliced, .5 oz, Great Lakes",
        "quantity": 1,
        "unit": "slice",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111006"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.08,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "2 slice = 2 each; 2 × $0.040000/each = $0.0800 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|147955.16",
        "mrn": "147955.16",
        "name": "AMZ: Smashburger Patty",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.55,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|168231",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.14,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "83088.1": [
      {
        "id": "grill-transfer|ingredient|179508",
        "mrn": "179508",
        "name": "Avocado, Hand Scooped, Wholly Avocado, Fresh",
        "quantity": 2,
        "unit": "scoop #16",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|170538",
        "mrn": "170538",
        "name": "Burger, Meatless, Black Bean, Actual Veggies, 4 oz, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.3417,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "8431.14",
        "priceSourceRecipeName": "EUR: G&G Black Bean Burger on Brioche",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 107028,
        "priceSourceConversion": "1 each = 1 each; 1 × $1.341667/each = $1.3417 per finished portion",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|3762",
        "mrn": "3762",
        "name": "Lettuce, Leaf, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.07,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14957",
        "priceSourceRecipeName": "Ingredient: Lettuce, Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 182244,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.070000/each = $0.0700 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|77960.2",
        "mrn": "77960.2",
        "name": "EUR: Pickled Red Onions",
        "quantity": 2,
        "unit": "ounce",
        "costPerPortion": null,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|81315",
        "mrn": "81315",
        "name": "EURNA: Pickled Jalapenos",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0.64,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "107374.35": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|191189",
        "mrn": "191189",
        "name": "Chicken, Breast, Fillet, Breaded, Spicy, 4oz, Koch, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.54,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "226415",
        "priceSourceRecipeName": "Ingredient: Chicken, Breast, Fillet, Breaded, Spicy, 4 oz, Koch, Fried",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 126651,
        "priceSourceConversion": "1 each = 1 each; 1 × $1.540000/each = $1.5400 per finished portion",
        "glCode": "4111003"
      },
      {
        "id": "grill-transfer|ingredient|108406",
        "mrn": "108406",
        "name": "Mayo, Vegan, Hellmann's, Bulk",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.2,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "108718",
        "priceSourceRecipeName": "Ingredient: Mayo, Vegan",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 185506,
        "priceSourceConversion": "2 tbsp = 2 tbsp; 2 × $0.100000/tbsp = $0.2000 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|85770",
        "mrn": "85770",
        "name": "Oil, Canola, Liquid Frying, Frilite",
        "quantity": 1,
        "unit": "g",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|120180.3",
        "mrn": "120180.3",
        "name": "EUR: Nashville Hot Sauce for Chicken",
        "quantity": 1.5,
        "unit": "tbsp",
        "costPerPortion": 0.165,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|18179.1",
        "mrn": "18179.1",
        "name": "EURNA: Vinegar Coleslaw",
        "quantity": 0.5,
        "unit": "cup",
        "costPerPortion": 0.26,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "77139.67": [
      {
        "id": "grill-transfer|ingredient|31228",
        "mrn": "31228",
        "name": "Bun, Brioche, Vegan, 2.57 oz, La Brea, Frozen",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.68,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "1646.8",
        "priceSourceRecipeName": "Ingredient: Bun, Brioche, 2.57 oz",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 106523,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.680000/each = $0.6800 per finished portion",
        "glCode": "4111009"
      },
      {
        "id": "grill-transfer|ingredient|3764",
        "mrn": "3764",
        "name": "Lettuce, Iceberg, Individual Leaf, Fresh",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "184228",
        "priceSourceRecipeName": "Ingredient: Lettuce, Iceberg, Individual Leaf, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 181982,
        "priceSourceConversion": "1 each = 1 each; 1 × $0.030000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 1,
        "unit": "tbsp",
        "costPerPortion": 0.05,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "1 tbsp = 0.5 floz; 0.5 × $0.100000/floz = $0.0500 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|166043",
        "mrn": "166043",
        "name": "Onions, Red, Fresh, Each Slice, 1/4\"",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.08,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "14918",
        "priceSourceRecipeName": "Ingredient: Onions, Red, Each Slice, Fresh",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 222627,
        "priceSourceConversion": "2 slice = 2 each; 2 × $0.040000/each = $0.0800 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|225846",
        "mrn": "225846",
        "name": "Pickles, Dill Chips, Kosher, Block & Barrel, Bulk",
        "quantity": 3,
        "unit": "each",
        "costPerPortion": 0.03,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "63438.8",
        "priceSourceRecipeName": "Ingredient: Pickles, Dill Chips, Kosher, Block & Barrel",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 248976,
        "priceSourceConversion": "3 each = 3 each; 3 × $0.010000/each = $0.0300 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|56055",
        "mrn": "56055",
        "name": "Tomatoes, 5x6, Fresh, Sliced",
        "quantity": 2,
        "unit": "slice",
        "costPerPortion": 0.24,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "57721.2",
        "priceSourceRecipeName": "Ingredient: Tomatoes, 5x6, Fresh, Sliced",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 65220,
        "priceSourceConversion": "2 slice = 2 slice; 2 × $0.120000/slice = $0.2400 per finished portion",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|subrecipe|144591.1",
        "mrn": "144591.1",
        "name": "AMZ: Grilled Chicken Breast",
        "quantity": 1,
        "unit": "each",
        "costPerPortion": 1.38,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      },
      {
        "id": "grill-transfer|subrecipe|168231",
        "mrn": "168231",
        "name": "EUR: Upcycled Chow Chow Aioli",
        "quantity": 2,
        "unit": "tbsp",
        "costPerPortion": 0.14,
        "costStatus": "Unknown / Needs review",
        "costReview": "",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111011"
      }
    ],
    "5294.29": [
      {
        "id": "grill-transfer|ingredient|4123",
        "mrn": "4123",
        "name": "Mushrooms, Portobello, Fresh",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|169286",
        "mrn": "169286",
        "name": "Oil, Canola, 100%",
        "quantity": 0.166667,
        "unit": "tbsp",
        "costPerPortion": 0.0083,
        "costStatus": "Source backed",
        "costReview": "",
        "priceSourceRecipeMrn": "47805.3",
        "priceSourceRecipeName": "Ingredient: Oil, Canola",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 199951,
        "priceSourceConversion": "0.16666667 tbsp = 0.08333333 floz; 0.08333333 × $0.100000/floz = $0.0083 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|4253",
        "mrn": "4253",
        "name": "Onions, Red, Fresh, Each Ring, 1/4\"",
        "quantity": 0.666667,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|8065",
        "mrn": "8065",
        "name": "Peppers, Bell, Red, Fresh",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|7411",
        "mrn": "7411",
        "name": "Salt, Kosher",
        "quantity": 0.027778,
        "unit": "tsp",
        "costPerPortion": 0.0022,
        "costStatus": "Needs review",
        "costReview": "Substitute price source requires operator review.",
        "priceSourceRecipeMrn": "63326.1",
        "priceSourceRecipeName": "Ingredient: Salt, Sea, Himalayan, Ground, Fine",
        "priceSourceSheet": "Ingredient Usage Combined",
        "priceSourceRow": 280699,
        "priceSourceConversion": "0.02777778 tsp = 0.02777778 tsp; 0.02777778 × $0.080000/tsp = $0.0022 per finished portion",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|7390",
        "mrn": "7390",
        "name": "Spice, Pepper, Black, Ground",
        "quantity": 0.027778,
        "unit": "tsp",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111005"
      },
      {
        "id": "grill-transfer|ingredient|55272",
        "mrn": "55272",
        "name": "Squash, Yellow, Fresh, Bias Cut, Halved, 1/2\"",
        "quantity": 1,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      },
      {
        "id": "grill-transfer|ingredient|7462",
        "mrn": "7462",
        "name": "Squash, Zucchini, Fresh, Bias Cut, Halved, 1/2\"",
        "quantity": 1.083333,
        "unit": "ounce",
        "costPerPortion": 0,
        "costStatus": "Unknown / Needs review",
        "costReview": "Canonical ingredient price unavailable.",
        "priceSourceRecipeMrn": "",
        "priceSourceRecipeName": "",
        "priceSourceSheet": "",
        "priceSourceRow": null,
        "priceSourceConversion": "",
        "glCode": "4111012"
      }
    ]
  }
});

export const GRILL_LTO_ITEM_MRNS = Object.freeze([...new Set([...GRILL_LTO_PROGRAM.cycleWeeks.flatMap((week) => [...week.setA, ...week.setB]), ...GRILL_LTO_PROGRAM.coreItems].map((item) => item.mrn))]);
export const GRILL_LTO_PREP_ITEM_IDS = Object.freeze([...new Set(Object.values(GRILL_LTO_PROGRAM.itemPrepComponents).flat().map((item) => item.id))]);
