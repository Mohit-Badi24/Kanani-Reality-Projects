import { test, expect } from '@playwright/test';

/**
 * StockFlow Procurement & Inventory E2E Workflow
 *
 * Covers complete multi-module operational lifecycle:
 * 1. Login.
 * 2. Create a category.
 * 3. Create a product.
 * 4. Create a supplier.
 * 5. Create a purchase order.
 * 6. Verify PO creation does not change stock.
 * 7. Receive part of the ordered quantity.
 * 8. Verify product stock and stock movement history.
 * 9. Receive the remaining quantity.
 * 10. Verify supplier outstanding balance.
 * 11. Make a partial supplier payment.
 * 12. Make the final supplier payment.
 * 13. Verify PO payment status and supplier balance.
 */

test.describe('End-to-End Procurement Lifecycle Workflow', () => {
  const timestamp = Date.now();
  const testCategoryName = `Hardware-${timestamp}`;
  const testProductName = `Wireless Barcode Scanner ${timestamp}`;
  const testSku = `SCAN-${timestamp.toString().slice(-6)}`;
  const testSupplierName = `Global Tech Importers ${timestamp}`;

  test('Complete 13-step procurement and inventory verification workflow', async ({ page }) => {
    // -------------------------------------------------------------------------
    // Step 1: Login
    // -------------------------------------------------------------------------
    await page.goto('/login');
    await expect(page).toHaveTitle(/StockFlow/i);

    await page.fill('input[type="email"]', process.env.TEST_USER_EMAIL || 'owner@stockflow.com');
    await page.fill('input[type="password"]', process.env.TEST_USER_PASSWORD || 'Password@123');
    await page.click('button[type="submit"]');

    // Wait for redirect to dashboard
    await page.waitForURL('**/');
    await expect(page.locator('text=Inventory & Sales Dashboard').first()).toBeVisible();

    // -------------------------------------------------------------------------
    // Step 2: Create a Category
    // -------------------------------------------------------------------------
    await page.goto('/products');
    await page.click('button:has-text("Categories")');

    // Inside category modal
    await page.fill('input[placeholder*="Staples"]', testCategoryName);
    await page.click('button:has-text("Create Category")');
    await expect(page.locator('div.fixed p', { hasText: testCategoryName }).first()).toBeVisible({ timeout: 10000 });

    // Close category modal by clicking the modal's header close button
    await page.locator('text=Category Directory').locator('..').locator('button').click();
    await expect(page.locator('text=Category Directory')).not.toBeVisible();

    // -------------------------------------------------------------------------
    // Step 3: Create a Product
    // -------------------------------------------------------------------------
    await page.click('button:has-text("Add Product")');
    await page.fill('input[placeholder*="Amul Taaza"]', testProductName);
    await page.fill('input[placeholder*="MLK-AML"]', testSku);
    await page.locator('label:has-text("Category") + select').selectOption({ label: testCategoryName });
    await page.fill('input[placeholder="45.00"]', '1500.00');
    await page.fill('input[placeholder="55.00"]', '2499.00');
    await page.locator('label:has-text("GST Rate Bracket") + select').selectOption('18');
    // Ensure initial stock is 0
    await page.locator('label:has-text("Initial Opening Stock") + input').fill('0');
    await page.click('button:has-text("Register Product")');

    // Wait for success row in table
    await expect(page.locator('table').locator(`text=${testProductName}`).first()).toBeVisible({ timeout: 10000 });

    // -------------------------------------------------------------------------
    // Step 4: Create a Supplier
    // -------------------------------------------------------------------------
    await page.goto('/suppliers');
    await page.click('button:has-text("Add Supplier")');
    await page.fill('input[placeholder*="Apex FMCG"]', testSupplierName);
    await page.fill('input[placeholder*="Rajesh Mehta"]', 'Alice Vance');
    await page.fill('input[placeholder*="9876543210"]', '9876543210');
    await page.fill('input[placeholder*="orders@apexfmcg"]', `alice.${timestamp}@example.com`);
    await page.fill('input[placeholder*="27AAAAA"]', '29ABCDE1234F1Z5');
    await page.click('button:has-text("Register Supplier")');

    await expect(page.locator('table').locator(`text=${testSupplierName}`).first()).toBeVisible({ timeout: 10000 });

    // -------------------------------------------------------------------------
    // Step 5: Create a Purchase Order
    // -------------------------------------------------------------------------
    await page.goto('/purchases');
    await page.click('button:has-text("Create Purchase Order")');

    // Wait for supplier and product options to load
    const supplierOption = page.locator('label:has-text("Select Supplier") + select option', { hasText: testSupplierName });
    await expect(supplierOption).toBeAttached({ timeout: 10000 });
    const supplierOptionValue = await supplierOption.getAttribute('value');
    await page.locator('label:has-text("Select Supplier") + select').selectOption(supplierOptionValue);

    // First item row
    const productOption = page.locator('label:has-text("Product") + select option', { hasText: testProductName }).first();
    await expect(productOption).toBeAttached({ timeout: 10000 });
    const productOptionValue = await productOption.getAttribute('value');
    await page.locator('label:has-text("Product") + select').first().selectOption(productOptionValue);

    await page.locator('label:has-text("Quantity") + input').first().fill('10.000'); // 10 units
    await page.locator('label:has-text("Cost Price") + input').first().fill('1500.00'); // ₹1500 per unit
    await page.locator('label:has-text("GST %") + select').first().selectOption('18'); // 18% GST

    // Verify calculated totals preview (10 * 1500 = 15000 + 18% GST 2700 = ₹17,700.00)
    await expect(page.locator('text=17,700').first()).toBeVisible();

    await page.click('button:has-text("Generate Purchase Order")');

    // Capture PO row from table
    const poRow = page.locator('table').locator(`tr:has-text("${testSupplierName}")`).first();
    await expect(poRow).toBeVisible({ timeout: 10000 });
    await expect(poRow.locator('text=ORDERED').first()).toBeVisible();

    // -------------------------------------------------------------------------
    // Step 6: Verify PO creation does NOT change stock
    // -------------------------------------------------------------------------
    await page.goto('/inventory');
    const invRow = page.locator('table').locator(`tr:has-text("${testProductName}")`).first();
    await expect(invRow).toBeVisible({ timeout: 10000 });
    // Current stock must still be 0.000
    await expect(invRow.locator('text=0.000').first()).toBeVisible();

    // -------------------------------------------------------------------------
    // Step 7: Receive part of the ordered quantity (Partial GRN: 4 units)
    // -------------------------------------------------------------------------
    await page.goto('/purchases');
    const poReceiveBtn = page.locator('table').locator(`tr:has-text("${testSupplierName}") button:has-text("Receive")`).first();
    await poReceiveBtn.click();

    // In GRN modal, enter 4.000 units
    const recvInput = page.locator('div.fixed input[type="number"][max="10"]').first();
    await recvInput.fill('4.000');
    // Verify backorder indication shows 6.000
    await expect(page.locator('div.fixed').locator('text=Backorder: 6.000').first()).toBeVisible();
    await page.locator('div.fixed button:has-text("Confirm Goods Receipt (GRN)")').click();

    // Verify PO status changed to PARTIALLY_RECEIVED
    await expect(page.locator('table tr', { hasText: testSupplierName }).locator('text=PARTIALLY RECEIVED').first()).toBeVisible({ timeout: 10000 });

    // -------------------------------------------------------------------------
    // Step 8: Verify product stock and stock movement history
    // -------------------------------------------------------------------------
    await page.goto('/inventory');
    const invRowAfterGRN1 = page.locator('table').locator(`tr:has-text("${testProductName}")`).first();
    await expect(invRowAfterGRN1.locator('text=4.000').first()).toBeVisible({ timeout: 10000 });

    // Check movements tab
    await page.click('button:has-text("Stock Movements Audit Ledger")');
    const movRow = page.locator('table').locator(`tr:has-text("${testProductName}")`).first();
    await expect(movRow).toBeVisible({ timeout: 10000 });
    await expect(movRow.locator('text=GOODS RECEIPT').first()).toBeVisible();
    await expect(movRow.locator('text=+4.000').first()).toBeVisible();

    // -------------------------------------------------------------------------
    // Step 9: Receive the remaining quantity (Final GRN: 6 units)
    // -------------------------------------------------------------------------
    await page.goto('/purchases');
    const poReceiveBtn2 = page.locator('table').locator(`tr:has-text("${testSupplierName}") button:has-text("Receive")`).first();
    await poReceiveBtn2.click();

    // Max remaining is 6.000; input 6.000
    const recvInput2 = page.locator('div.fixed input[type="number"][max="6"]').first();
    await recvInput2.fill('6.000');
    await expect(page.locator('div.fixed').locator('text=Complete').first()).toBeVisible();
    await page.locator('div.fixed button:has-text("Confirm Goods Receipt (GRN)")').click();

    // Verify PO status changed to RECEIVED
    await expect(page.locator('table tr', { hasText: testSupplierName }).locator('text=RECEIVED').first()).toBeVisible({ timeout: 10000 });

    // -------------------------------------------------------------------------
    // Step 10: Verify supplier outstanding balance
    // -------------------------------------------------------------------------
    await page.goto('/suppliers');
    const supRow = page.locator('table').locator(`tr:has-text("${testSupplierName}")`).first();
    await expect(supRow).toBeVisible({ timeout: 10000 });
    // Outstanding balance must be ₹17,700.00
    await expect(supRow.locator('text=17,700.00').first()).toBeVisible();

    // -------------------------------------------------------------------------
    // Step 11: Make a partial supplier payment (₹8,000.00)
    // -------------------------------------------------------------------------
    const payBtn = supRow.locator('button[title="Disburse / Record Payment"]');
    await payBtn.click();

    // Inside payment modal
    // Select linked PO by index 1
    const poOption1 = page.locator('div.fixed label:has-text("Link to Purchase Order") + select option').nth(1);
    await expect(poOption1).toBeAttached({ timeout: 10000 });
    const poOptionVal1 = await poOption1.getAttribute('value');
    await page.locator('div.fixed label:has-text("Link to Purchase Order") + select').selectOption(poOptionVal1);
    // Total: ₹17,700 | Already Paid: ₹0 | Remaining: ₹17,700
    await expect(page.locator('div.fixed').locator('text=Remaining Payable:').first()).toBeVisible();

    await page.locator('div.fixed label:has-text("Disbursement Amount") + input').fill('8000.00');
    await page.locator('div.fixed label:has-text("Payment Mode") + select').selectOption('BANK_TRANSFER');
    await page.locator('div.fixed label:has-text("Reference No.") + input').fill(`UTR-${timestamp}-1`);
    await page.locator('div.fixed button:has-text("Record Payment")').click();

    // Supplier outstanding balance must now be ₹9,700.00
    await expect(page.locator('table tr', { hasText: testSupplierName }).locator('text=9,700.00').first()).toBeVisible({ timeout: 10000 });

    // -------------------------------------------------------------------------
    // Step 12: Make the final supplier payment (Remaining ₹9,700.00)
    // -------------------------------------------------------------------------
    await page.locator('table tr', { hasText: testSupplierName }).locator('button[title="Disburse / Record Payment"]').click();
    const poOption2 = page.locator('div.fixed label:has-text("Link to Purchase Order") + select option').nth(1);
    await expect(poOption2).toBeAttached({ timeout: 10000 });
    const poOptionVal2 = await poOption2.getAttribute('value');
    await page.locator('div.fixed label:has-text("Link to Purchase Order") + select').selectOption(poOptionVal2);
    await expect(page.locator('div.fixed').locator('text=9,700.00').first()).toBeVisible();

    await page.locator('div.fixed label:has-text("Disbursement Amount") + input').fill('9700.00');
    await page.locator('div.fixed label:has-text("Payment Mode") + select').selectOption('UPI');
    await page.locator('div.fixed label:has-text("Reference No.") + input').fill(`UPI-${timestamp}-2`);
    await page.locator('div.fixed button:has-text("Record Payment")').click();

    // -------------------------------------------------------------------------
    // Step 13: Verify PO payment status and supplier balance
    // -------------------------------------------------------------------------
    // Supplier balance should now be ₹0.00
    const finalSupRow = page.locator('table tr', { hasText: testSupplierName }).first();
    await expect(finalSupRow.locator('text=0.00').first()).toBeVisible({ timeout: 10000 });

    // Check PO status
    await page.goto('/purchases');
    const finalPoRow = page.locator('table tr', { hasText: testSupplierName }).first();
    await expect(finalPoRow.locator('text=PAID').first()).toBeVisible({ timeout: 10000 });
    await expect(finalPoRow.locator('text=RECEIVED').first()).toBeVisible();
  });
});
