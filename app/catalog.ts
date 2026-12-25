export const products = [
  {
    name: "Smart Watch",
    category: "Electronics",
    price: 2499,
    rating: 4.5,
    reviews: 128,
    description:
      "A midnight black watch with a flexible band and a clean analog display.",
  },
  {
    name: "Everyday Sneakers",
    category: "Fashion",
    price: 1899,
    rating: 4.3,
    reviews: 246,
    description: "Soft neutral layers and breathable mesh for everyday walks.",
  },
  {
    name: "Ceramic Table Lamp",
    category: "Home & Living",
    price: 1499,
    rating: 4.7,
    reviews: 92,
    description: "A warm mushroom silhouette for your desk or bedside table.",
  },
  {
    name: "Classic Backpack",
    category: "Accessories",
    price: 1299,
    rating: 4.6,
    reviews: 183,
    description:
      "Sage green canvas with contrast tabs and a roomy front pocket.",
  },
  {
    name: "Wireless Headphones",
    category: "Electronics",
    price: 4999,
    rating: 4.8,
    reviews: 321,
    description:
      "Over-ear headphones with padded cushions and a brushed silver finish.",
  },
];
export const money = (value: number) => "₹" + value.toLocaleString("en-IN");
export type Bag = Record<number, number>;
