// Business rules from SRS
export const DEFAULT_SETTINGS = {
  BUYER_MIN: 10,
  SELLER_MIN: 20,
  DEAL_FEE: 2,
  CANCEL_REFUND: 1,
  REJECT_REFUND: 2,
  SELLER_CANCEL_REFUND: 2,
  COMMISSION: 0.15,
  CANCEL_HOURS: 4,
};
export const CFG = {
  ...DEFAULT_SETTINGS,
  CANCEL_WINDOW: DEFAULT_SETTINGS.CANCEL_HOURS * 3600e3,
};

export const AREAS = [
  { name: 'Adyar', lat: 13.0012, lng: 80.2565 },
  { name: 'Anna Nagar', lat: 13.085, lng: 80.2101 },
  { name: 'Besant Nagar', lat: 12.999, lng: 80.2707 },
  { name: 'Chromepet', lat: 12.9516, lng: 80.1462 },
  { name: 'Guindy', lat: 13.0067, lng: 80.2206 },
  { name: 'Kotturpuram', lat: 13.0186, lng: 80.2422 },
  { name: 'Mylapore', lat: 13.0339, lng: 80.2619 },
  { name: 'Nungambakkam', lat: 13.0569, lng: 80.2425 },
  { name: 'Perungudi', lat: 12.9654, lng: 80.2461 },
  { name: 'Porur', lat: 13.0382, lng: 80.1565 },
  { name: 'Saidapet', lat: 13.0213, lng: 80.2231 },
  { name: 'T. Nagar', lat: 13.0418, lng: 80.2341 },
  { name: 'Tambaram', lat: 12.9249, lng: 80.1 },
  { name: 'Thiruvanmiyur', lat: 12.983, lng: 80.2594 },
  { name: 'Velachery', lat: 12.9815, lng: 80.218 },
  { name: 'Kilpauk', lat: 13.0827, lng: 80.242 },
  { name: 'Ashok Nagar', lat: 13.0373, lng: 80.2123 },
  { name: 'Vadapalani', lat: 13.05, lng: 80.2121 },
];

export const CATS = [
  { id: 'all', name: 'All Items', key: 'all' },
  { id: 'vegetables', name: 'Farm Veggies', key: 'Vegetables' },
  { id: 'greens', name: 'Fresh Keerai', key: 'Leafy Greens' },
  { id: 'fruits', name: 'Organic Fruits', key: 'Fruits' },
  { id: 'herbs', name: 'Terrace Herbs', key: 'Herbs' },
  { id: 'microgreens', name: 'Microgreens', key: 'Microgreens' },
];

export const CATALOG = [
  { name: 'Tomato', cat: 'Vegetables', slug: 'tomato', unit: 'kg', mrp: 75, defaultPrice: 60, days: 70 },
  { name: 'Brinjal', cat: 'Vegetables', slug: 'brinjal', unit: 'kg', mrp: 70, defaultPrice: 55, days: 75 },
  { name: 'Potato', cat: 'Vegetables', slug: 'potato', unit: 'kg', mrp: 55, defaultPrice: 42, days: 90 },
  { name: 'Green Chilli', cat: 'Vegetables', slug: 'chilli', unit: 'kg', mrp: 110, defaultPrice: 90, days: 80 },
  { name: 'Cucumber', cat: 'Vegetables', slug: 'cucumber', unit: 'kg', mrp: 60, defaultPrice: 45, days: 55 },
  { name: 'Spinach', cat: 'Leafy Greens', slug: 'spinach', unit: 'bunch', mrp: 30, defaultPrice: 22, days: 35 },
  { name: 'Amaranthus (Keerai)', cat: 'Leafy Greens', slug: 'keerai', unit: 'bunch', mrp: 35, defaultPrice: 25, days: 30 },
  { name: 'Lettuce', cat: 'Leafy Greens', slug: 'lettuce', unit: 'bunch', mrp: 55, defaultPrice: 40, days: 45 },
  { name: 'Curry Leaves', cat: 'Herbs', slug: 'curry_leaves', unit: 'bunch', mrp: 20, defaultPrice: 15, days: 120 },
  { name: 'Coriander', cat: 'Herbs', slug: 'coriander', unit: 'bunch', mrp: 25, defaultPrice: 18, days: 40 },
  { name: 'Mint', cat: 'Herbs', slug: 'mint', unit: 'bunch', mrp: 30, defaultPrice: 20, days: 60 },
  { name: 'Banana', cat: 'Fruits', slug: 'banana', unit: 'dozen', mrp: 90, defaultPrice: 70, days: 300 },
  { name: 'Papaya', cat: 'Fruits', slug: 'papaya', unit: 'kg', mrp: 50, defaultPrice: 35, days: 240 },
  { name: 'Guava', cat: 'Fruits', slug: 'guava', unit: 'kg', mrp: 100, defaultPrice: 80, days: 180 },
  { name: 'Lemon', cat: 'Fruits', slug: 'lemon', unit: 'kg', mrp: 150, defaultPrice: 120, days: 150 },
  { name: 'Sunflower Microgreens', cat: 'Microgreens', slug: 'microgreens', unit: 'box (100 g)', mrp: 110, defaultPrice: 80, days: 10 },
  { name: 'Radish Microgreens', cat: 'Microgreens', slug: 'microgreens', unit: 'box (100 g)', mrp: 95, defaultPrice: 70, days: 8 },
];

export const UNITS = ['kg', 'bunch', 'dozen', 'piece', 'box (100 g)'];

export const SLOTS = [
  { id: 'morning', label: 'Morning Slot', time: '6:00 – 10:00 AM', tag: 'Morning' },
  { id: 'afternoon', label: 'Afternoon Slot', time: '12:00 – 4:00 PM', tag: 'Afternoon' },
  { id: 'evening', label: 'Evening Slot', time: '4:00 – 8:00 PM', tag: 'Evening' },
];

export const SLOT_MAP = {
  morning: SLOTS[0],
  afternoon: SLOTS[1],
  evening: SLOTS[2],
};

export const METHODS = [
  'Vermicompost', 'Neem oil spray', 'Panchagavya',
  'Cow-dung manure', 'Coco-peat beds', 'Drip irrigation',
];

export const TIPS = [
  { title: 'Early Morning Watering', desc: 'Water grow bags before 8:00 AM to allow roots deep hydration before rooftop midday heat.' },
  { title: 'Mulch Your Terrace Pots', desc: 'A 2-inch layer of dry leaves or coco husk reduces soil moisture evaporation by up to 50%.' },
  { title: 'Organic Neem Oil Care', desc: '5ml cold-pressed neem oil with organic soap in 1L water prevents pests without chemicals.' },
  { title: 'Continuous Batch Harvesting', desc: 'Harvest keerai and spinach leaves from outer rims so plants continuously regenerate fresh yield.' },
  { title: 'Fortnightly Organic Feeding', desc: 'Apply a handful of vermicompost or panchagavya every 14 days to sustain continuous fruiting.' },
];
