// Product catalog. 25 departments x 10 products = 250 unlockable products.
// Item syntax: "Name" | "Name|shape" | "Name|shape|#hexcolor"
import { hashStr, mulberry32, hslToHex, lerp, round2 } from '../core/util.js';

// Physical size (meters) of each product shape. Used for rendering & shelf fitting.
export const SHAPES = {
  bag: { w: 0.17, h: 0.25, d: 0.08, qty: 12 },
  box: { w: 0.18, h: 0.3, d: 0.07, qty: 10 },
  smallbox: { w: 0.14, h: 0.12, d: 0.1, qty: 16 },
  can: { w: 0.09, h: 0.12, d: 0.09, qty: 24 },
  bottle: { w: 0.08, h: 0.28, d: 0.08, qty: 12 },
  jar: { w: 0.1, h: 0.13, d: 0.1, qty: 12 },
  carton: { w: 0.08, h: 0.22, d: 0.08, qty: 12 },
  sphere: { w: 0.1, h: 0.1, d: 0.1, qty: 24 },
  loaf: { w: 0.22, h: 0.1, d: 0.11, qty: 8 },
  flat: { w: 0.2, h: 0.05, d: 0.15, qty: 8 },
  tube: { w: 0.06, h: 0.17, d: 0.06, qty: 16 },
  ball: { w: 0.2, h: 0.2, d: 0.2, qty: 6 },
  tall: { w: 0.1, h: 0.32, d: 0.1, qty: 8 },
};

