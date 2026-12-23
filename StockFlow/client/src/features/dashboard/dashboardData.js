export const dashboardSummary = {
  totalProducts: 1420,
  productsGrowth: '+18 this month',
  totalStockValuePaise: 248560000, // ₹ 24,85,600.00
  stockValueGrowth: '+4.2% vs last month',
  todaySalesPaise: 6432000, // ₹ 64,320.00
  todaySalesGrowth: '+12.5% vs yesterday',
  todayInvoicesCount: 42,
  lowStockCount: 14,
  criticalStockCount: 4,
};

export const weeklySalesTrend = [
  { day: 'Mon', date: '12 Nov', sales: 42500, orders: 28 },
  { day: 'Tue', date: '13 Nov', sales: 51200, orders: 34 },
  { day: 'Wed', date: '14 Nov', sales: 48900, orders: 31 },
  { day: 'Thu', date: '15 Nov', sales: 62400, orders: 40 },
  { day: 'Fri', date: '16 Nov', sales: 78100, orders: 52 },
  { day: 'Sat', date: '17 Nov', sales: 94500, orders: 68 },
  { day: 'Sun', date: '18 Nov', sales: 64320, orders: 42 },
];

export const recentTransactions = [
  {
    id: 'tx-1',
    invoiceNumber: 'INV/26-27/0418',
    customerName: 'Rahul Sharma',
    customerPhone: '+91 98765 43210',
    time: '10 mins ago',
    itemsCount: 4,
    paymentMethod: 'UPI',
    amountPaise: 385000, // ₹ 3,850.00
    paymentStatus: 'PAID',
  },
  {
    id: 'tx-2',
    invoiceNumber: 'INV/26-27/0417',
    customerName: 'Pooja Verma (Walk-in)',
    customerPhone: '—',
    time: '35 mins ago',
    itemsCount: 2,
    paymentMethod: 'CASH',
    amountPaise: 124000, // ₹ 1,240.00
    paymentStatus: 'PAID',
  },
  {
    id: 'tx-3',
    invoiceNumber: 'INV/26-27/0416',
    customerName: 'Apex Tech Solutions',
    customerPhone: '+91 98111 22334',
    time: '1 hour ago',
    itemsCount: 12,
    paymentMethod: 'BANK_TRANSFER',
    amountPaise: 2450000, // ₹ 24,500.00
    paymentStatus: 'PAID',
  },
  {
    id: 'tx-4',
    invoiceNumber: 'INV/26-27/0415',
    customerName: 'Kunal Enterprises',
    customerPhone: '+91 97234 56789',
    time: '2 hours ago',
    itemsCount: 8,
    paymentMethod: 'CARD',
    amountPaise: 1820000, // ₹ 18,200.00
    paymentStatus: 'PARTIAL',
  },
  {
    id: 'tx-5',
    invoiceNumber: 'INV/26-27/0414',
    customerName: 'Amit Patel',
    customerPhone: '+91 99887 76655',
    time: '3 hours ago',
    itemsCount: 1,
    paymentMethod: 'UPI',
    amountPaise: 75000, // ₹ 750.00
    paymentStatus: 'PAID',
  },
];

export const topSellingProducts = [
  {
    id: 'prod-1',
    name: 'Wireless Barcode Scanner USB',
    sku: 'SKU-WLS-01',
    category: 'Electronics',
    unitsSold: 84,
    revenuePaise: 25200000, // ₹ 2,52,000.00
  },
  {
    id: 'prod-2',
    name: 'Thermal Receipt Paper Roll 80mm',
    sku: 'SKU-THP-80',
    category: 'Consumables',
    unitsSold: 320,
    revenuePaise: 16000000, // ₹ 1,60,000.00
  },
  {
    id: 'prod-3',
    name: 'Premium Basmati Rice 5kg',
    sku: 'SKU-RICE-05',
    category: 'Grocery',
    unitsSold: 115,
    revenuePaise: 8625000, // ₹ 86,250.00
  },
  {
    id: 'prod-4',
    name: 'Stainless Steel Utility Scale 30kg',
    sku: 'SKU-SCL-30',
    category: 'Equipment',
    unitsSold: 22,
    revenuePaise: 7700000, // ₹ 77,000.00
  },
];

export const lowStockAlerts = [
  {
    id: 'alert-1',
    name: 'Thermal Receipt Paper Roll 80mm',
    sku: 'SKU-THP-80',
    category: 'Consumables',
    currentStock: '6.000',
    unit: 'BOX',
    minStockAlert: '20.000',
    urgency: 'CRITICAL',
  },
  {
    id: 'alert-2',
    name: 'Refined Sunflower Cooking Oil',
    sku: 'SKU-OIL-15',
    category: 'Grocery',
    currentStock: '4.500',
    unit: 'LTR',
    minStockAlert: '15.000',
    urgency: 'CRITICAL',
  },
  {
    id: 'alert-3',
    name: 'Heavy-Duty Cash Drawer 4-Bill',
    sku: 'SKU-CSH-04',
    category: 'Equipment',
    currentStock: '2.000',
    unit: 'PCS',
    minStockAlert: '5.000',
    urgency: 'LOW',
  },
  {
    id: 'alert-4',
    name: 'Standard Packing Tape 2-inch Clear',
    sku: 'SKU-TAPE-02',
    category: 'Consumables',
    currentStock: '12.000',
    unit: 'PCS',
    minStockAlert: '30.000',
    urgency: 'LOW',
  },
];
