// Static game design data: fixtures, upgrades, staff, expansions, mall tenants.

// Fixture local space: 2m wide (x), 1m deep (z), front faces +z.
export const FIXTURES = {
  shelf: {
    id: 'shelf', name: 'Shelf Unit', icon: '🗄️', cost: 200, level: 1, cols: 7,
    desc: 'Packaged & dry goods.',
    levels: [{ y: 0.13, h: 0.36 }, { y: 0.57, h: 0.36 }, { y: 1.01, h: 0.36 }, { y: 1.45, h: 0.34 }],
  },
  fridge: {
    id: 'fridge', name: 'Fridge', icon: '🧊', cost: 900, level: 1, cols: 6,
    desc: 'Drinks, dairy, meat & deli.',
    levels: [{ y: 0.16, h: 0.36 }, { y: 0.6, h: 0.36 }, { y: 1.04, h: 0.36 }, { y: 1.48, h: 0.34 }],
  },
  produce: {
    id: 'produce', name: 'Produce Stand', icon: '🧺', cost: 800, level: 5, cols: 6,
    desc: 'Fresh fruit, vegetables & garden goods.',
    levels: [{ y: 0.64, h: 0.3, zMin: 0.0, zMax: 0.42 }, { y: 1.02, h: 0.3, zMin: -0.42, zMax: -0.02 }],
  },
  bakery: {
    id: 'bakery', name: 'Bakery Rack', icon: '🥐', cost: 1200, level: 6, cols: 6,
    desc: 'Breads & pastries.',
    levels: [{ y: 0.32, h: 0.4 }, { y: 0.82, h: 0.4 }, { y: 1.32, h: 0.4 }],
  },
  freezer: {
    id: 'freezer', name: 'Freezer', icon: '❄️', cost: 1800, level: 8, cols: 6,
    desc: 'Frozen foods.',
    levels: [{ y: 0.16, h: 0.36 }, { y: 0.6, h: 0.36 }, { y: 1.04, h: 0.36 }, { y: 1.48, h: 0.34 }],
  },
  display: {
    id: 'display', name: 'Display Table', icon: '💎', cost: 6000, level: 25, cols: 5,
    desc: 'Electronics & cosmetics.',
    levels: [{ y: 0.82, h: 0.3, zMin: 0.0, zMax: 0.42 }, { y: 1.22, h: 0.34, zMin: -0.42, zMax: -0.02 }],
  },
  rack: {
    id: 'rack', name: 'Apparel Table', icon: '👚', cost: 5000, level: 26, cols: 6,
    desc: 'Clothing & sports gear.',
    levels: [{ y: 0.52, h: 0.36 }, { y: 1.02, h: 0.4 }],
  },
};
export const FIXTURE_ORDER = ['shelf', 'fridge', 'produce', 'bakery', 'freezer', 'display', 'rack'];

// Store expansions. Coordinates: front wall at z=0, store extends to z=-D, x in [-W/2, W/2].
export const STAGES = [
  { name: 'Corner Shop', W: 16, D: 15, floors: 1, cost: 0, level: 1, maxCustomers: 10, spawn: 6.0, bills: 60 },
  { name: 'Grocery Store', W: 24, D: 19, floors: 1, cost: 6000, level: 5, maxCustomers: 14, spawn: 5.5, bills: 180 },
  { name: 'Supermarket', W: 32, D: 23, floors: 1, cost: 60000, level: 11, maxCustomers: 20, spawn: 4.2, bills: 650 },
  { name: 'Hypermarket', W: 40, D: 27, floors: 1, cost: 320000, level: 19, maxCustomers: 28, spawn: 3.4, bills: 2000 },
  { name: 'Department Store', W: 40, D: 27, floors: 2, cost: 1500000, level: 26, maxCustomers: 36, spawn: 2.8, bills: 5000 },
  { name: 'Shopping Mall', W: 40, D: 27, floors: 3, cost: 6000000, level: 35, maxCustomers: 42, spawn: 2.4, bills: 12000, mallUnits: 6 },
  { name: 'Mega Mall', W: 40, D: 27, floors: 3, cost: 25000000, level: 45, maxCustomers: 50, spawn: 2.0, bills: 26000, mallUnits: 12 },
];