// floor: 0 = ground floor (grocery), 1 = second floor (department store)
export const CATEGORIES = [
  { id: 'snacks', name: 'Snacks', icon: '🍿', fixture: 'shelf', floor: 0, level: 1, license: 0, price: [3, 6], shape: 'bag',
    items: ['Salted Chips', 'BBQ Chips', 'Cheese Puffs', 'Pretzels', 'Popcorn', 'Tortilla Chips', 'Veggie Crisps', 'Rice Crackers|smallbox', 'Trail Mix', 'Nacho Rings'] },
  { id: 'beverages', name: 'Beverages', icon: '🥤', fixture: 'fridge', floor: 0, level: 1, license: 0, price: [2, 5], shape: 'bottle',
    items: ['Cola|can', 'Lemon Soda|can', 'Spring Water', 'Orange Juice|carton', 'Iced Tea', 'Energy Drink|can', 'Sparkling Water', 'Apple Juice|carton', 'Sports Drink', 'Root Beer|can'] },
  { id: 'canned', name: 'Canned Goods', icon: '🥫', fixture: 'shelf', floor: 0, level: 2, license: 250, price: [2.5, 6], shape: 'can',
    items: ['Tomato Soup', 'Chicken Soup', 'Baked Beans', 'Sweet Corn', 'Green Peas', 'Tuna', 'Chickpeas', 'Diced Tomatoes', 'Peach Halves', 'Coconut Milk'] },
  { id: 'cereal', name: 'Cereal & Breakfast', icon: '🥣', fixture: 'shelf', floor: 0, level: 3, license: 600, price: [4, 9], shape: 'box',
    items: ['Corn Flakes', 'Honey Oats', 'Choco Puffs', 'Granola', 'Muesli', 'Frosted Flakes', 'Bran Flakes', 'Rice Pops', 'Pancake Mix', 'Oatmeal|smallbox'] },
  { id: 'dairy', name: 'Dairy', icon: '🥛', fixture: 'fridge', floor: 0, level: 4, license: 1200, price: [2.5, 8], shape: 'carton',
    items: ['Whole Milk', 'Skim Milk', 'Greek Yogurt|jar', 'Butter|smallbox', 'Cheddar|smallbox', 'Cream Cheese|jar', 'Heavy Cream', 'Chocolate Milk', 'Mozzarella|smallbox', 'Eggs|smallbox'] },
  { id: 'produce', name: 'Fresh Produce', icon: '🍎', fixture: 'produce', floor: 0, level: 5, license: 1800, price: [1.2, 4], shape: 'sphere',
    items: ['Apples|sphere|#d63a2f', 'Oranges|sphere|#f39222', 'Lemons|sphere|#f2d530', 'Limes|sphere|#6cbf3a', 'Tomatoes|sphere|#e0352b', 'Avocados|sphere|#3b5e2b', 'Onions|sphere|#c9a26b', 'Potatoes|sphere|#b08a5a', 'Bell Peppers|sphere|#e8b02e', 'Peaches|sphere|#f6a46b'] },
  { id: 'bakery', name: 'Bakery', icon: '🥖', fixture: 'bakery', floor: 0, level: 6, license: 2600, price: [3, 9], shape: 'loaf',
    items: ['White Bread|loaf|#e9c48a', 'Whole Wheat|loaf|#a8743f', 'Baguette|loaf|#d9a35c', 'Croissants|smallbox', 'Bagels|smallbox', 'Muffins|smallbox', 'Rye Bread|loaf|#7a5030', 'Donuts|smallbox', 'Cinnamon Rolls|smallbox', 'Sourdough|loaf|#c99556'] },
  { id: 'pasta', name: 'Pasta & Grains', icon: '🍝', fixture: 'shelf', floor: 0, level: 7, license: 3500, price: [2.5, 7], shape: 'bag',
    items: ['Spaghetti|tall', 'Penne', 'Long Grain Rice', 'Quinoa', 'Couscous|smallbox', 'Lasagna Sheets|smallbox', 'Egg Noodles', 'Basmati Rice', 'Fusilli', 'Ramen Packs|smallbox'] },
  { id: 'frozen', name: 'Frozen Foods', icon: '🧊', fixture: 'freezer', floor: 0, level: 8, license: 5000, price: [5, 13], shape: 'smallbox',
    items: ['Frozen Pizza|flat', 'Ice Cream|jar', 'Fish Sticks', 'Frozen Peas|bag', 'Chicken Nuggets|bag', 'Waffles', 'Frozen Fries|bag', 'Burritos', 'Popsicles', 'Dumplings|bag'] },
  { id: 'condiments', name: 'Condiments & Sauces', icon: '🧂', fixture: 'shelf', floor: 0, level: 9, license: 7000, price: [3, 8], shape: 'bottle',
    items: ['Ketchup', 'Mustard', 'Mayonnaise|jar', 'BBQ Sauce', 'Hot Sauce', 'Soy Sauce', 'Olive Oil', 'Pasta Sauce|jar', 'Honey|jar', 'Peanut Butter|jar'] },
  { id: 'candy', name: 'Candy & Sweets', icon: '🍬', fixture: 'shelf', floor: 0, level: 10, license: 9000, price: [1.5, 5], shape: 'smallbox',
    items: ['Chocolate Bar', 'Gummy Bears|bag', 'Lollipops|bag', 'Mints', 'Caramels|bag', 'Jelly Beans|bag', 'Toffee', 'Licorice|bag', 'Marshmallows|bag', 'Truffles'] },
  { id: 'household', name: 'Household Cleaning', icon: '🧽', fixture: 'shelf', floor: 0, level: 12, license: 14000, price: [5, 16], shape: 'bottle',
    items: ['Dish Soap', 'Laundry Detergent|box', 'Paper Towels|tall', 'Trash Bags|box', 'Sponges|smallbox', 'Glass Cleaner', 'Bleach', 'Fabric Softener', 'Toilet Paper|box', 'Air Freshener|tube'] },
  { id: 'personal', name: 'Personal Care', icon: '🧴', fixture: 'shelf', floor: 0, level: 13, license: 19000, price: [4, 15], shape: 'bottle',
    items: ['Shampoo', 'Conditioner', 'Body Wash', 'Toothpaste|tube', 'Deodorant|tube', 'Hand Soap', 'Body Lotion', 'Razors|smallbox', 'Mouthwash', 'Sunscreen|tube'] },
  { id: 'meat', name: 'Meat & Deli', icon: '🥩', fixture: 'fridge', floor: 0, level: 14, license: 26000, price: [8, 26], shape: 'flat',
    items: ['Chicken Breast', 'Ground Beef', 'Bacon', 'Salmon Fillet', 'Pork Chops', 'Sausages', 'Turkey Slices', 'Sliced Ham', 'Ribeye Steak', 'Salami|smallbox'] },
  { id: 'pet', name: 'Pet Supplies', icon: '🐾', fixture: 'shelf', floor: 0, level: 16, license: 36000, price: [6, 30], shape: 'bag',
    items: ['Dog Food', 'Cat Food|can', 'Bird Seed', 'Cat Litter|box', 'Dog Treats', 'Fish Flakes|jar', 'Chew Toys|smallbox', 'Puppy Food', 'Kitten Milk|carton', 'Hamster Mix'] },
  { id: 'baby', name: 'Baby Care', icon: '🍼', fixture: 'shelf', floor: 0, level: 18, license: 50000, price: [8, 30], shape: 'box',
    items: ['Diapers', 'Baby Wipes|smallbox', 'Baby Formula|jar', 'Baby Food|jar', 'Baby Shampoo|bottle', 'Pacifiers|smallbox', 'Baby Lotion|bottle', 'Teething Rings|smallbox', 'Baby Bibs|flat', 'Sippy Cups|jar'] },
  { id: 'coffee', name: 'Coffee & Tea', icon: '☕', fixture: 'shelf', floor: 0, level: 20, license: 70000, price: [6, 22], shape: 'bag',
    items: ['Ground Coffee', 'Coffee Beans', 'Instant Coffee|jar', 'Green Tea|smallbox', 'Black Tea|smallbox', 'Herbal Tea|smallbox', 'Espresso Pods|smallbox', 'Hot Cocoa|jar', 'Chai Latte Mix|smallbox', 'Cold Brew|bottle'] },
  // ---- Second floor: department store ----
  { id: 'electronics', name: 'Electronics', icon: '🎧', fixture: 'display', floor: 1, level: 25, license: 180000, price: [30, 420], shape: 'flat',
    items: ['Headphones|smallbox', 'Smartphone', 'Tablet', 'Smartwatch|smallbox', 'Bluetooth Speaker|smallbox', 'Game Console', 'Laptop', 'Camera|smallbox', 'E-Reader', 'Drone|smallbox'] },
  { id: 'clothing', name: 'Clothing', icon: '👕', fixture: 'rack', floor: 1, level: 26, license: 230000, price: [14, 85], shape: 'flat',
    items: ['T-Shirts', 'Jeans', 'Hoodies', 'Sweaters', 'Dresses', 'Jackets', 'Sneakers|smallbox', 'Scarves', 'Caps|smallbox', 'Socks|smallbox'] },
  { id: 'toys', name: 'Toys & Games', icon: '🧸', fixture: 'shelf', floor: 1, level: 28, license: 300000, price: [10, 65], shape: 'box',
    items: ['Building Blocks', 'Action Figures', 'Jigsaw Puzzle|flat', 'Teddy Bear|ball|#b07a4a', 'Board Game|flat', 'Toy Car|smallbox', 'Fashion Doll', 'RC Helicopter', 'Yo-Yo|smallbox', 'Art Kit|flat'] },
  { id: 'home', name: 'Home & Kitchen', icon: '🍳', fixture: 'shelf', floor: 1, level: 30, license: 380000, price: [12, 95], shape: 'box',
    items: ['Frying Pan|flat', 'Coffee Mugs|jar', 'Dinner Plates|flat', 'Bath Towels|flat', 'Scented Candles|jar', 'Cutlery Set|smallbox', 'Blender|tall', 'Toaster', 'Bed Sheets|flat', 'Desk Lamp|tall'] },
  { id: 'sports', name: 'Sports & Outdoors', icon: '⚽', fixture: 'rack', floor: 1, level: 32, license: 480000, price: [10, 120], shape: 'ball',
    items: ['Basketball|ball|#e2702a', 'Soccer Ball|ball|#f4f4f4', 'Tennis Balls|can', 'Yoga Mat|tube', 'Dumbbells|smallbox', 'Water Bottles|bottle', 'Jump Rope|smallbox', 'Baseball Glove|smallbox', 'Volleyball|ball|#f2e6b0', 'Swim Goggles|smallbox'] },
  { id: 'books', name: 'Books & Media', icon: '📚', fixture: 'shelf', floor: 1, level: 34, license: 600000, price: [6, 40], shape: 'box',
    items: ['Novels', 'Cookbooks', 'Comics|flat', 'Magazines|flat', 'Kids Books', 'Travel Guides', 'Notebooks|flat', 'Sci-Fi Books', 'Biographies', 'World Atlas'] },
  { id: 'beauty', name: 'Beauty & Cosmetics', icon: '💄', fixture: 'display', floor: 1, level: 36, license: 760000, price: [10, 75], shape: 'tube',
    items: ['Lipstick', 'Mascara', 'Perfume|bottle', 'Nail Polish|jar', 'Face Cream|jar', 'Eyeshadow|flat', 'Foundation|bottle', 'Hair Serum|bottle', 'Face Masks|flat', 'Cologne|bottle'] },
  { id: 'garden', name: 'Garden Center', icon: '🌱', fixture: 'produce', floor: 1, level: 38, license: 950000, price: [8, 60], shape: 'jar',
    items: ['Flower Seeds|smallbox', 'Potted Plant|jar|#3f8f3a', 'Garden Gloves|flat', 'Fertilizer|bag', 'Watering Can', 'Plant Pots', 'Garden Hose|ball|#2f9e44', 'Pruning Shears|smallbox', 'Bird Feeder|tall', 'Lawn Seed|bag'] },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const PRODUCTS = [];
export const PRODUCT_MAP = {};

CATEGORIES.forEach((cat, ci) => {
  cat.index = ci;
  cat.license = Math.round((cat.license * 1.6) / 50) * 50;
  cat.fresh = ['dairy', 'produce', 'bakery', 'meat'].includes(cat.id);
  cat.products = [];
  const n = cat.items.length;
  cat.items.forEach((entry, i) => {
    const [name, shapeOverride, colorOverride] = entry.split('|');
    const shape = shapeOverride || cat.shape;
    const rng = mulberry32(hashStr(cat.id + ':' + name));
    const t = n > 1 ? i / (n - 1) : 0;
    const market = round2(lerp(cat.price[0], cat.price[1], t) * (0.92 + rng() * 0.16));
    const cost = round2(market * (0.5 + rng() * 0.08));
    const color = colorOverride ? parseInt(colorOverride.slice(1), 16) : hslToHex(rng(), 0.55 + rng() * 0.3, 0.42 + rng() * 0.16);
    const accent = rng() < 0.3 ? 0xf5f5f0 : hslToHex(rng(), 0.6, 0.3 + rng() * 0.35);
    const p = {
      id: `${cat.id}_${i}`,
      name,
      cat: cat.id,
      icon: cat.icon,
      shape,
      market,
      cost,
      qty: SHAPES[shape].qty,
      color,
      accent,
      level: cat.level + (i < 3 ? 0 : Math.ceil((i - 2) * 0.85)),
      fixture: cat.fixture,
      floor: cat.floor,
      fresh: cat.fresh,
    };
    PRODUCTS.push(p);
    PRODUCT_MAP[p.id] = p;
    cat.products.push(p);
  });
});

export function productCss(p) {
  return '#' + p.color.toString(16).padStart(6, '0');
}
