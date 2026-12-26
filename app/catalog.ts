export const products = [
  {
    name: "Smart Watch",
    category: "Electronics",
    kind: "Watches",
    colour: "Black",
    brand: "",
    warranty: "",
    specifications: "",
    price: 2499,
    rating: 4.5,
    reviews: 128,
    description:
      "A midnight black watch with a flexible band and a clean analog display.",
  },
  {
    name: "Everyday Sneakers",
    category: "Fashion",
    kind: "Footwear",
    colour: "White",
    brand: "",
    warranty: "",
    specifications: "",
    price: 1899,
    rating: 4.3,
    reviews: 246,
    description: "Soft neutral layers and breathable mesh for everyday walks.",
  },
  {
    name: "Ceramic Table Lamp",
    category: "Home & Living",
    kind: "Lighting",
    colour: "White",
    brand: "",
    warranty: "",
    specifications: "",
    price: 1499,
    rating: 4.7,
    reviews: 92,
    description: "A warm mushroom silhouette for your desk or bedside table.",
  },
  {
    name: "Classic Backpack",
    category: "Accessories",
    kind: "Bags",
    colour: "Green",
    brand: "",
    warranty: "",
    specifications: "",
    price: 1299,
    rating: 4.6,
    reviews: 183,
    description:
      "Sage green canvas with contrast tabs and a roomy front pocket.",
  },
  {
    name: "Wireless Headphones",
    category: "Electronics",
    kind: "Audio",
    colour: "Silver",
    brand: "",
    warranty: "",
    specifications: "",
    price: 4999,
    rating: 4.8,
    reviews: 321,
    description:
      "Over-ear headphones with padded cushions and a brushed silver finish.",
  },
];
export const money = (value: number) => "₹" + value.toLocaleString("en-IN");
export type Bag = Record<number, number>;

export type Shopping = {
  bag: Bag;
  saved: number[];
  prices?: Record<number, number>;
  waiting?: number[];
};
export type Edit = {
  id: number;
  action:
    | "add"
    | "subtract"
    | "later"
    | "save"
    | "unsave"
    | "acknowledge"
    | "dismissStock"
    | "moveToBag";
};

export function editShopping(
  state: Shopping,
  edit: Edit,
  count = products.length,
  price?: number,
  stock?: number,
): Shopping {
  const { id, action } = edit;
  if (!Number.isInteger(id) || id < 0 || id >= count)
    throw Error("Unknown item");
  const saved = new Set(state.saved);
  const bag = { ...state.bag };
  const quantity = bag[id] || 0;
  switch (action) {
    case "later":
      delete bag[id];
      saved.add(id);
      break;
    case "save":
      saved.add(id);
      break;
    case "unsave":
      saved.delete(id);
      break;
    case "moveToBag":
      if (saved.has(id) && quantity < Math.min(99, stock ?? 0)) {
        bag[id] = quantity + 1;
        saved.delete(id);
      }
      break;
    case "add":
      bag[id] = Math.min(99, quantity + 1);
      break;
    case "subtract":
      if (quantity <= 1) delete bag[id];
      else bag[id] = quantity - 1;
      break;
  }
  const prices = { ...state.prices };
  if (!saved.has(id)) delete prices[id];
  else if (price && (action === "acknowledge" || !prices[id]))
    prices[id] = price;
  const waiting = new Set(state.waiting);
  if (!saved.has(id) || action === "dismissStock") waiting.delete(id);
  else if (stock === 0) waiting.add(id);
  return { bag, saved: [...saved], prices, waiting: [...waiting] };
}

export const deliveryStages = ["Confirmed", "Packed", "Shipped", "Delivered"];