export const CHECKOUT_COST = [0, 2500, 12000, 45000, 140000];

export const UPGRADES = [
  { id: 'scanner', name: 'Laser Scanners', icon: '📟', desc: '+12% scanning speed (you & cashiers)', max: 10, cost: 300, growth: 1.7, level: 2 },
  { id: 'marketing', name: 'Marketing Campaign', icon: '📣', desc: '+8% customer traffic', max: 15, cost: 500, growth: 1.65, level: 3 },
  { id: 'shelfDepth', name: 'Deeper Shelves', icon: '📦', desc: '+1 product row on every shelf level', max: 2, cost: 2500, growth: 6, level: 5 },
  { id: 'delivery', name: 'Express Delivery', icon: '🚚', desc: '-15% delivery time', max: 6, cost: 400, growth: 1.9, level: 2 },
  { id: 'dock', name: 'Bigger Loading Dock', icon: '🏗️', desc: '+6 box spots at the dock', max: 4, cost: 1200, growth: 2.5, level: 4 },
  { id: 'music', name: 'Store Music', icon: '🎵', desc: '+10% customer patience', max: 5, cost: 600, growth: 1.9, level: 3 },
  { id: 'decor', name: 'Store Decor', icon: '🪴', desc: '+3 base customer satisfaction', max: 8, cost: 900, growth: 1.8, level: 4 },
  { id: 'loyalty', name: 'Loyalty Program', icon: '💳', desc: '+6% items bought per customer', max: 10, cost: 1500, growth: 1.75, level: 6 },
  { id: 'bulk', name: 'Bulk Supplier Deals', icon: '🤝', desc: '-3% product order cost', max: 10, cost: 2000, growth: 1.7, level: 7 },
  { id: 'carts', name: 'Shopping Carts', icon: '🛒', desc: '+1 max products on each shopping list', max: 4, cost: 3000, growth: 2.6, level: 8 },
  { id: 'quickHands', name: 'Quick Hands', icon: '🧤', desc: '+20% your stocking speed', max: 5, cost: 350, growth: 2.0, level: 2 },
  { id: 'shoes', name: 'Comfy Sneakers', icon: '👟', desc: '+8% walking speed', max: 5, cost: 400, growth: 2.0, level: 2 },
  { id: 'wholesale', name: 'Wholesale Boxes', icon: '📦', desc: '+25% items per delivery box', max: 4, cost: 4000, growth: 2.8, level: 9 },
  { id: 'bins', name: 'Litter Bins', icon: '🗑️', desc: '-15% litter from customers', max: 5, cost: 700, growth: 1.9, level: 5 },
  { id: 'branding', name: 'Premium Branding', icon: '✨', desc: 'Customers accept 5% higher prices', max: 8, cost: 5000, growth: 1.9, level: 11 },
  { id: 'parking', name: 'Parking Expansion', icon: '🅿️', desc: '+2 max customers in store', max: 10, cost: 2500, growth: 1.85, level: 6 },
  { id: 'ac', name: 'Air Conditioning', icon: '❄️', desc: '+2% satisfaction & +5% patience', max: 5, cost: 8000, growth: 2.0, level: 12 },
  { id: 'autoOpen', name: 'Automatic Doors', icon: '🚪', desc: 'Store opens automatically each morning', max: 1, cost: 6000, growth: 1, level: 10 },
  { id: 'training', name: 'Staff Training', icon: '🎓', desc: '+6% speed for all employees', max: 10, cost: 6000, growth: 1.8, level: 8 },
  { id: 'coldChain', name: 'Cold Chain', icon: '🌡️', desc: '-3% overnight spoilage of fresh food', max: 5, cost: 1800, growth: 1.9, level: 5 },
  { id: 'signage', name: 'Neon Signage', icon: '🌟', desc: '+5% XP from sales', max: 10, cost: 1000, growth: 1.8, level: 4 },
];
export const UPGRADE_MAP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export const STAFF_ROLES = {
  cashier: { id: 'cashier', name: 'Cashier', icon: '🧑‍💼', hire: 500, wage: 91, level: 3, color: 0x2e86de,
    desc: 'Runs a checkout counter automatically.' },
  stocker: { id: 'stocker', name: 'Stocker', icon: '📦', hire: 800, wage: 117, level: 5, color: 0xe67e22,
    desc: 'Moves boxes from the dock onto shelves.' },
  cleaner: { id: 'cleaner', name: 'Cleaner', icon: '🧹', hire: 450, wage: 72, level: 6, color: 0x27ae60,
    desc: 'Picks up litter around the store.' },
  manager: { id: 'manager', name: 'Manager', icon: '👔', hire: 6000, wage: 390, level: 10, color: 0x8e44ad,
    desc: 'Auto-orders stock that runs low & keeps prices tuned. Boosts staff speed.' },
};
export const STAFF_ORDER = ['cashier', 'stocker', 'cleaner', 'manager'];
export const STAFF_MAX_LEVEL = 10;

