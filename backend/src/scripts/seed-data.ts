import type { ModifierGroup } from "../types/domain.js";

interface SeedDish {
  name: string;
  description: string;
  category: string;
  basePrice: number;
  keywords: string[];
  modifierGroups?: ModifierGroup[];
}

interface SeedRestaurant {
  slug: string;
  name: string;
  description: string;
  cuisines: string[];
  address: string;
  phone: string;
  email: string;
  openingHours: string;
  menu: SeedDish[];
}

const chooseOne = (name: string, options: [name: string, price: number][]): ModifierGroup => ({
  name,
  required: true,
  multiple: false,
  minSelection: 1,
  maxSelection: 1,
  options: options.map(([option, price]) => ({ name: option, price })),
});

const addOns = (name: string, options: [name: string, price: number][]): ModifierGroup => ({
  name,
  required: false,
  multiple: true,
  minSelection: 0,
  maxSelection: options.length,
  options: options.map(([option, price]) => ({ name: option, price })),
});

const spiceLevel = chooseOne("Spice Level", [
  ["Mild", 0],
  ["Medium", 0],
  ["Hot", 0],
]);

export const SEED_RESTAURANTS: SeedRestaurant[] = [
  {
    slug: "food-paradise",
    name: "Food Paradise",
    description: "Pizzas, burgers and filling combos.",
    cuisines: ["Pizza", "Burgers"],
    address: "Banjara Hills, Hyderabad",
    phone: "9876543210",
    email: "orders@foodparadise.example",
    openingHours: "10:00 AM - 11:00 PM",
    menu: [
      {
        name: "Margherita Pizza",
        description: "Classic cheese pizza",
        category: "Pizza",
        basePrice: 299,
        keywords: ["pizza", "cheese", "veg", "italian"],
        modifierGroups: [
          chooseOne("Size", [
            ["Small", 0],
            ["Medium", 80],
            ["Large", 150],
          ]),
          addOns("Extra Toppings", [
            ["Extra Cheese", 40],
            ["Olives", 30],
            ["Jalapenos", 30],
          ]),
        ],
      },
      {
        name: "Chicken Combo",
        description: "A burger or wrap with a side",
        category: "Combos",
        basePrice: 399,
        keywords: ["combo", "burger", "fries"],
        modifierGroups: [
          {
            ...chooseOne("Entree", []),
            options: [
              {
                name: "Burger",
                price: 0,
                modifierGroups: [
                  chooseOne("Patty", [
                    ["Grilled Chicken", 0],
                    ["Crispy Chicken", 30],
                  ]),
                ],
              },
              { name: "Wrap", price: 0 },
            ],
          },
          chooseOne("Side", [
            ["Fries", 0],
            ["Salad", 20],
          ]),
        ],
      },
      {
        name: "Classic Veg Burger",
        description: "Crisp vegetable patty, lettuce and house sauce",
        category: "Burgers",
        basePrice: 149,
        keywords: ["burger", "veg"],
      },
      {
        name: "Cold Coffee",
        description: "Blended with ice cream",
        category: "Drinks",
        basePrice: 120,
        keywords: ["coffee", "cold", "drink"],
      },
    ],
  },
  {
    slug: "spice-route-kitchen",
    name: "Spice Route Kitchen",
    description: "North Indian curries and breads from the tandoor.",
    cuisines: ["North Indian"],
    address: "Jubilee Hills, Hyderabad",
    phone: "9876543211",
    email: "orders@spiceroute.example",
    openingHours: "11:00 AM - 11:00 PM",
    menu: [
      {
        name: "Butter Chicken",
        description: "Tandoori chicken in a tomato and butter gravy",
        category: "Mains",
        basePrice: 380,
        keywords: ["chicken", "curry", "gravy"],
        modifierGroups: [
          chooseOne("Portion", [
            ["Half", 0],
            ["Full", 180],
          ]),
          spiceLevel,
        ],
      },
      {
        name: "Paneer Tikka Masala",
        description: "Charred paneer in a spiced onion and tomato masala",
        category: "Mains",
        basePrice: 320,
        keywords: ["paneer", "veg", "curry"],
        modifierGroups: [spiceLevel],
      },
      {
        name: "Garlic Naan",
        description: "Leavened bread from the tandoor",
        category: "Breads",
        basePrice: 70,
        keywords: ["bread", "naan", "veg"],
      },
      {
        name: "Mango Lassi",
        description: "Sweet yoghurt drink",
        category: "Drinks",
        basePrice: 110,
        keywords: ["lassi", "mango", "drink"],
      },
    ],
  },
  {
    slug: "dosa-junction",
    name: "Dosa Junction",
    description: "South Indian breakfast, all day.",
    cuisines: ["South Indian", "Vegetarian"],
    address: "Kukatpally, Hyderabad",
    phone: "9876543212",
    email: "orders@dosajunction.example",
    openingHours: "7:00 AM - 10:00 PM",
    menu: [
      {
        name: "Masala Dosa",
        description: "Crisp dosa with spiced potato",
        category: "Dosa",
        basePrice: 110,
        keywords: ["dosa", "potato", "veg", "breakfast"],
        modifierGroups: [
          addOns("Extras", [
            ["Extra Chutney", 15],
            ["Ghee", 25],
            ["Cheese", 40],
          ]),
        ],
      },
      {
        name: "Idli Sambar",
        description: "Two steamed rice cakes with sambar",
        category: "Breakfast",
        basePrice: 70,
        keywords: ["idli", "steamed", "veg", "breakfast"],
      },
      {
        name: "Medu Vada",
        description: "Crisp lentil fritters with chutney",
        category: "Breakfast",
        basePrice: 80,
        keywords: ["vada", "lentil", "veg", "breakfast"],
      },
      {
        name: "Filter Coffee",
        description: "Strong and frothy",
        category: "Drinks",
        basePrice: 45,
        keywords: ["coffee", "drink", "hot"],
      },
    ],
  },
  {
    slug: "wok-and-bowl",
    name: "Wok & Bowl",
    description: "Noodles, rice bowls and dim sum.",
    cuisines: ["Chinese", "Asian"],
    address: "Gachibowli, Hyderabad",
    phone: "9876543213",
    email: "orders@wokandbowl.example",
    openingHours: "12:00 PM - 11:30 PM",
    menu: [
      {
        name: "Hakka Noodles",
        description: "Wok-tossed noodles with vegetables",
        category: "Noodles",
        basePrice: 210,
        keywords: ["noodles", "chinese"],
        modifierGroups: [
          chooseOne("Protein", [
            ["Vegetables", 0],
            ["Egg", 30],
            ["Chicken", 60],
          ]),
          spiceLevel,
        ],
      },
      {
        name: "Chilli Garlic Rice Bowl",
        description: "Fried rice with a chilli garlic glaze",
        category: "Rice Bowls",
        basePrice: 230,
        keywords: ["rice", "bowl", "spicy"],
        modifierGroups: [
          chooseOne("Protein", [
            ["Tofu", 0],
            ["Chicken", 50],
          ]),
        ],
      },
      {
        name: "Vegetable Dim Sum",
        description: "Six steamed dumplings",
        category: "Starters",
        basePrice: 180,
        keywords: ["dim sum", "dumpling", "momo", "veg"],
      },
      {
        name: "Lemon Iced Tea",
        description: "Freshly brewed",
        category: "Drinks",
        basePrice: 90,
        keywords: ["tea", "lemon", "cold", "drink"],
      },
    ],
  },
];