export const STAFF_NAMES = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Riley', 'Casey', 'Morgan', 'Jamie', 'Avery', 'Quinn', 'Rowan', 'Skyler',
  'Dakota', 'Emery', 'Harper', 'Kai', 'Logan', 'Milo', 'Nova', 'Parker', 'Reese', 'Sage', 'Tatum', 'Zion', 'Ari', 'Blake', 'Drew', 'Ellis', 'Finn', 'Gray'];

export const MALL_TENANTS = [
  { id: 'coffee', name: 'Bean Scene Café', icon: '☕', cost: 150000, rent: 900, color: 0x8d5a3b },
  { id: 'burger', name: 'Stack Burger', icon: '🍔', cost: 220000, rent: 1300, color: 0xe74c3c },
  { id: 'boutique', name: 'Velvet Boutique', icon: '👗', cost: 300000, rent: 1800, color: 0xc0398f },
  { id: 'arcade', name: 'Pixel Arcade', icon: '🕹️', cost: 420000, rent: 2500, color: 0x6c3fd1 },
  { id: 'gym', name: 'IronCore Gym', icon: '🏋️', cost: 550000, rent: 3200, color: 0x2c3e50 },
  { id: 'sushi', name: 'Wave Sushi', icon: '🍣', cost: 700000, rent: 4100, color: 0x16a085 },
  { id: 'cinema', name: 'Starlight Cinema', icon: '🎬', cost: 1100000, rent: 6500, color: 0x1f2a6b },
  { id: 'jewelry', name: 'Glimmer Jewelers', icon: '💍', cost: 1500000, rent: 8800, color: 0xd4ac0d },
  { id: 'bowling', name: 'Strike Lanes', icon: '🎳', cost: 2000000, rent: 11500, color: 0x2471a3 },
  { id: 'spa', name: 'Lotus Spa', icon: '🧖', cost: 2600000, rent: 15000, color: 0x48c9b0 },
  { id: 'techhub', name: 'Nova Tech Hub', icon: '💻', cost: 3400000, rent: 19500, color: 0x34495e },
  { id: 'toyland', name: 'Toyland Mega', icon: '🪀', cost: 4200000, rent: 24000, color: 0xf39c12 },
];
export const MALL_TENANT_MAP = Object.fromEntries(MALL_TENANTS.map((t) => [t.id, t]));
export const MALL_MAX_LEVEL = 5;

export const CUSTOMER_TYPES = {
  regular: { lines: [2, 4], qty: [1, 3], priceTol: 1.0, patience: 1.0, weight: 50 },
  budget: { lines: [2, 4], qty: [1, 3], priceTol: 0.85, patience: 1.1, weight: 18 },
  family: { lines: [4, 6], qty: [2, 4], priceTol: 1.0, patience: 0.9, weight: 14 },
  quick: { lines: [1, 2], qty: [1, 1], priceTol: 1.1, patience: 0.6, weight: 12 },
  gourmet: { lines: [2, 4], qty: [1, 2], priceTol: 1.25, patience: 1.0, weight: 6 },
};
